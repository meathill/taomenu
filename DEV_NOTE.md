# DEV_NOTE

长期有效的工程决策与踩坑记录。

## Monorepo 拆分（2026-07-28）

- `apps/website`：营销站与 SEO（生产 `menu.dyqr.me`，本地 :3000）
- `apps/app`：PWA 产品面——店主/员工登录能力 + 顾客扫码公开页（生产 `app.menu.dyqr.me`，本地 :3001）
- 顾客 `/m/*` 放在 `app` 并 `noindex`，不做门店发现 SEO
- `apps/ai`：菜单识别 Queue consumer；只从 R2 读取导入素材，不暴露业务 API
- 不预建空的 realtime 包；需要时再加
- `packages/*` 直接导出 TypeScript 源码（`workspace:*` + Next `transpilePackages`），不强制 Vite 出 dist，减少双构建

## 认证与 D1（2026-07-28）

- Better Auth + drizzle adapter + D1；Google OAuth（可选 env）+ 邮箱 OTP
- OTP 本地只 `console.info('[taomenu-otp] …')`，未接邮件发送
- 账号合并：`accountLinking` + `trustedProviders: ['google']`
- 本地：`apps/app/.dev.vars`（见 `.dev.vars.example`）+ `pnpm --filter @taomenu/app db:migrate:local`
- repository 强制 `StoreContext`；跨租户路径 id 在 API 层 `resolveStoreContext` 失败 → 404

## 菜单与订单（2026-07-28）

- 菜单：`menus` + categories/items + 翻译；发布前 `validateMenuForPublish` 纯函数
- Free：`maxMenuLocales=2`（基础语言 + 1 种），写第 3 种语言或发布超过上限会 422；可用每月额度内的 AI 翻译
- 复制菜品：`POST .../menu/items/:id/copy` → `duplicateItem`（名称加 `(sao chép)`，售罄重置；含规格组）
- 批量上下架：`PATCH .../menu/items` + `batchItemAvailabilitySchema`（`isSoldOut` / `isAvailable`）
- 规格：`modifier_groups` / `modifiers`；owner 面板整组一次保存（`saveModifierGroup`），组间 `PATCH orderedIds` 排序；顾客 `ModifierPicker`；下单 `resolveModifierSelection` 重算加价，名称快照 `菜名 (规格…)`
- 按钮：列表行操作用 `ghost sm`；工具条/次操作用 `outline`；主提交用 `default`（店主端 primary 为翡翠）
- 表单控件：可输入组件白底（`fieldClassName`）；布尔设置用 Switch，不要用 checkbox；多选列表仍用 checkbox
- 菜品图：R2 binding `MEDIA`（bucket `taomenu-media`）；key `menu/{storeId}/{itemId}/{uuid}.ext`；上传 `POST .../items/:id/image`（MIME/魔数/2MB）；公开读 `GET /api/media/...`
- 桌码/取餐码：token 明文存储、固定不变（无轮换），列表接口直接返回，二维码可随时重印；A4 打印页 `/app/tables/print`（模版 + 勾选，`@page A4`）
- 顾客下单：服务端按当前菜单价重算；`idempotency_key` 唯一；外带取餐号按 `Asia/Ho_Chi_Minh` 营业日序列
- Terminal MVP 用店主 session 拉单/改状态；终端配对码仍未做
- 本地迁移：`pnpm --filter @taomenu/app db:migrate:local`（含 0001～0005）

## PWA / Web Push（2026-07-28）

- Service Worker：`apps/app/public/sw.js`（push + notificationclick + 壳缓存）；**顾客 `/m/*` 不注册、不申请权限**
- VAPID：`@pushforge/builder`（Web Crypto，Workers 可用）；密钥在 `.dev.vars`
- 新订单：同路径写 `notification_outbox`（`not_before` +2s），下单 API `scheduleOutboxDelivery(outboxId, 2200)`；仍为 `submitted` 才投递。服务请求同样按自己的 outboxId 立即投递
- **响应后的任务必须进 `ctx.waitUntil`**（`lib/after-response.ts`）：Workers 返回响应后会取消裸 `setTimeout` / 悬空 Promise。2026-12 之前订单推送一直这样被丢掉，而测试推送因为在请求内 await 一直正常，掩盖了问题。`waitUntil` 最多延长约 30 秒
- 永久失效：Push 404/410 → `disabled_at`；测试推送点击后 `verified_at`
- 补扫：`POST /api/internal/process-outbox`（可选 `Authorization: Bearer CRON_SECRET`）。它会处理所有到期的 pending/failed 事件且不看事件新旧，调用前先确认没有过期积压，否则会把几小时前的通知推给店主
- Terminal UI：安装引导 + 开通知 + 测试 + 点击验证

## Email Sending + 部署约定（2026-07-28）

- OTP：`apps/app/lib/email.ts` → `env.EMAIL.send`（Cloudflare Email Sending binding）
- 无 EMAIL / `EMAIL_DEV_LOG_ONLY=1` → console `[taomenu-otp]`
- `cloudflare-env.d.ts` 不入库；`pnpm cf-typegen` 在 typecheck/build/deploy 前执行
- 密钥只进 secret / `.dev.vars`；`NEXT_PUBLIC_*` 仅 APP/WEBSITE URL
- 详见 `DEPLOYMENT.md`

## 公开 URL / 环境变量（2026-08-03）

- 生产域名经 env：`menu.dyqr.me` / `app.menu.dyqr.me`（勿在业务代码硬编码）
- `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_WEBSITE_URL` / `BETTER_AUTH_URL` **只读 `process.env.*`**
- **禁止** `getCloudflareContext().env.NEXT_PUBLIC_*`
- `getCloudflareContext` 仅用于 binding（DB / EMAIL / MEDIA）与密钥
- URL 统一无尾斜杠；`public-url.ts` / `site.ts` 负责读取与规范化
- 构建时：`scripts/run-with-wrangler-vars.mjs` 注入 wrangler `vars`

## 营销站 i18n（2026-08-03）

- UI locale：`en`（默认）/ `zh` / `ja` / `vi`（`packages/shared/src/locale.ts`）
- next-intl + `localePrefix: always`；协商：cookie → Accept-Language → CF 国家 → en
- 全局 `SiteHeader` + `SiteFooter`；语言切换在 **footer**
- 文档页 MDX：`content/{about,contact-us,privacy,terms}/{en,zh,ja,vi}.mdx`，`next-mdx-remote` + `force-static`
- 非英文文档顶部 alert：「仅供理解，以英文为准」+ 链到 `/en/...`
- 与**菜单内容** `stores.baseLocale`（默认仍 `vi`）分离
- 发信：`EMAIL_FROM=noreply@dyqr.me`（`dyqr.me` 须 Email Sending enable）

## 营销站 SEO 与落地页（2026-08-16）

