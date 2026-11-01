import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Koşu boyunca hesap durumu (koşuda değişen parola, TOTP sırrı, son kullanılan TOTP adımı). Dosyada tutulur:
 * Playwright bir test düşünce işçiyi yeniden başlatır ve modül belleği kaybolur; sonraki dosyalar MFA'sı kurulmuş
 * hesabı yine açabilmeli. Yalnız bu atılık yığının sentetik hesapları içindir; yığın her `up`'ta dosyayı siler
 * (`scripts/e2e-real-stack.sh`). git'e girmez (`.gitignore`).
 */
export type AccountState = { password?: string; totpSecret?: string; lastStep?: number };

export const STATE_FILE =
  process.env.E2E_REAL_STATE_FILE ?? path.join(process.cwd(), 'e2e-real', '.state.json');

function read(): Record<string, AccountState> {
  if (!existsSync(STATE_FILE)) return {};
  return JSON.parse(readFileSync(STATE_FILE, 'utf8')) as Record<string, AccountState>;
}

export function accountState(email: string): AccountState {
  return read()[email] ?? {};
}

export function rememberAccount(email: string, patch: AccountState): void {
  const all = read();
  all[email] = { ...all[email], ...patch };
  mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  writeFileSync(STATE_FILE, `${JSON.stringify(all, null, 2)}\n`, { mode: 0o600 });
}
