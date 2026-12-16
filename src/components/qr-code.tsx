'use client';

// Satır içi SVG yalnız istemci modülünde (WEB-122; gerekçe `koro-isaret.tsx`, kural `src/architecture.test.ts`).
import { useMemo } from 'react';
import { encode } from 'uqr';

/**
 * Tarayıcıda QR kodu (Q-19; `uqr`, MIT, bağımlılıksız): bilet QR yükü ve TOTP kurulum URI'si
 * (`otpauth://`). Değer yalnız çağıran bileşenin belleğindedir; sunucuya, URL'ye, tarayıcı deposuna, loga gitmez.
 *
 * CSP (`src/lib/security/csp.ts`, `unsafe-inline` yok): SVG React DOM öğesi olarak çizilir; `dangerouslySetInnerHTML`,
 * `data:`/`blob:` adresi, `<img>`, satır içi `style` yok (yalnız SVG sunum öznitelikleri). Değer metin olarak sayfaya
 * yazılmaz; yalnız modül deseni (`path`) olarak görünür. Erişilebilir ad değeri içermez (`label`).
 */
const QUIET_ZONE = 4;

/** Değer → koyu modüllerin tek SVG yolu (saf; birim testli). `size` sessiz bölge dahil kenar uzunluğu. */
export function qrPath(value: string): { size: number; path: string } {
  const { size, data } = encode(value, { ecc: 'M', border: QUIET_ZONE });
  let path = '';
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return { size, path };
}

/**
 * `size`: çizim kenarı (px; bilet QR'ı en az 240, tam ekranda 320 — koro-design). `className` verilirse varsayılan
 * çerçeve (kenar çizgisi, dikey boşluk) yerine geçer (bilet koçanı QR'ı kendi beyaz kutusunda çizer).
 */
export function QrCode({
  value,
  label,
  size: px = 240,
  className,
}: {
  value: string;
  label: string;
  size?: number;
  className?: string;
}) {
  const { size, path } = useMemo(() => qrPath(value), [value]);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      width={px}
      height={px}
      shapeRendering="crispEdges"
      className={className ?? 'mx-auto my-4 block h-auto max-w-full rounded-md border'}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
