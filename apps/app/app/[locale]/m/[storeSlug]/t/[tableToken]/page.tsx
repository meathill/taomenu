import { findDiningTableByToken, getPublishedMenuForStore } from '@taomenu/db';
import { isLocale } from '@taomenu/shared';
import { getLocale } from 'next-intl/server';
import { getDb } from '@/lib/db';
import { getPublicMenuMetadata } from '../../../public-menu-metadata';
import { CustomerMenu, type MenuPayload } from './customer-menu';

type TableMenuPageProps = {
  params: Promise<{ storeSlug: string; tableToken: string }>;
  searchParams: Promise<{ locale?: string | string[] }>;
};

function firstSearchParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export async function generateMetadata({ params, searchParams }: TableMenuPageProps) {
  const { storeSlug } = await params;
  return getPublicMenuMetadata({
    storeSlug,
    pageKey: 'menu',
    searchParams,
  });
}

export default async function TableMenuPage({ params, searchParams }: TableMenuPageProps) {
  const [{ tableToken }, query] = await Promise.all([params, searchParams]);
  const requested = firstSearchParam(query.locale);
  const initialLocale = isLocale(requested) ? requested : await getLocale();

  let initialMenu: MenuPayload | null = null;
  try {
    const db = getDb();
    const table = await findDiningTableByToken(db, tableToken);
    if (table) {
      const menu = await getPublishedMenuForStore(db, table.storeId, initialLocale);
      if (menu) {
        initialMenu = {
          ...menu,
          table: { name: table.name },
        };
      }
    }
  } catch {
    // 服务端预取失败时回退到客户端拉取，不阻断页面打开
  }

  return <CustomerMenu tableToken={tableToken} initialMenu={initialMenu} />;
}