- 策略依据 `docs/KEYWORD_RESEARCH.md`：首页承接 `phần mềm order nhà hàng` 主词，7 个高意图落地页承接长尾；核心痛点是**外国游客语言障碍**
- 落地页：`app/[locale]/[slug]/page.tsx`（静态路由优先，`isLandingSlug` 判非法 slug → notFound）+ `content/landing/{slug}/{locale}.mdx`（4 语言，force-static）
- 落地页结构：H1/description/结论先行 answer（messages）→ MDX 正文 → FAQ（messages `landing.{slug}.faq`）→ related 内链（`lib/landing.ts` `LANDING_RELATED`）→ CTA → 更新时间（`LANDING_UPDATED_AT` 手写常量）
- SEO 基建：`lib/seo.ts` `buildPageMetadata` 统一 title/description/canonical/hreflang(+x-default)/OG/Twitter；`metadataBase` 在 layout；页面级 openGraph 会**整体替换** layout 默认值，images/twitter 需在 helper 里显式带上
- 结构化数据：layout 注入 WebSite + Organization；首页 FAQPage；落地页 BreadcrumbList + FAQPage——只写真实产品事实
- （issue #10，2026-09-04）无真实评价时不声明 SoftwareApplication：Google Software App 富结果要求 rating/review，不伪造评分；价格只在定价页可见，首页/落地页也不写 offers。等有公开真实评价且页面可见后再补回。
- OG 图：`public/brand/og-default.png`（1200×630，`scripts/gen-og-image.mjs` 用 sharp 从 SVG 生成，一次性入库）
- 付款口径：FAQ 统一「目前顾客直接付款，在线收款正在开发中」；促销套餐/会员系统等未上线功能标注 Coming soon，不编造
- sitemap 覆盖：首页 + pricing + docs + 7 个落地页 × 4 locale

### 营销站内容与缓存（2026-08-17）

- **MDX 一律编译进 bundle（`@next/mdx`）**，不再运行时 `fs.readFile(content/*.mdx)`：Worker 的 Next 输出追踪（`.nft.json`）追踪不到动态 fs 读，`content/` 不会进部署包，运行时渲染直接 ENOENT 500（issue #5 根因）。
  做法照 mui-api `blog-content.ts`：`lib/content-sources.ts` 里 slug×locale → `import('@/content/...mdx')` 的动态 loader map + 英文回退，页面直接渲染编译后的 MDX 组件。
- 依赖：`@next/mdx`（版本跟 Next minor 对齐）+ `@mdx-js/loader`/`@mdx-js/react`（`@next/mdx` peer）+ `remark-gfm`；`next-mdx-remote` 已移除。
- **`mdx-components.tsx` 必须放 app 根目录并按约定导出 `useMDXComponents`**，`@next/mdx` 才会全局注入组件样式；`*.mdx` 模块类型要在 tsconfig 里 `/// <reference types="mdx" />`（`types/mdx.d.ts`）。
- **纯 SSG 站 OpenNext 缓存配置**：`incrementalCache: staticAssetsIncrementalCache` + `enableCacheInterception: true`。默认 `defineCloudflareConfig()` 的 incrementalCache 是 `dummy`（不缓存任何东西），预渲染页每次请求都进 NextServer 运行时渲染——内容页在这种模式下必然读不到 bundle 外的文件。`staticAssets` 是只读缓存，`deploy` 时 `populateCache` 会把 `.open-next/cache` 拷进 assets 的 `cdn-cgi/_next_cache`，命中路由不启动 NextServer。不需要 R2/DO/D1（无 ISR/无 revalidateTag/无 D1）。
- 静态资源缓存：`public/_headers` 给 `/_next/static/*` 配 `immutable`（Workers Static Assets 默认 `max-age=0`）。

### Owner App 缓存边界（2026-08-17）

- Owner App 是动态业务应用（订单/桌台/终端/菜单/用户态），**不是 SSG**：`open-next.config.ts` 保持默认 `defineCloudflareConfig()`（incrementalCache=dummy），页面与 API 全程进 NextServer 运行时，不引入 R2/DO/D1 增量缓存
- 静态 chunk：`public/_headers` 给 `/_next/static/*` 配 `immutable`（带 hash，可安全强缓存）；**其余路径一律不配置缓存头** → 默认 `max-age=0`，保证菜单/订单/桌台等实时业务不出现跨门店、跨用户或过期缓存
- 与 Website 的差异：Website 纯 SSG 用 `staticAssetsIncrementalCache` + `enableCacheInterception` 缓存整个预渲染页；App 只有 chunk 走强缓存，页面永远实时

## 产品 app i18n（2026-08-03）

- 同样 en/zh/ja/vi，默认 en；**`localePrefix: 'never'`**（对外仍是 `/login` `/app`）
- 页面必须放在 `app/[locale]/…`：middleware 会 rewrite 成内部 `/zh/login` 等
- 协商与 cookie `NEXT_LOCALE` 同 marketing；middleware 兼鉴权
- 全局 header/footer，语言切换在 footer
- 已 i18n：登录、店主壳、onboarding 表单；菜单编辑/顾客页等仍有越南文硬编码，后续按页迁移

## Auth cookie（2026-08-03）

- Better Auth `cookiePrefix: 'taomenu'` → `__Secure-taomenu.session_token`
- **不要**与主站 `better-auth.*`（Domain=`.dyqr.me`）同名；否则 Cookie 头撞车，登录后 getSession 失败又回 /login
- middleware 只认名称含 `taomenu` + `session_token` 的 cookie
- 不要开 `crossSubDomainCookies`

## Auth + Cloudflare Workers（2026-08-15）

- 生产曾出现 `/api/auth/*` 无限 pending（`/ok`、`get-session`、social、OTP 一起挂），页面和 `/api/health` 正常
- 根因：better-auth 把 `import("node:async_hooks")` 缓存在模块作用域；Workers 里请求被取消后该 Promise 永不结束，isolate 上后续 auth 全挂
- 决策：`lib/auth-runtime.ts` 静态预热 ALS；catch-all handler 10s 超时返回 503，禁止无限 pending
- Workers 上不要把「请求期内创建的 Promise」缓存到模块/isolate 生命周期

## 验收切片（2026-07-28）

- 服务请求 / 付款 / 关台 / 暂停接单已接主路径；详见 `ACCEPTANCE.md`
- 顾客堂食页：状态刷新 + 叫人/结账；外带：取餐号 + 切回刷新
- 桌码创建时本地生成 QR data URL（`qrcode` 包）

## AI 菜单导入（2026-08-09）

