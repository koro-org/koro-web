import type { ReactNode } from 'react';

import type { NoticeDTO } from '@/lib/api/generated/model';

/**
 * Bir metnin (aydınlatma, rıza, kullanım koşulları) açılır gösterimi. Go'nun `body_md`'si olduğu gibi, düz metin
 * paragrafları olarak gösterilir (Markdown işlenmez; işleyici tasarımla seçilecek). Metin, sayfanın dilinden
 * farklı olabilir (Go yedek dile düşer): `lang` metnin kendi dilidir.
 */
export function NoticeText({ notice, summary }: { notice: NoticeDTO; summary?: ReactNode }) {
  return (
    <details>
      <summary>{summary ?? notice.title}</summary>
      <NoticeBody notice={notice} />
    </details>
  );
}

/** Metnin gövdesi (açılır kutusuz; herkese açık sayfa da bunu çizer). Satır sonları korunur, uzun satır taşmaz. */
export function NoticeBody({ notice }: { notice: NoticeDTO }) {
  const paragraphs = notice.body_md
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <div lang={notice.locale} className="break-words whitespace-pre-line">
      {paragraphs.map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
    </div>
  );
}
