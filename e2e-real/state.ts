import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Koşu boyunca hesap durumu (koşuda değişen parola, TOTP sırrı, son kullanılan TOTP adımı). Dosyada tutulur:
 * Playwright bir test düşünce işçiyi yeniden başlatır ve modül belleği kaybolur; sonraki dosyalar MFA'sı kurulmuş
 * hesabı yine açabilmeli. Hesap başına ayrı dosya: başka hesapları açan paralel işçiler birbirinin kaydını ezmez. Yalnız
 * bu atılık yığının sentetik hesapları içindir; yığın her `up`'ta dizini siler (`scripts/e2e-real-stack.sh`). git'e
 * girmez (`.gitignore`).
 */
export type AccountState = { password?: string; totpSecret?: string; lastStep?: number };

const STATE_DIR = path.join(process.cwd(), 'e2e-real', '.state');

const fileOf = (email: string) => path.join(STATE_DIR, `${encodeURIComponent(email)}.json`);

export function accountState(email: string): AccountState {
  const file = fileOf(email);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as AccountState) : {};
}

export function rememberAccount(email: string, patch: AccountState): void {
  const state = { ...accountState(email), ...patch };
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(fileOf(email), `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
}