- Provider 边界使用版本化 `MenuImportOutput`；最初为 OpenAI Responses API + `gpt-5.6-luna`，2026-11-14 起全部改为小米 MiMo（见 #28 一节）
- 模型输出一律再用 Zod 校验
- Web API 只负责 Pro 权益、文件校验、R2 和 Queue；模型请求由 `apps/ai` 异步消费
- 识别结果按分类/菜品保存为 suggestion，逐项接受、编辑或拒绝后才可写入菜单草稿；不会自动发布
- 成功识别并落库后删除 R2 原始素材；失败时保留素材以便重试
- 模型密钥（`MIMO_API_KEY`、`OPENAI_API_KEY`）只存 `taomenu-ai` Worker secret；业务 app 不持有模型密钥
- BCP-47 地区标签按主语言比较：`vi` 与 `vi-VN` 视为同语言，并统一写入门店 `baseLocale`
- 空菜单首次导入其他语言时，审核页明确提示并采用检测语言作为 `baseLocale`；已有菜单则阻止混入另一种源语言

## Stripe 与多币种计费（2026-08-10）

- 支持 VND/USD/JPY/CNY；`stores.currency` 决定显示与结算币种，金额一律最小单位整数存储
  （VND/JPY 0 位小数，USD/CNY 2 位）；`packages/shared/src/currency.ts` + `pricing.ts` 是唯一事实来源
- 价格推送方向永远是「代码 → Stripe」，运行时从不拉取 Stripe 价格：改 `pricing.ts` 数字 →
  `pnpm stripe:prices:sync` 覆盖式写 Price 的 `currency_options` → 提交代码
- Stripe 限制：Price 默认币种与其金额创建后不可改，只有 `currency_options` 可更新；
  同一 Stripe Customer 首笔订阅后订阅币种锁定，换币种后新订阅需先取消原订阅
- `scripts/stripe-common.ts` 提供凭据解析（env → `.dev.vars` → `wrangler.jsonc` vars，
  secret 不从 vars 取）、`redact`、`stripeRequest`；两个入口脚本
  （`sync-stripe-prices.ts` / `create-stripe-products.ts`）各自 `module.registerHooks`
  给无扩展名相对导入补 `.ts`，因为 Node 原生跑 TS 不会自动补，需早于动态 import shared
- Checkout Session 显式传小写 `currency` 参数选结算币种；**不传** `payment_method_types`
  （写死会锁死 Stripe 的动态支付方式协商）
- `STRIPE_PRO_PRICE_ID` 配置前以空串占位即视为未配置；key/secret 只进 `apps/app/.dev.vars` 与 secret
- 历史订单不存币种快照，切换门店币种后统计按新币种重新解释（已知限制，非 bug）

## Stripe webhook 幂等去重（2026-08-09）

- `stripe_webhook_events` 表（migration 0013），`event_id` 主键即去重键
- `claimStripeWebhookEvent` 用 `ON CONFLICT DO NOTHING ... RETURNING` 按插入行数判定首次/重复
- 处理抛错时 best-effort `releaseStripeWebhookEvent` 删占位再原样抛出（释放失败不掩盖原错误），
  保证 Stripe 重投仍会处理
- 编排逻辑在 `apps/app/lib/stripe-webhook.ts` 的 `handleStripeEventOnce`（可注入去重存储）便于单测

## 页面加载与导航反馈（2026-08-12）

- owner 页面都是 `force-dynamic`，但**读 cookies/headers（`getSession` → `headers()`）的路由本就自动动态渲染**，`force-dynamic` 是冗余显式声明，删掉行为不变
- 路由级 `loading.tsx` 是 Suspense fallback：**整页加载（刷新/硬导航）时必生效**；但「点击链接」走客户端软导航（segment cache 导航 + `<Link>` 默认 prefetch），缓存命中时直接渲染缓存 shell 并后台补数据，**loading 边界可能不显示**——表现为「点击 → 空窗 → 跳转」
- 客户端导航的即时反馈要用 `useLinkStatus`（`next/link`，`useOptimistic` 实现，点击瞬间 pending 即 true）：
  `components/navigation-spinner.tsx` 作为 `<Link>` 子组件使用，pending 时渲染 spinner
- 手写 `<Suspense fallback>` 包裹 DB 查询与 loading.tsx 机制相同，软导航下同样不可靠

## 落地页图片与演示门店截图管线（2026-08-17）

- 营销站是纯 SSG（Cloudflare Workers Static Assets）。`next/image` 走自定义 loader
  （`apps/website/image-loader.ts`，对齐 blog-2026 / OpenNext custom loader）：
  开发环境返回原图；生产走 `/cdn-cgi/image/fit=scale-down,format=auto,width=…`。
  需要在 menu.dyqr.me 所在 zone 打开 Cloudflare Image Transformations。
- 截图素材规范：`public/screenshots/{slug}/*.webp`（手机 780×1688，桌面 1280×800）。
  `Screenshot` 按文件名/宽高判断：竖屏套手机框，横屏（staff / menu-editor / qr-tables / payment）全宽展示。
  hero 与配图可点击弹出准全屏 dialog。
  hero 场景图放 `public/images/landing/{slug}/hero.webp`，接入要更新 `lib/landing.ts` 的 `LANDING_HERO`
- 首页 hero 轮播（issue #30）：桌面用拖拽切页；位移小于 8px 的点击前进一张，避免截图 dead click。
  拖拽过程要关掉 `scroll-snap`，否则浏览器会把脚本改的 `scrollLeft` 吸回去，拖了像没拖。
  `setPointerCapture` 之后的 pointermove/up 到不了 React 根上的委托监听，松手逻辑要挂在 `window`。
  指示点只铺在底部边框（`h-7`）里，不要把热区伸进截图，否则挡住编辑页的「发布菜单」。
  说明文字、顶部标签和左右箭头已经去掉，不要加回去。
- 演示门店造数：`apps/app/scripts/seed-demo-stores.ts`（tsx 运行）直写本地 miniflare D1——
  用 `node:sqlite` + drizzle d1 驱动包装（参考 `packages/db/src/testing/memory-d1.ts`），复用 `@taomenu/db` repository 函数；
  订单状态机必须逐级 transition（submitted→accepted→ready_for_pickup→picked_up），跳级会 INVALID_TRANSITION
- **本地 R2 上传坑**：`wrangler r2 object put --local` 的 `--persist-to` 会自动追加 `v3`，
  写 `.wrangler/state` 才会落到 dev server 读取的 `.wrangler/state/v3/r2`（直接写 `v3` 会嵌套成 `v3/v3`）
- 本地 OTP 登录：验证码存在 D1 `verification` 表（identifier `sign-in-otp-{email}`），
  本地 EMAIL binding 走真实发送不打印日志时，直接查表拿码
- 图片批量处理：sips 不支持 WebP 输出；macOS 有 `cwebp`（`cwebp -q 85 in.png -o out.webp`）；
  另有 https://tools.meathill.com/tools/image-converter（浏览器本地批量转换，支持 HEIC）
- 菜品图（demo 菜单）：8 道主菜（phở bò / bún chả / bánh mì / chè ba màu / cà phê sữa đá /
  trà sữa / xôi xéo / sữa chua nếp cẩm）为统一棚拍 AI 图；其余仍来自 Wikimedia Commons。
  600px JPEG 进 `scripts/dish-images/`，本地 R2 用 `node scripts/upload-dish-images.ts`

