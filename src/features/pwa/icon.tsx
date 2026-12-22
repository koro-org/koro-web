import { ImageResponse } from 'next/og';

import type { IconFile } from './files';
import { PWA_COLORS } from './theme';

/**
 * Uygulama simgesi (WEB-057): birincil renk zemin üstünde geometrik "K" (yazı tipine bağlı değil). Tasarım paketinde
 * (koro-design#1) logo gelince yalnız bu çizim değişir. PNG'yi Next'in `ImageResponse`'u üretir (`next/og`, ek
 * bağımlılık yok); rota derlemede bir kez çizer.
 *
 * - `any`: yuvarlak köşe (%22), çizim kenara yakın; köşeler saydam.
 * - `maskable` (ve Apple): tam dolgu; çizim güvenli bölgede (merkezden %40 yarıçaplı daire; çizimin köşesi merkezden ≈ %35).
 */
export const ICON_REVISION = 'k-glyph-1';

const GLYPH = 'M30 18 V82 M74 18 L36 56 M50 43 L76 82';

export function renderIcon({ size, purpose }: IconFile): ImageResponse {
  const glyph = Math.round(size * (purpose === 'maskable' ? 0.64 : 0.72));
  const radius = purpose === 'maskable' ? 0 : Math.round(size * 0.22);
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: PWA_COLORS.icon.background,
        borderRadius: radius,
      }}
    >
      <svg width={glyph} height={glyph} viewBox="0 0 100 100" fill="none">
        <path
          d={GLYPH}
          stroke={PWA_COLORS.icon.foreground}
          strokeWidth={14}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>,
    { width: size, height: size },
  );
}

/** Simgenin HTTP yanıtı (`/pwa/<ad>.png`, `/favicon.ico`): bir gün önbellek, sürüm değişince yeni çizim gelir. */
export function iconResponse(icon: IconFile): Response {
  const image = renderIcon(icon);
  image.headers.set('Cache-Control', 'public, max-age=86400');
  return image;
}
