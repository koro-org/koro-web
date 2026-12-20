import type { ReactNode } from 'react';

/**
 * Başlık satırının görünümü (`p1-baslik-satiri`): h1 solda, araçlar sağda; dar ekranda alta kırılır. Sayfalar bunu
 * doğrudan değil `PanelBaslik` ile kullanır (şirket panelinde bölüm başlığı kipi, WEB-166).
 */
export function BaslikSatiri({
  children,
  sag,
  id,
}: {
  children: ReactNode;
  sag?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h1 id={id} className="m-0 flex flex-wrap items-center gap-3 panel-baslik-1">
        {children}
      </h1>
      {sag ? <div className="flex flex-wrap items-center gap-3">{sag}</div> : null}
    </div>
  );
}
