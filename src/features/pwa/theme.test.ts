import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { CSS_TOKEN_NAMES, oklchToHex, PWA_COLORS, PWA_TOKENS, type PwaTokenName } from './theme';

const css = readFileSync(new URL('../../app/globals.css', import.meta.url), 'utf8');

/** `globals.css`'teki açık (`:root`) ve koyu (`prefers-color-scheme: dark` içindeki `:root`) token değeri. */
function cssToken(name: string, scheme: 'light' | 'dark'): string | undefined {
  const darkStart = css.indexOf('@media (prefers-color-scheme: dark)');
  const block = scheme === 'light' ? css.slice(0, darkStart) : css.slice(darkStart);
  return new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim();
}

describe('PWA tema token’ları', () => {
  it.each(['light', 'dark'] as const)(
    '%s değerleri globals.css ile aynı (tek kaynak)',
    (scheme) => {
      for (const key of Object.keys(CSS_TOKEN_NAMES) as PwaTokenName[]) {
        expect(PWA_TOKENS[scheme][key], `${scheme} ${key}`).toBe(
          cssToken(CSS_TOKEN_NAMES[key], scheme),
        );
      }
    },
  );

  it('iki tema aynı token kümesini taşır; gece bloğu sistem koyu bloğunun aynısı (WEB-093, WEB-165)', () => {
    const block = (selector: string) => {
      const start = css.indexOf(`${selector} {`);
      expect(start, selector).toBeGreaterThan(-1);
      const body = css.slice(start, css.indexOf('}', start));
      return Object.fromEntries(
        [...body.matchAll(/(--[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]!.trim()]),
      );
    };
    const beyaz = block("[data-theme='beyaz']");
    const sistemGece = block(':root:not([data-theme])');
    const gece = block("[data-theme='gece']");
    expect(Object.keys(beyaz).length).toBeGreaterThan(20);
    expect(gece).toEqual(sistemGece);
    expect(Object.keys(gece).sort()).toEqual(
      Object.keys(beyaz)
        .filter((k) => k !== '--radius')
        .sort(),
    );
    // Mavi tema kalktı (koro-design v1.2): bloğu geri gelmesin; eski `data-theme="mavi"` `:root` (beyaz) ile kalır.
    expect(css).not.toContain("[data-theme='mavi']");
  });

  it('oklch → sRGB onaltılık', () => {
    expect(oklchToHex('oklch(1 0 0)')).toBe('#ffffff');
    expect(oklchToHex('oklch(0 0 0)')).toBe('#000000');
    // Bilinen değerler (CSS Color 4 başvuru çevirisi, ±1 yuvarlama payıyla aynı sonuç).
    expect(oklchToHex('oklch(0.628 0.2577 29.23)')).toBe('#ff0000');
    expect(oklchToHex('oklch(0.452 0.3132 264.05)')).toBe('#0000ff');
    expect(() => oklchToHex('#fff')).toThrow();
  });

  it('manifest renkleri geçerli #rrggbb', () => {
    for (const value of [
      PWA_COLORS.light.theme,
      PWA_COLORS.light.background,
      PWA_COLORS.dark.theme,
      PWA_COLORS.dark.background,
      PWA_COLORS.icon.background,
      PWA_COLORS.icon.foreground,
    ]) {
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