## 代理商与推广归因（2026-08-11）

- 代理商系统：`packages/db/schema/agents.ts`（`agents`/`agent_referrals`/`agent_daily_stats` 三表，migration 0014/0015），`packages/db/src/repositories/agents.ts:272` / `agent-stats.ts:201` 提供创建、状态切换与按日归因聚合。
- 推广链路：顾客访问 `menu.dyqr.me` 时 `components/ref-tracker.tsx:39` 写入 `ref` cookie，`/api/public/ref-click/route.ts:47` 落库 `agent_referrals`；`packages/shared/src/ref.ts:101` 定义 `ref` 校验与归一。
- 视角分层：`/app/admin` 仅 `ADMIN_EMAIL` 可见（含 `agent-totals.ts:44` 聚合），`/app/agent` 为代理商自助视图（`agent-no-access.tsx:38` 兜底）。
- 计费联动：代理商不直接改 Stripe，仅作归因统计；Stripe 仍以 `STRIPE_*` secret 为准（见 DEPLOYMENT）。

## 菜单编辑多语言重构（2026-08-12）

- 交互重构：`menu-editor.tsx:397` 拆出 `menu-category-drawer.tsx:157` / `menu-item-drawer.tsx:272` / `menu-modifier-draft.ts:176` 等抽屉，表单走 `field-switch.tsx:28` 与 `responsive-drawer.tsx:60`；加载态统一骨架屏 `menu-editor-skeleton.tsx:60` / `customer-menu-skeleton.tsx:52`。
- 保存语义：规格组整组一次保存 `packages/db/src/repositories/modifier-save.ts:124`，`pending` 态在 `menu-modifier-draft.ts:176` 聚合后提交，避免逐项写库。
- 多语言：`menu-modifier-translations.tsx:144` / `menu-translation-panel.tsx:313` 按 `stores.baseLocale` 分级，语言数量上限统一由 `validateMenuForPublish` / `isMenuLocaleAllowed` 校验（2026-11-14 起 Free 放宽至 `maxMenuLocales=2`）。
- 样式收敛：工具条/表单按钮统一 `outline/default`，列表行保持 `ghost sm`。

## 营销站 CMS 博客（2026-08-24）

- 数据源：MUICV Payload CMS `articles` 集合（`site=taomenu`，`status=published` 只读），`apps/website/lib/cms-blog.ts:186` 封装 `listPublishedPosts` / `getPostWithFallback`（缺语言回退英文，`extractTitle` 从 markdown 首个 H1 取标题）。
- 运行时：生产走 `MUICV_CMS` service binding（`apps/website/wrangler.jsonc:services` 内网 Fetcher），构建期无可用 binding 时回落 `process.env.TAOMENU_CMS_URL`（默认 `https://cms.muicv.com`）；匿名只读，无需密钥。
- 页面：`app/[locale]/blog/page.tsx:71` 列表与 `app/[locale]/blog/[slug]/page.tsx:65` 详情均为 ISR `revalidate=86400`（1 天），`BlogMarkdownBody` 用 `marked` 渲染，`sitemap` 覆盖所有已发布文章。

## 营销站缓存与落地页内容迭代（2026-08-17 补）

- 缓存边界：Website 纯 SSG 的 `staticAssetsIncrementalCache` 不适用于 blog 列表/详情的 ISR（`revalidate` 分钟级），已在 `open-next.config.ts:10` 保持 SSG 静态页缓存 + blog ISR 的混合策略（blog 命中后 1 天内不重新拉 CMS）。
- 落地页内容：7 主页 + 5 垂直页（bakery/cafe-takeaway/breakfast/fastfood/chè）共 12 slug ×4 locale，`KEYWORD_RESEARCH.md:3.2b` 为映射表；`landing.ts:168` `LANDING_RELATED` 内链与 `LANDING_UPDATED_AT` 手写更新时间保持可引用。

## 博客多语言内容与 CMS 发布管线（2026-08-26）

- 内容库：保存在 `apps/website/content/blog/{vi,en,zh,ja}/*.md`，最初 8 大核心主题 × 4 种语言 = 32 篇（2026-12 新增通知教程后为 9 主题 × 4 语言 = 36 篇）Markdown 源文件（版本受 Git 追踪保护）。
- 同步脚本：`scripts/sync-cms-articles.ts`（命令 `pnpm blog:sync` 写入 / `pnpm blog:check` 预检），自动解析 Frontmatter 并通过 Cloudflare D1 批量 Upsert（`site=taomenu`, `locale`, `slug` 唯一索引）将文章发布到 `muicv` CMS 的 `articles` 集合。
- 映射规则：本地 `vi` → CMS `vi`，`en` → `en`，`zh` → `zh-CN`，`ja` → `ja`；`status: 'published'` 自动生效。
- 测试覆盖：`apps/website/lib/sync-cms-articles.test.ts` 确保 32 篇 Markdown 结构合规、Slug 在 4 语言中严格对齐。

## 博客 hreflang 与 next-intl Link 头（2026-11-02）

- next-intl 4.x 默认 `alternateLinks: true`，middleware 会给每个响应加 `Link` 头；它只替换 locale 前缀，无法处理 blog「同一文章不同语言不同 slug」，会与 HTML metadata 的 `buildBlogAlternates` 冲突（Ahrefs 报 404 / 重复 hreflang / 指向 301）。
- 已在 `i18n/routing.ts` 关闭 `alternateLinks`，hreflang 唯一来源是 `buildAlternates` / `buildBlogAlternates`。
- `lib/blog-redirect.ts` 的 `resolveBlogRedirect` 在 middleware 里把非 canonical slug 301 到当前语言的公开 slug；新增本地化 slug 时仍需更新 `BLOG_POST_SLUGS`。

## 统计后台 /admin（2026-09-27）

- 位置：`apps/app` 扩展现有 `/admin`（复用 `ADMIN_EMAIL` 门禁与 layout）；`website` 纯 SSG 无 D1 binding，不放后台。
- 原代理商页移到 `/admin/agents`；新增总览（KPI + 按天趋势 + 漏斗）与 `/admin/users`（列表+详情）、`/admin/stores`、`/admin/behavior`；`admin.json` 4 语言 key 必须对齐（`messages.test.ts` 强制）。
- 口径（PRODUCT 不伪造数据）：登录活跃（`session.createdAt` 去重）≠ 访问量，UI 有 caveat 文案；Pro/发布数为当前快照（`stores.plan` 无历史变更日志）；金额按门店币种分别合计；取消单、停用店不计经营指标。
- 聚合实现：`packages/db/src/repositories/admin-stats.ts` + `admin-directory.ts`，UTC 天 bucket（`strftime(..., created_at/1000, 'unixepoch')`），固定查询数内存拼装（同 agent-stats 模式）；`max(createdAt)` 原生聚合回的是数字，repository 内统一转 Date。
- 真 PV 缺失：顾客匿名、无 page-view 表；Phase 2 才做 visitor_hash 打点（沿 `agentLinkClicks` 模式）+ 扫码→下单漏斗。


