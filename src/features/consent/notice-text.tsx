import type { ReactNode } from 'react';

import type { NoticeDTO } from '@/lib/api/generated/model';

import { NoticeBody } from './notice-body';

/**
 * Bir metnin (aydınlatma, rıza, kullanım koşulları) açılır gösterimi. Gövde ortak Markdown işleyicisiyle çizilir
 * (`NoticeBody`, WEB-081); açılır kutu formun ya da bölümün içinde durduğu için Markdown başlıkları `h3`'ten başlar.
 * Metin, sayfanın dilinden farklı olabilir (Go yedek dile düşer): `lang` metnin kendi dilidir.
 */
export function NoticeText({ notice, summary }: { notice: NoticeDTO; summary?: ReactNode }) {
  return (
    <details>
      <summary>{summary ?? notice.title}</summary>
      <NoticeBody notice={notice} headingStart={3} />
    </details>
  );
}
