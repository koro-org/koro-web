/**
 * PWA'nın kullandığı tema token'ları (WEB-057). Değerler `src/app/globals.css`'teki token'ların aynısıdır (tek kaynak
 * tema dosyası; `theme.test.ts` dosyadan okuyup eşitliği denetler, tasarım paketi gelince orada değişen değer burada
 * da değişmek zorunda kalır). Çevrimdışı sayfa oklch değerini olduğu gibi kullanır; manifest ve `theme-color` için
 * sRGB onaltılığa çevrilir (manifest ayrıştırıcıları oklch'yi tanımayabilir).
 */
export const PWA_TOKENS = {
  light: {
    background: 'oklch(0.99 0.002 260)',
    foreground: 'oklch(0.22 0.02 260)',
    mutedForeground: 'oklch(0.48 0.02 260)',
    primary: 'oklch(0.47 0.17 264)',
    primaryForeground: 'oklch(0.99 0 0)',
  },
  dark: {
    background: 'oklch(0.18 0.012 260)',
    foreground: 'oklch(0.95 0.005 260)',
    mutedForeground: 'oklch(0.75 0.015 260)',
    primary: 'oklch(0.74 0.12 264)',
    primaryForeground: 'oklch(0.18 0.03 264)',
  },
} as const;

export type PwaTokenName = keyof (typeof PWA_TOKENS)['light'];

/** `globals.css` token adı (`--muted-foreground`) ↔ buradaki anahtar. */
export const CSS_TOKEN_NAMES: Record<PwaTokenName, string> = {
  background: '--background',
  foreground: '--foreground',
  mutedForeground: '--muted-foreground',
  primary: '--primary',
  primaryForeground: '--primary-foreground',
};

const OKLCH = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/;

/** `oklch(L C H)` (L 0–1, H derece) → `#rrggbb` (sRGB, gamut dışı kanallar kırpılır). Björn Ottosson'un OKLab matrisi. */
export function oklchToHex(value: string): string {
  const match = OKLCH.exec(value.trim());
  if (!match) throw new Error(`oklch bekleniyordu: ${value}`);
  const [L, C, H] = match.slice(1).map(Number) as [number, number, number];
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const b = C * Math.sin(rad);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${linear
    .map((x) => {
      const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055;
      return Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
}

/** Manifest ve `<meta name="theme-color">` renkleri (manifest açık temayı taşır; koyu tema yalnız meta etiketinde, medya sorgusuyla). */
export const PWA_COLORS = {
  light: {
    theme: oklchToHex(PWA_TOKENS.light.primary),
    background: oklchToHex(PWA_TOKENS.light.background),
  },
  dark: {
    theme: oklchToHex(PWA_TOKENS.dark.background),
    background: oklchToHex(PWA_TOKENS.dark.background),
  },
  /** Simge (`icon.tsx`; Satori oklch tanımaz): birincil zemin + üstündeki metin rengi. */
  icon: {
    background: oklchToHex(PWA_TOKENS.light.primary),
    foreground: oklchToHex(PWA_TOKENS.light.primaryForeground),
  },
} as const;