## 依赖升级（2026-11-14）

- 全量升级到最新：Next 16.4、React 19.3、TypeScript 7（原生版 tsc，`tsc --noEmit` 兼容）、Vitest 5、Biome 2.6、wrangler 4.161、better-auth 1.7、mermaid 12；packageManager → pnpm 12。
- Biome 2.6 开始格式化 Markdown，会改写博客源文件；已在 `biome.json` 关闭 `markdown` formatter/linter。
- 本地跑 `opennextjs-cloudflare build` 时，`initOpenNextCloudflareForDev` 会因 `send_email` 的 `remote: true` 去连 Cloudflare 远程代理，没有可用 token 就失败（与升级无关，Workers Builds 自带 token 不受影响）。本地验证构建可临时把 `remote` 改成 `false`。

## 新增菜品：照片与批量快速添加（2026-11-14，#18）

- 「添加菜品」抽屉可直接选照片：先在浏览器暂存并预检类型/体积（`lib/menu-image-upload.ts`），菜品 `POST` 成功拿到 `itemId` 后再调用现有的图片上传接口。若图片上传失败，菜品已建好，所以抽屉保持打开、清空表单并提示去「编辑」里重传，避免重复创建。
- 同一抽屉新增「批量快速添加」页签（Free 可用）：每行 `菜名 - 价格`（也接受逗号/冒号/Tab/空格分隔、货币符号、VND 千分位、欧式小数逗号），纯函数 `parseQuickAddLines` 负责解析，负数（含 `Name -3` 这种紧贴数字的负号）、缺价格、名称超 120 字符都按行报错，不做猜测。逐条调用现有创建接口，失败的行留在输入框里方便重试。单次最多 50 行。

## 名称长度与店铺时区（2026-11-14，#19）

- 分类名 / 菜名 / 描述的上限统一为 `@taomenu/shared` 里的 `MENU_CATEGORY_NAME_MAX`(80) / `MENU_ITEM_NAME_MAX`(120) / `MENU_ITEM_DESCRIPTION_MAX`(1000)，zod schema 与前端 `maxLength` + `CharCount` 计数共用；接近上限（≥80%）才显示计数。
- 店铺时区：`isValidTimeZone` 用 `Intl.DateTimeFormat` 校验 IANA 名，`createStoreSchema`/`updateStoreSchema` 拒绝无效时区。新店默认取浏览器时区（`resolveDefaultTimeZone`），Onboarding 第二步和店铺设置都改成 `TimeZoneSelect` 下拉框（选项来自 `Intl.supportedValuesOf('timeZone')`）。数据库默认值仍是 `Asia/Ho_Chi_Minh`，只作为没传时区时的兜底。

## 注册入口文案与帮助链接（2026-11-14，#24）

- 营销站所有「免费开始」入口 `getAppSignupUrl()` 指向 `/login?intent=signup`；app 登录页识别 `intent=signup`（`lib/login-intent.ts`），标题改成「免费创建你的门店」，并说明首次登录即创建账号。普通登录页的副标题也补充了这一点。
- 登录页底部和商家后台侧栏新增「帮助与联系」，指向营销站对应语言的 `/contact-us`（`getHelpUrl`，在服务端组件中计算后传给客户端组件，因为 `process.env[name]` 动态读取不会被内联到客户端）。

## 顾客点单页的站点外壳（2026-11-14，#20）

- 根布局的页眉/页脚形态由 `lib/site-chrome.ts` 的 `getSiteChrome(pathname)` 决定：`/app`、`/terminal` 不显示；`/m/*` 顾客页不显示页眉（没有「登录」），页脚只剩一行「Powered by TaoMenu」（带 `utm_source=menu&utm_medium=powered_by`）；其他页面完整显示。顾客页的语言切换由点单页自己的 `customer-language-select` 负责。
- 以前用 `pathname.includes('/app')` 判断，slug 里含 `app` 的店铺（如 `/m/apple-cafe`）会被误判，现在改为前缀匹配。
- Pro 去掉「Powered by」暂未实现，需要产品确认。

## 门店币种扩充（2026-11-14，#15）

- `STORE_CURRENCIES`（菜单标价）与 `BILLING_CURRENCIES`（Stripe 订阅）分开：门店币种新增 EUR、GBP、KRW、THB、SGD、MYR、IDR、PHP、HKD、TWD、AUD；计费币种仍只有 VND/USD/JPY/CNY，Stripe 同步脚本不受影响。
- 小数位按当地菜单习惯：KRW/IDR/TWD 按 0 位，其余新增币种 2 位。存量价格都是最小单位整数，切换币种不会自动换算。
- 门店订阅结算币种用 `getBillingCurrencyForStore`：可计费币种原样，其他门店币种按 USD 结算（以前 `toBillingCurrency` 会把非计费币种错误回落为 VND）。顾客菜单、AI 菜单识别改用 `toStoreCurrency`。
- Onboarding 按浏览器时区猜默认币种（`guessStoreCurrencyFromTimeZone`，如 Europe/Paris → EUR、Europe/London → GBP），草稿里选过的币种优先。
- `apps/ai` 的金额提示词也改用门店币种；ai Worker 不在 Workers Builds 自动部署范围内，需要单独部署才生效。

## Free 套餐的照片/PDF 导入（2026-11-14，#25）

- Free 每店每月 `FREE_AI_MENU_IMPORTS_PER_MONTH` 次导入（最初 2 次，#28 起 10 次），Pro 20 次。`createMenuImport` 按套餐写入 `menu_imports.provider/model`（`getMenuAiRoute`）：Free → `mimo / mimo-v2.6-flash`，Pro → `openai / gpt-5.6-luna`。`taomenu-ai` 按记录里的 provider 分派。
- MiMo 用 OpenAI 兼容 Chat Completions（`{MIMO_BASE_URL}/chat/completions`，header `api-key`）。它只支持 `response_format: json_object`，所以 schema 写进系统提示词，返回后用 `menuImportOutputSchema` 严格校验；不支持 PDF 输入，PDF 先经 Workers AI `toMarkdown` 转文本（截断到 6 万字符），纯扫描件报 `MIMO_PDF_NO_TEXT`。
- 没有配置 `MIMO_API_KEY` 时报 `MIMO_NOT_CONFIGURED`，前端显示“AI 服务暂不可用”。失败的导入可以重试，不会再占用次数（次数在创建时计）。
- 为什么 Pro 不切到 MiMo：OpenAI 那边原生读 PDF、支持严格 JSON Schema，付费用户优先保证识别质量；MiMo 只给 Free 做低成本试用。
- 内存 D1 测试夹具补了 `batch()`（事务内顺序执行），以便测试 `createMenuImport` 这类用 `db.batch` 的仓储函数。

