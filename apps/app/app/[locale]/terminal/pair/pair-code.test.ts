import { describe, expect, it } from 'vitest';
import { isValidPairingCodeInput, normalizeManualPairingCode } from './pair-code';

describe('pair-code helpers（issue #40）', () => {
  it('规范化输入：去掉空格、横线与非数字字符并截断到 8 位', () => {
    expect(normalizeManualPairingCode('1234 5678')).toBe('12345678');
    expect(normalizeManualPairingCode('1234-5678')).toBe('12345678');
    expect(normalizeManualPairingCode('ab12cd34567890')).toBe('12345678');
  });

  it('校验是否为完整 8 位数字配对码', () => {
    expect(isValidPairingCodeInput('12345678')).toBe(true);
    expect(isValidPairingCodeInput('1234 5678')).toBe(true);
    expect(isValidPairingCodeInput('1234-5678')).toBe(true);
    expect(isValidPairingCodeInput('1234567')).toBe(false);
    expect(isValidPairingCodeInput('')).toBe(false);
    expect(isValidPairingCodeInput('abcd1234')).toBe(false);
  });
});
