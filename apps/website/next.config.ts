import createMDX from '@next/mdx';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const withMDX = createMDX({
  options: {
    remarkPlugins: ['remark-gfm'],
  },
});

const nextConfig: NextConfig = {
  // 关闭框架在 middleware 之前抢先执行的尾斜杠 308 重定向，交由 middleware.ts 统一处理：
  // 使带尾斜杠的历史旧 slug（如 /menu-qr-cho-quan-an/、/en/menu-qr-cho-quan-an/）一步 301 到新 canonical，
  // 避免 308 → 301 两跳；普通路径（如 /pricing/）仍由 middleware.ts 保持 308 去尾斜杠。
  skipTrailingSlashRedirect: true,
  transpilePackages: ['@taomenu/shared', '@taomenu/ui'],
  images: {
    loader: 'custom',
    loaderFile: './image-loader.ts',
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1600],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 300],
  },
};

export default withNextIntl(withMDX(nextConfig));

initOpenNextCloudflareForDev();
