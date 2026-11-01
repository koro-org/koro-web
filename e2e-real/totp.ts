import { createHmac } from 'node:crypto';

/**
 * RFC 6238 TOTP (SHA-1, 6 hane, 30 sn): Go'nun MFA kaydıyla aynı parametreler (koro-backend
 * `loadtest/k6/lib/totp.js`, `cmd/koro/smoke_integration_test.go`). Yalnız test hesaplarının koşuya özgü sırrı için.
 */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;

function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('base32: geçersiz karakter');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function currentStep(now = Date.now()): number {
  return Math.floor(now / 1000 / STEP_SECONDS);
}

/** `step` adımının kodu. */
export function totp(secretBase32: string, step = currentStep()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', base32Decode(secretBase32)).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const bin =
    ((mac[offset]! & 0x7f) << 24) |
    (mac[offset + 1]! << 16) |
    (mac[offset + 2]! << 8) |
    mac[offset + 3]!;
  return String(bin % 1_000_000).padStart(6, '0');
}

/**
 * `afterStep`'ten sonraki ilk adımın kodu: Go aynı kodun ikinci kullanımını reddeder (tekrar koruması), bu yüzden
 * kayıt onayında kullanılan adım geçene kadar beklenir (en çok 30 sn).
 */
export async function freshTotp(
  secretBase32: string,
  afterStep: number | undefined,
): Promise<{ code: string; step: number }> {
  let step = currentStep();
  while (afterStep !== undefined && step <= afterStep) {
    const wait = (step + 1) * STEP_SECONDS * 1000 - Date.now() + 250;
    await new Promise((resolve) => setTimeout(resolve, Math.max(wait, 50)));
    step = currentStep();
  }
  return { code: totp(secretBase32, step), step };
}