## Pro 去水印、统一付费信号与付费墙（2026-11-14，#26）

- 新表 `store_branding`（migration `0016_store_branding.sql`，不改 `stores`）。`packages/db/src/repositories/store-branding.ts`：`getStoreBranding` 遇到「no such table」时返回默认值（显示水印），所以 migration 未执行时公开菜单不会 500；`updateStoreBranding` 对 Free 开启抛 `PRO_REQUIRED`，表缺失抛 `NOT_MIGRATED`（API 返回 503，设置页提示「正在上线中」）。
- 判定规则在 `packages/shared/src/plans.ts` 的 `shouldShowPoweredBy(plan, hidePoweredBy)`（`PLAN_LIMITS.*.canRemovePoweredBy`）。公开菜单接口 `store.showPoweredBy` 由服务端按「当前套餐 + 开关」算出，降级回 Free 后自动恢复水印，不需要清开关。
- 顾客页的「Powered by」仍由根布局 `SiteFooter` 渲染，但菜单是客户端拉取的，所以用 `lib/powered-by-visibility.ts`（`useSyncExternalStore` 小 store）从 `CustomerMenu` / `CustomerPickupMenu` 把结论传给页脚；菜单未加载前不渲染，避免 Pro 店铺闪出水印。
- 付费信号统一为 `components/paywall/pro-badge.tsx`（皇冠 + Pro，violet），付费墙为 `PaywallProvider` + `PaywallDialog`（挂在 `OwnerShell`，`usePaywall().openPaywall(feature)`），按钮直接走现有 `billing/pro/checkout`。已接入：设置页去水印开关、语言抽屉（AI 翻译）、翻译面板、菜品照片美化、菜单导入抽屉、菜单页 Pro 工具条、桌贴 Pro 模板。新增 Pro 功能时在 `paywall-features.ts` 加 key，并在 4 种语言 `owner.json` 加 `paywall*` 文案。

## URL 语言前缀优先于协商（2026-11-14，#27）

- 产品面（app，`localePrefix: 'never'`）：`middleware.ts` 先用 `lib/locale-prefix.ts` 读路径前缀，`/zh/login` 这类链接以前缀为准写 `NEXT_LOCALE`，再由 next-intl 307 到无前缀路径；只有无前缀 URL 才走 cookie → Accept-Language → CF 国家协商。此前首次访问时会把协商结果（如 ja）写进 cookie，覆盖了 next-intl 按前缀写的 zh。
- 官网（`as-needed` + `localeDetection: false`）本来就以前缀为准，补了 `lib/middleware-locale.test.ts` 防回归。
- 两个 app 的 vitest 都 `server.deps.inline: ['next-intl']`，否则 Node 下解析不了 next-intl ESM 里的 `next/server`。

## 菜单导入与 AI 翻译全部改用 MiMo（2026-11-14，#28）

- `menu_imports.provider/model` 统一写 `mimo / mimo-v2.6-flash`（`MENU_AI_PROVIDER` / `MENU_AI_MODEL`），删掉了按套餐分流的 `getMenuAiRoute`。`taomenu-ai` 不再看记录里的 provider，导入一律走 MiMo，历史上记成 openai 的待处理任务也由 MiMo 处理。
- AI 菜单翻译也改走 MiMo：`createMimoMenuProvider().translateMenu`，同样是 json_object + 系统提示词里的 JSON Schema + `menuTranslationOutputSchema` 校验。翻译落库校验失败的错误码由 `OPENAI_INVALID_OUTPUT` 改为 `AI_INVALID_OUTPUT`。
- 菜品照片美化需要图像编辑，MiMo 官方模型列表只有全模态理解（输出文本）、ASR、TTS，没有图像生成，所以仍走 OpenAI `OPENAI_IMAGE_MODEL`；`OPENAI_API_KEY` 仅用于这一项。`OPENAI_MENU_MODEL` 与 `openai-menu-provider.ts` 已删除，提示词放在 `apps/ai/src/menu-prompts.ts`。
- 代价：MiMo 不读 PDF，PDF 先经 Workers AI `toMarkdown` 转文本；纯扫描 PDF（没有文字层）对 Pro 也会报 `MIMO_PDF_NO_TEXT`，提示改传照片。以前 Pro 走 OpenAI 时能直接读扫描件。
- Free 导入额度从每月 2 次放宽到 10 次（`FREE_AI_MENU_IMPORTS_PER_MONTH`）；定价页、首页、落地页文案同步，`apps/website/lib/pricing-copy.test.ts` 会校验 freeF3 里的数字与常量一致。

## 另一种语言的菜单导入改为自动翻译（2026-11-14，#29）

- 现象：已有菜单的门店上传另一种语言的菜单照片，识别完成后因 `LOCALE_MISMATCH` 无法写入草稿，但仍扣掉了每月额度；额度文案加载前先闪出 `0 / 20`。
- AI Worker 识别后用 `resolveMenuImportTargetLocale` 判断：语言不一致且已有分类时，调用 MiMo `translateMenu` 把整份识别结果翻译成门店主语言（`apps/ai/src/import-translation.ts`），结构与价格不变，漏翻条目保留原文；`saveMenuImportResult` 的 `originalOutput` 把原文按下标存进每条建议的 `original`。
- 写入草稿（`applyMenuImport`）：译文写主语言；若原文语言属于支持的菜单语言、且 `assertLocaleAllowed` 通过（Pro 最多 5 种，Free 自 `b1c63ff` 起为基础语言 + 1 种共 2 种），原文另写一份翻译行（`source: 'ai'`），否则只保留译文。逻辑在 `menu-import-original.ts`。旧的未翻译草稿仍会提示重新识别。
- 额度：`getMenuImportUsage` 不再统计 `failed` 的导入；翻译后所有成功的导入都能写入，不再出现"扣了额度却用不了"。
- 前端：额度在接口返回前不显示、开始按钮禁用；审核列表在分类/菜品名下显示"原文：…"，顶部提示已从 X 翻译成 Y（Pro / Free 文案不同）。

## 图片模型升级为 gpt-image-2.6-sunburst（2026-11-14）

- `taomenu-ai` 的 `OPENAI_IMAGE_MODEL` 从 `gpt-image-2` 改为 `gpt-image-2.6-sunburst`，只影响 Pro 的菜品照片美化。
- 文本模型 `gpt-6-luna` 目前没有接入点：菜单识别和翻译自 #28 起全部走 MiMo，代码里已没有 OpenAI 文本模型配置。以后若恢复 OpenAI 文本链路，应使用 `gpt-6-luna`。

## 导入草稿可以放弃；旧版无法写入的草稿自动作废（2026-11-14，#29 跟进）

