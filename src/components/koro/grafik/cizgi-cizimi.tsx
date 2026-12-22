'use client';

/** Çizimin bir çizgisi; konumlar çizimin yüzdesidir (0–100, yukarıdan aşağı). */
export type CizilenCizgi = {
  anahtar: string;
  karsilastirma: boolean;
  /** Parçaların `d` değerleri. */
  yollar: readonly string[];
  /** Nokta olarak çizilenler: tek başına kalan ölçümler ve öne çıkan değer. */
  noktalar: readonly { x: number; y: number }[];
};

/**
 * `CizgiGrafigi`'nin çizimi. Etkileşimi yok; istemci modülü olması WEB-122'den (sunucudan akan SVG'nin çocukları CSP'ye
 * takılabilir). Çizgi esnek `viewBox`'ta, kalınlıklar ekran pikselindedir (`non-scaling-stroke`).
 */
export function CizgiCizimi({
  etiket,
  kilavuzlar,
  dikey,
  cizgiler,
}: {
  etiket: string;
  kilavuzlar: readonly number[];
  dikey?: number;
  cizgiler: readonly CizilenCizgi[];
}) {
  return (
    <svg
      role="img"
      aria-label={etiket}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible"
    >
      <g className="stroke-border" strokeWidth={1}>
        {kilavuzlar.map((y) => (
          <path key={y} d={`M0 ${y}H100`} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      {dikey === undefined ? null : (
        <path
          d={`M${dikey} 0V100`}
          className="stroke-muted-foreground"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {cizgiler.map(({ anahtar, karsilastirma, yollar, noktalar }) => {
        const renk = karsilastirma ? 'stroke-(--veri-5)' : 'stroke-(--veri-1)';
        return (
          <g key={anahtar} data-seri={anahtar} fill="none" strokeLinecap="round">
            {yollar.map((d) => (
              <path
                key={d}
                d={d}
                className={renk}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeDasharray={karsilastirma ? '5 5' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {/* Sıfır uzunluklu yuvarlak uçlu çizgi: esneyen çizimde de tam daire. */}
            {noktalar.map(({ x, y }) =>
              (
                [
                  ['stroke-card', 13],
                  [renk, 9],
                ] as const
              ).map(([sinif, kalinlik]) => (
                <path
                  key={`${x}-${kalinlik}`}
                  d={`M${x} ${y}h0.01`}
                  className={sinif}
                  strokeWidth={kalinlik}
                  vectorEffect="non-scaling-stroke"
                />
              )),
            )}
          </g>
        );
      })}
    </svg>
  );
}
