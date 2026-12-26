import { findPickupPointByToken, getPublishedMenuForStore } from '@taomenu/db';
import { isLocale } from '@taomenu/shared';
import { getLocale } from 'next-intl/server';
import { getDb } from '@/lib/db';
import { getPublicMenuMetadata } from '../../../public-menu-metadata';
import { CustomerPickupMenu, type PickupMenuPayload } from './customer-pickup-menu';

type PickupMenuPageProps = {
  params: Promise<{ storeSlug: string; pickupToken: string }>;
  searchParams: Promise<{ locale?: string | string[] }>;
};

function firstSearchParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export async function generateMetadata({ params, searchParams }: PickupMenuPageProps) {
  const { storeSlug } = await params;
  return getPublicMenuMetadata({
    storeSlug,
    pageKey: 'pickupMode',
    searchParams,
  });
}

export default async function PickupMenuPage({ params, searchParams }: PickupMenuPageProps) {
  const [{ pickupToken }, query] = await Promise.all([params, searchParams]);
  const requested = firstSearchParam(query.locale);
  const initialLocale = isLocale(requested) ? requested : await getLocale();

  let initialMenu: PickupMenuPayload | null = null;
  try {
    const db = getDb();
    const point = await findPickupPointByToken(db, pickupToken);
    if (point) {
      const menu = await getPublishedMenuForStore(db, point.storeId, initialLocale);
      if (menu) {
        initialMenu = {
          ...menu,
          pickupPoint: { name: point.name },
        };
      }
    }
  } catch {
    // 服务端预取失败时回退到客户端拉取，不阻断页面打开
  }

  return <CustomerPickupMenu pickupToken={pickupToken} initialMenu={initialMenu} />;
}
