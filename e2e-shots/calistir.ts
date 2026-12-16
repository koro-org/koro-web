import { spawnSync } from 'node:child_process';

/**
 * `npm run shots [-- --yalniz-eksik] [playwright bayrakları]` (WEB-118): Playwright bilinmeyen bayrağı reddettiği için
 * `--yalniz-eksik` burada ortam değişkenine çevrilir (var olan görüntü atlanır; yük yüzünden kesilen koşuyu sürdürür).
 * Tek işçi her zaman.
 */
const args = process.argv.slice(2);
const yalnizEksik = args.includes('--yalniz-eksik');
const kalan = args.filter((a) => a !== '--yalniz-eksik');

const sonuc = spawnSync(
  'npx',
  ['playwright', 'test', '-c', 'playwright.shots.config.ts', '--workers=1', ...kalan],
  {
    stdio: 'inherit',
    env: { ...process.env, ...(yalnizEksik ? { KORO_SHOTS_ONLY_MISSING: '1' } : {}) },
  },
);
process.exit(sonuc.status ?? 1);
