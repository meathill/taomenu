# 测试指南

本文档定义 TaoMenu 各子包的单元/集成测试运行方式、核心业务不变量与测试约定。

## 运行

```bash
pnpm test
```

按包：

```bash
pnpm --filter @taomenu/shared test
pnpm --filter @taomenu/ui test
pnpm --filter @taomenu/db test
pnpm --filter @taomenu/app test
pnpm --filter @taomenu/ai test
pnpm --filter @taomenu/website test
```

租户隔离：`packages/db` 中 `getStoreIfMatches` 在 `storeId` 与 `StoreContext` 不一致时不得触库并返回 `null`。

菜单发布：`validateMenuForPublish` 覆盖空菜单、缺基础语言、Free 多语言、无可用菜。

订单：`priceOrderLines` 拒绝售罄/非法数量；`canTransition` 覆盖堂食/外带状态机。

token：`hashToken` / `tokensMatch` 对错误 token 必须失败。

Push：文案不含菜品/金额；测试推送 URL 含 subscription id 供点击验证。本地需配置 VAPID 后真机测锁屏收单。

## 约定

- 单元/集成测试用 Vitest（`packages/db` 使用基于 `node:sqlite` 的 `createMemoryD1` 内存夹具验证真实 SQL 与迁移）
- 修 bug 时先固化可复现用例，再改代码
- 业务状态机、金额、取餐号、租户隔离、SEO canonical/hreflang 与站内链接必须有测
- 运行 Playwright 浏览器测试时须加 `--reporter=list`，避免 HTML 报告服务挂起

## 覆盖率

优先保证 `@taomenu/shared` 纯函数/Schema、`@taomenu/db` 仓储与业务规则、`apps/*/lib` 路由/计费/SEO 辅助函数的完整覆盖；暂不设硬性百分比门槛，新功能与 bug 修复必须随提交附带回归用例。
