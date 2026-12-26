export function normalizeManualPairingCode(raw: string): string {
  return raw.replace(/[^\d]/g, '').slice(0, 8);
}

export function isValidPairingCodeInput(raw: string): boolean {
  return /^\d{8}$/.test(normalizeManualPairingCode(raw));
}
