import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

/**
 * Bağlantı rengi ve kontrast (WEB-136): sınıfsız bağlantı nötr yüzeyde `primary`, dolu renkli zeminde zeminin ön plan
 * rengidir. Oranlar `globals.css`'in kendi değerlerinden hesaplanır (WCAG 2.x, küçük metin ≥ 4,5).
 */
const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');

function block(start: string): Record<string, string> {
  const from = css.indexOf(start);
  if (from < 0) throw new Error(`blok yok: ${start}`);
  const text = css.slice(from, css.indexOf('\n}', from));
  return Object.fromEntries([...text.matchAll(/--([a-z-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
}

const fixed = Object.fromEntries(
  [...css.matchAll(/^\s+--(koro-[a-z-]+): (#[0-9a-f]{6});/gm)].map((m) => [m[1], m[2]]),
);

/** `#rrggbb` ya da `oklch(L C H)` → doğrusal sRGB. */
function linear(value: string): number[] {
  if (value.startsWith('#'))
    return [1, 3, 5].map((i) => {
      const c = parseInt(value.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  const [L = 0, C = 0, H = 0] = value.match(/[\d.]+/g)!.map(Number);
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.min(1, Math.max(0, c)));
}

function contrast(a: string, b: string): number {
  const [x, y] = [a, b].map((value) => {
    const [r = 0, g = 0, bl = 0] = linear(value);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl + 0.05;
  }) as [number, number];
  return Math.max(x, y) / Math.min(x, y);
}

/** `--baglanti`'yı verilen değere ayarlayan kuralın zeminleri. */
const surfaces = (value: string) => {
  const rule = [...css.matchAll(/:where\(([^)]*)\) \{\s*--baglanti: (\w+);/g)].find(
    (m) => m[2] === value,
  );
  return [...(rule?.[1] ?? '').matchAll(/\.bg-([a-z-]+)/g)].map((m) => m[1]!);
};

const filled = surfaces('currentcolor');
const neutral = surfaces('initial');

describe('sınıfsız bağlantının zemine göre rengi', () => {
  it('ön planı olan her renk belirteci iki listeden birinde', () => {
    const paired = [...css.matchAll(/--color-([a-z-]+?)-(?:foreground|ustu):/g)].map((m) => m[1]!);
    expect(paired.length).toBeGreaterThan(10);
    expect(paired.filter((token) => ![...filled, ...neutral].includes(token))).toEqual([]);
  });

  it.each(['beyaz', 'mavi', 'gece'])(
    '%s: zeminin ön planı ve nötr yüzeyde primary ≥ 4,5',
    (name) => {
      const theme: Record<string, string> = { ...fixed, ...block(`[data-theme='${name}'] {`) };
      const low: string[] = [];
      for (const token of filled) {
        const on = theme[`${token}-foreground`] ?? theme[`${token}-ustu`];
        if (on && contrast(on, theme[token]!) < 4.5) low.push(token);
      }
      for (const token of neutral)
        if (contrast(theme.primary!, theme[token]!) < 4.5) low.push(`primary/${token}`);
      expect(low).toEqual([]);
    },
  );
});

describe('seçim denetimleri (WEB-141)', () => {
  // Beyaz ve mavi açık tema, gece koyu tema; işaret kendi dolgusunda, dolgu ve boş kutunun çizgisi zeminde ≥ 3:1.
  it.each(["[data-theme='beyaz']", "[data-theme='mavi']", "[data-theme='gece']"])(
    '%s: topuz, nokta, onay ve kutu çizgisi ayırt edilir (WCAG 1.4.11)',
    (theme) => {
      const t = block(`${theme} {`);
      const pairs: [string, string][] = [
        ['secili-nokta', 'primary'],
        ['primary-foreground', 'primary'],
        ['card', 'primary'],
        ['primary', 'background'],
        ['input', 'card'],
        ['input', 'muted'],
      ];
      for (const [a, b] of pairs) {
        expect(contrast(t[a]!, t[b]!), `${a} / ${b}`).toBeGreaterThanOrEqual(3);
      }
    },
  );
});

describe('odak halkası (WEB-150)', () => {
  it('yalnız programla odaklanan başlıkta ve "İçeriğe geç" hedefinde kapalı', () => {
    expect(css).toMatch(/\n {2}:focus-visible \{\n {4}outline: 3px solid var\(--color-ring\);/);
    const silent = [...css.matchAll(/([^\n{}]+:focus-visible) \{\s*outline: none;/g)];
    expect(silent.map((m) => m[1]!.trim())).toEqual([
      '[data-skip-focus]:focus-visible',
      ":is(h1, h2, h3, h4, h5, h6)[tabindex='-1']:focus-visible",
    ]);
  });
});