- 问题：修复前识别出的法语草稿（门店菜单是英语）恢复后无法写入，也没有任何入口放弃或重新上传，店主被卡住。
- 新增 `POST /api/owner/stores/:storeId/menu-imports/:importId/discard`（店主鉴权 + 只能操作本店导入）→ `discardMenuImport`：draft/queued/needs_review/failed 可放弃，状态改为 `cancelled` 并删除 R2 源文件；processing 时返回 409（Worker 会覆盖结果）。
- 额度：放弃本身不产生额度；还没识别过就放弃（`cancelled` 且 `completedAt` 为空）不计入。已经识别出结果再放弃的仍计入，避免反复识别再放弃白用额度。
- `getLatestMenuImport` 先调用 `retireUnappliableMenuImport`：已有分类、建议语言与主语言不同、且没有原文（修复前的草稿）时，标记为 `failed` + `LOCALE_MISMATCH`（失败不占额度，相当于退还），该状态不可重试（源文件已删），面板直接显示上传入口。GET 接口改为先读草稿再统计额度。
- 前端：审核区始终有「放弃并重新识别」；草稿无法写入时按钮放在提示框里并突出显示；排队中和上传后未开始（draft）也能放弃；cancelled 状态显示上传入口。

## Free 多语言放开、AI 翻译防退化与前台唤醒（2026-11-14～11-20）

- **Free 开放第 2 种菜单语言与 AI 翻译**：Free `maxMenuLocales` 由 1 放宽到 2（基础语言 + 1 种），并开放每月 `FREE_AI_TRANSLATIONS_PER_MONTH`（10 次）整单 AI 翻译；第 3 种语言才弹 Pro 付费墙。跨语言照片导入时若门店尚有语言名额，自动保留原文作为第二语言译文。
- **MiMo 翻译防原样回吐**：MiMo 在输入输出同名 `name` 字段且 `vi → en` 时会把越南菜名原样写回。提示词改为显式传入源/目标语言全称、输入字段改名 `sourceName`，并要求本地特色菜名附目标语言释义；若返回字段几乎全部与原文相同，直接判定任务失败、不写草稿、不扣月度额度。
- **顾客菜单去语言前缀与门店封面图**：产品 app 为 `localePrefix: 'never'`，带 `/zh/m/...` 等前缀的顾客菜单链接在 `middleware.ts` 统一 307 到去前缀路径并保留语言状态；`store_branding` 新增 `cover_image_key`（migration `0017_store_cover.sql`），店主可在设置页上传门店封面图并在顾客菜单页顶展示。
- **前台轮询防后台节流**：浏览器会将后台标签页的 `setInterval` 节流到分钟级；老板端订单页与顾客订单状态页统一在 `visibilitychange`、`focus`、`pageshow` 时立即补拉，并用请求序号门控避免过期响应把列表闪空；老板端出现新单时触发金色高亮条与提示音。

## Pro 年付、Pro+ 套餐与限时促销体系（2026-11-16）

- **套餐与年付计费**：`PLAN_IDS` 扩展为 `free` / `pro` / `pro_plus`（`hasProEntitlements` 共享 Pro 功能权益，`isProPlusPlan` 区分 Google 地图与社交平台协助运营权益）。Pro 与 Pro+ 均支持月付/年付切换，年付统一按 `ANNUAL_MONTHS_CHARGED = 10` 个月计价用满 12 个月（UI 展示「赠送 2 个月」及约合月价，不展示折数）。
- **Pro+ 升级与对接表单**：开通后在设置页解锁 `store_social_onboarding` 表单（migration `0018_pro_plus_onboarding.sql`，表未迁移时读接口优雅回落空对象；刚付款 webhook 尚未落库时凭 `stripePlanSubscriptionId` 亦允许提交）。已有 Pro 订阅升级 Pro+ 时调 `updatePlanSubscriptionPrice` 直接切换现有 Subscription Item 的 Price，避免重复创建订阅双扣款；Stripe 侧 Pro+ Product 须同步配置与 Pro 相同的 `tax_code`。
- **限时促销时间窗**：集中定义于 `packages/shared/src/promos.ts`，统一按 `Asia/Ho_Chi_Minh` 当地日判定是否生效并计算倒计时。圣诞促销：Pro 月付享 30 天试用、年付挂 50% 优惠券（`STRIPE_PROMO_PRO_ANNUAL_COUPON_ID`，两者互斥且优惠券严禁挂月付）；Pro+ 早鸟期使用独立 Promo Price ID（等同 Pro 标价），截止日后新购自动切回正价 Price ID。

## 可选菜品价格与 D1 表重建外键级联踩坑（2026-11-22）

- **菜品不标价（时价 / 询问店员）**：`menu_items.price_amount` 与 `order_items` 行金额允许 `null`，顾客端显示「询问店员」并在购物车/下单提示中区分含未标价菜品的订单；存量 `0` 仍代表真实免费菜品，禁止自动转为 `null`。
- **D1 表重建迁移踩坑（重要）**：SQLite 修改列 `NOT NULL` 约束必须重建表，但 **Cloudflare D1 强制启用外键且忽略 `PRAGMA foreign_keys = OFF`**，同时 `PRAGMA defer_foreign_keys = ON` **不会禁用 `ON DELETE CASCADE`**——直接 `DROP TABLE menu_items` 会级联清空 `menu_item_translations`、`modifier_groups`、`modifiers` 等所有子表数据！在 D1 重建带级联子表的父表时，必须遵循 migration `0019_optional_item_price.sql` 模式：先将所有依赖子表拷入无外键的 `__bak` 临时表 → 按「孙表 → 子表 → 父表」顺序 DROP → 创建新表结构 → 按「父表 → 子表 → 孙表」顺序恢复数据并删除备份表（由 `packages/db/src/optional-item-price-migration.test.ts` 验证）。
- **Workers Observability 默认关闭**：三个 Worker（`app` / `website` / `ai`）的 `wrangler.jsonc` 统一设 `observability.enabled = false`，避免日常高频调用产生不必要的日志额度消耗；线上排障时再按需临时开启。

## Push 链路与终端配对决策（2026-12-26，#35–#40）

- **多店独立订阅（#37）**：migration `0020_push_subscriptions_store_endpoint.sql` 移除 `endpoint` 全局唯一索引，改为 `(store_id, endpoint)` 复合唯一索引；推送标题统一为 `TaoMenu · ${storeName}`。
- **可靠性与 Cron 补扫（#35, #38）**：
  - `processOneOutboxEvent` 采用原子抢占（可回收超过 2 分钟卡死的 `processing`）、10 分钟防过期、先查 `notification_deliveries` 再发送去重、失败退避重试（15s/30s/60s/120s）；`push.test` 失败标 `failed` 且接口返回 410/409/502。
  - TTL 由 60s 提至 600s；400/403 视为需重订并停用旧订阅。
  - `apps/app/custom-worker.ts` 包装 OpenNext Worker 并挂每分钟 Cron 触发 `processDueOutbox`；纯 Web Push 发送逻辑抽到零 Next.js 依赖的 `apps/app/lib/push-sender.ts`，`scheduled` 直接传 `env` 与 `createDb(env.DB)`，不走 ALS 请求上下文。
  - `/admin/push` 提供最近投递事件、状态码与错误诊断汇总。
