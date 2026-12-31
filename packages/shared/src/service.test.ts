import { describe, expect, it } from 'vitest';
import { createServiceRequestSchema, recordPaymentSchema } from './service';

describe('createServiceRequestSchema', () => {
  it('接受合法的呼叫服务员与请求结账请求并自动裁剪幂等键空白', () => {
    const parsed = createServiceRequestSchema.safeParse({
      type: 'call_staff',
      idempotencyKey: '  idem-12345678  ',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        type: 'call_staff',
        idempotencyKey: 'idem-12345678',
      });
    }
  });

  it('拒绝未知请求类型以及过短或过长的幂等键', () => {
    expect(
      createServiceRequestSchema.safeParse({ type: 'unknown', idempotencyKey: 'idem-12345678' })
        .success,
    ).toBe(false);
    expect(
      createServiceRequestSchema.safeParse({ type: 'request_bill', idempotencyKey: 'short' })
        .success,
    ).toBe(false);
    expect(
      createServiceRequestSchema.safeParse({
        type: 'request_bill',
        idempotencyKey: 'k'.repeat(129),
      }).success,
    ).toBe(false);
  });
});

describe('recordPaymentSchema', () => {
  it('接受合法的人工收款记录与可选关联订单/会话 UUID', () => {
    const parsed = recordPaymentSchema.safeParse({
      method: 'cash',
      amount: 150_000,
      note: '  桌边现付  ',
      orderId: '11111111-1111-4111-8111-111111111111',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.note).toBe('桌边现付');
    }
  });

  it('拒绝负数、小数、超上限金额以及非法 UUID', () => {
    expect(recordPaymentSchema.safeParse({ method: 'cash', amount: -1 }).success).toBe(false);
    expect(recordPaymentSchema.safeParse({ method: 'cash', amount: 12.5 }).success).toBe(false);
    expect(
      recordPaymentSchema.safeParse({ method: 'bank_transfer', amount: 100_000_001 }).success,
    ).toBe(false);
    expect(recordPaymentSchema.safeParse({ method: 'other', orderId: 'not-a-uuid' }).success).toBe(
      false,
    );
  });
});
