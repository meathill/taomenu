import { describe, expect, it } from 'vitest';
import { seedStore, seedUser } from '../testing/agent-fixtures';
import { createTestDb } from '../testing/memory-d1';
import { getStoreSocialOnboarding, upsertStoreSocialOnboarding } from './store-social-onboarding';

describe('Pro+ 社交主页对接表单仓储', () => {
  it('未填写时返回空默认对象，写入后自动裁剪空白并支持覆盖更新', async () => {
    const db = createTestDb();
    await seedUser(db, 'owner-1', 'owner@example.com');
    await seedStore(db, 'store-pro-plus', { plan: 'pro_plus' });

    expect(await getStoreSocialOnboarding(db, 'store-pro-plus')).toEqual({
      googleMapsUrl: '',
      tripadvisorUrl: '',
      instagramUrl: '',
      tiktokUrl: '',
      facebookUrl: '',
      notes: '',
      submittedAt: null,
    });

    const first = await upsertStoreSocialOnboarding(db, 'store-pro-plus', {
      googleMapsUrl: '  https://maps.app.goo.gl/abc  ',
      tripadvisorUrl: '   ',
      instagramUrl: 'https://instagram.com/pho',
      tiktokUrl: '',
      facebookUrl: 'https://facebook.com/pho',
      notes: '  主营河内牛肉粉  ',
    });
    expect(first).toMatchObject({
      googleMapsUrl: 'https://maps.app.goo.gl/abc',
      tripadvisorUrl: '',
      instagramUrl: 'https://instagram.com/pho',
      tiktokUrl: '',
      facebookUrl: 'https://facebook.com/pho',
      notes: '主营河内牛肉粉',
    });
    expect(first.submittedAt).toBeInstanceOf(Date);

    const updated = await upsertStoreSocialOnboarding(db, 'store-pro-plus', {
      googleMapsUrl: 'https://maps.app.goo.gl/xyz',
      tripadvisorUrl: 'https://tripadvisor.com/r/1',
      instagramUrl: '',
      tiktokUrl: '',
      facebookUrl: '',
      notes: '',
    });
    expect(updated).toMatchObject({
      googleMapsUrl: 'https://maps.app.goo.gl/xyz',
      tripadvisorUrl: 'https://tripadvisor.com/r/1',
      instagramUrl: '',
      notes: '',
    });
  });

  it('migration 0018 未执行（表不存在）时读取返回空默认对象，不报错', async () => {
    const db = createTestDb('0001_init.sql');
    const result = await getStoreSocialOnboarding(db, 'store-any');
    expect(result.submittedAt).toBeNull();
    expect(result.googleMapsUrl).toBe('');
  });
});