- **订阅自动恢复（#36）**：SW 的 `pushsubscriptionchange` 直接 POST `/api/push/subscription-change` 并通知窗口；`NotificationSetup` 启动时比对本机订阅、VAPID key 与服务端记录，不一致或被停用时静默补存或强制重订。
- **手动配对码（#40）**：`/terminal/pair` 支持直接输入 8 位配对码，iOS Safari 非 standalone 访问 `?code=` 时提示先添加到主屏幕再输入配对码。
- **博客链接校验（#39）**：`sync-cms-articles.test.ts` 禁止正文、摘要和 SEO 描述出现 `taomenu.app`。

## Enhancement 收尾决策（2026-12-26，#31–#34, #41）

- **店主通知入口（#34）**：`getOwnerOverview` 新增 `readiness.activePushSubscriptionCount`；`/app/orders` 顶部复用 `NotificationSetup`（`variant="banner"`），首页 checklist 新增「开启新订单通知」步骤并跳转 `/app/orders`（进度改为动态总数）。`NotificationSetup` 等待本机订阅同步后再决定展示，已订阅态不再重复渲染开启按钮；`stripPushVerifyParam` 保留当前路径和 query 参数。
- **顾客菜单性能优化（#41）**：`packages/shared/src/currency.ts` 缓存 `Intl.NumberFormat`（上限 64 条）。堂食与外带顾客菜单页改为 Server Component 预取 `initialMenu` 直出首包 HTML（异常时回落客户端拉取），首次挂载语言一致时跳过重复请求。`CustomerMenuCategories` 与 `CustomerMenuItemCard` 用 `memo` + 稳定回调隔离重渲染，去掉粘性页头 `backdrop-blur`、补 `decoding="async"` 与图片优先级提示，并对第 2 个及之后分类应用 `content-visibility: auto`（附 `@supports not` 的 `contain` 回退）。
- **营销站 AEO 与 Hero 交互（#32, #33）**：首页 Hero 文案仅在触摸设备（`pointer: coarse`）禁用误选高亮，示例菜单 CTA 升级为带图标次级按钮并移至主按钮后；定价页首屏同步露出示例菜单按钮。新增静态 Route Handlers `/llms.txt`、`/llms-full.txt` 与 `/robots.txt`（替换原 `robots.ts`），显式放行主流 AI 爬虫并引用 `llms.txt`，所有链接与价格均从 `@taomenu/shared` 与站点配置动态生成。
- **Clarity 流量打标（#31）**：`packages/shared/src/clarity.ts` 统一构造引导脚本，在异步加载前即入队 `site`、`surface`、`traffic`、`traffic_reason` 标签（支持 `?tm_traffic=self|qa|bot|clear` 持久化至 `localStorage`、识别 `localhost`/`*.workers.dev`、`navigator.webdriver` 及自动化/Bot UA）。已登录页面通过 `ClarityIdentify`（`actorRole` 避免触发 ARIA role lint）上报不透明 `userId`，Admin 自动标为 `traffic = self`。上线后需在 Clarity 后台保存默认过滤视图（`traffic = real`）并在个人/Grok 浏览器各访问一次带 `?tm_traffic=` 的 URL。

## 营销站跨语言 SEO、内容深化与 IndexNow 收敛（2026-12-29，#42）

- **跨语言 URL slug 全面本地化与单跳 301**：
  - `vi` 保持全部 12 个落地页与 9 篇博客的越南语 slug 不变；`en`/`zh`/`ja` 的 12 个落地页（`apps/website/lib/landing-slugs.ts`）与 `en`/`zh` 的 9 篇博客（`apps/website/lib/blog-slugs.ts`；`ja` 博客已在 #12 本地化）全部切换为本语言 ASCII slug，且全局互不重名。
  - `next.config.ts` 开启 `skipTrailingSlashRedirect: true`，关闭 Next.js / OpenNext `routingHandler` 在调用 `middleware.ts` 之前抢先执行的 `handleTrailingSlashRedirect`（308）；`middleware.ts` 直接从原始 `new URL(request.url).pathname` 读取未剥离尾斜杠的路径，先做 `/en` 前缀与尾斜杠候选剥离，再走 `resolveBlogRedirect` / `resolveLandingRedirect` 并用标准 `new URL(...)` 构造跳转，保证带尾斜杠或 `/en` 前缀的旧链接（如 `/en/menu-qr-cho-quan-an/`）一步 301 到最终 canonical，不出现 `308 → 301` 两跳；普通路径（如 `/pricing/`）仍由 `middleware.ts` 保持 308 去尾斜杠。
  - `buildLandingAlternates`、`buildBlogAlternates`、`app/sitemap.ts`、`LocaleSwitcher`、`llms.txt` 与全部 MDX/Markdown 站内链接统一输出新 canonical URL（`internal-links.test.ts` 全量守卫）。
- **博客本地权威源合并与结构化数据**：
  - `lib/cms-blog.ts` 在构建期与本地开发优先加载受 Git 追踪的 `content/blog/{locale}/*.md`（启用独立的 `seoTitle` 与 `seoDescription`，避免 `<title>` 与 `<h1>` 机械重复），同时保留远端 CMS 新增文章合并及 Worker 运行时 `MUICV_CMS` + `toCmsLookupSlugs` 全语言新旧 slug 双向回退；部署后跑 `pnpm blog:sync` 即可将 `en`/`zh` 改名按文章 ID 原地同步回 `muicv` D1。
  - 博客详情页新增 `BreadcrumbList` JSON-LD，并通过 `extractMarkdownFaq` 从文章可见 FAQ 章节自动提取问答注入 `FAQPage` JSON-LD（确保结构化数据与可见正文严格一致）。
- **纯 SSG 缓存一致性与 IndexNow 301 旧路径合并推送**：
  - 移除 `app/sitemap.ts` 与 `cms-blog.ts` 中残留的 `revalidate: 86400`，使 `/blog` 与 `/sitemap.xml` 不再退化为 1 天 ISR，与只读 `staticAssetsIncrementalCache` 完全对齐。Workers Custom Domain 直接在边缘节点执行并命中 Static Assets 预渲染缓存（无传统 CDN 反代层 `cf-cache-status` 属正常架构）。
  - `scripts/indexnow-submit.ts`（`lib/indexnow.ts`）默认将当前 `sitemap.xml` 的 112 条 canonical URL 与全部 63 条历史 301 越南语 slug 旧 URL 合并去重推送，促使 Bing/Yandex 尽快重抓旧 URL 并完成 301 索引替换。
