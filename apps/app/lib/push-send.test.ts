import { describe, expect, it } from 'vitest';
import { classifyPushResponseStatus, PUSH_TTL_SECONDS } from './push-sender';

describe('push-send helpers', () => {
  it('TTL 设置为 10 分钟，避免设备短时离线丢单提醒（issue #38）', () => {
    expect(PUSH_TTL_SECONDS).toBe(600);
  });

  it('正确分类推送服务 HTTP 状态码（issue #36, #38）', () => {
    expect(classifyPushResponseStatus(200)).toEqual({
      ok: true,
      statusCode: 200,
      permanentFailure: false,
      needsResubscribe: false,
    });
    expect(classifyPushResponseStatus(201)).toEqual({
      ok: true,
      statusCode: 201,
      permanentFailure: false,
      needsResubscribe: false,
    });
    expect(classifyPushResponseStatus(400)).toEqual({
      ok: false,
      statusCode: 400,
      permanentFailure: false,
      needsResubscribe: true,
    });
    expect(classifyPushResponseStatus(403)).toEqual({
      ok: false,
      statusCode: 403,
      permanentFailure: false,
      needsResubscribe: true,
    });
    expect(classifyPushResponseStatus(404)).toEqual({
      ok: false,
      statusCode: 404,
      permanentFailure: true,
      needsResubscribe: false,
    });
    expect(classifyPushResponseStatus(410)).toEqual({
      ok: false,
      statusCode: 410,
      permanentFailure: true,
      needsResubscribe: false,
    });
    expect(classifyPushResponseStatus(500)).toEqual({
      ok: false,
      statusCode: 500,
      permanentFailure: false,
      needsResubscribe: false,
    });
    expect(classifyPushResponseStatus(0)).toEqual({
      ok: false,
      statusCode: 0,
      permanentFailure: false,
      needsResubscribe: false,
    });
  });
});
