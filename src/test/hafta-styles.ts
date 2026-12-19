import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll } from 'vitest';

/** jsdom uygulama CSS'ini yüklemez. Yerinde süzgeci gerçek görünürlük kurallarıyla sına. */
export function installWeekStyles() {
  const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
  const style = document.createElement('style');
  style.textContent = css.match(/\.koro-hafta-suzgec[^{}]+\{[^}]+\}/g)?.join('\n') ?? '';
  beforeAll(() => {
    document.head.append(style);
  });
  afterAll(() => style.remove());
}
