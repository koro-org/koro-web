import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { evidenceDisplay, type EvidenceFileState, type EvidencePurpose } from '../evidence';

/**
 * Kayda bağlı kanıt dosyası (dekont, teslim kanıtı …; BE-154): durum `clean` (ya da alan yok) → indirme düğmesi
 * (`download`; imzalı adres yine yalnız tıklanınca); `pending` → tarama notu, düğme yok; `rejected` → "reddedildi
 * (güvenlik taraması)" rozeti, düğme yok, okura kimin yenileyeceği; yenileyebilen rolde (ipucu çağıranda) `replace`
 * (`ReplaceEvidence`). `closed`: kayıt kapandı, yenileme yok (ör. kapanan sipariş kalemi, BE-158; Go 409
 * `orders.invalid_state`) → "artık yenilenemez", `replace` çizilmez. `replacedAt` (ör. `fulfillment_evidence_replaced_at`,
 * BE-158): her durumda "dosya yenilendi (tarih)" damgası. Sunucu ve istemci bileşenlerinde kullanılır (durumsuz).
 */
export function EvidenceFile({
  purpose,
  state,
  download,
  replace,
  closed = false,
  replacedAt,
}: {
  purpose: EvidencePurpose;
  state: EvidenceFileState | undefined;
  download: ReactNode;
  replace?: ReactNode;
  closed?: boolean;
  replacedAt?: string;
}) {
  const t = useTranslations('evidence');
  const format = useFormatter();
  const stamp = replacedAt ? (
    <p>
      {t('replaced')}{' '}
      <time dateTime={replacedAt}>
        {format.dateTime(new Date(replacedAt), { dateStyle: 'medium', timeStyle: 'short' })}
      </time>
    </p>
  ) : null;
  const action = closed ? undefined : replace;
  const rejectedHint = () => {
    if (closed) return t('closed');
    return action ? t(`${purpose}.replaceHint`) : t(`${purpose}.waiting`);
  };
  let body: ReactNode;
  switch (evidenceDisplay(state)) {
    case 'download':
      body = download;
      break;
    case 'pending':
      body = <p>{t('pending')}</p>;
      break;
    case 'rejected':
      body = (
        <div>
          <p>
            <strong>{t(`${purpose}.rejected`)}</strong> {rejectedHint()}
          </p>
          {action ?? null}
        </div>
      );
      break;
  }
  return (
    <>
      {body}
      {stamp}
    </>
  );
}

/** Liste satırı için kısa durum notu: yalnız reddedilmiş ya da taranmamış dosyada bir şey çizer. */
export function EvidenceStateNote({
  purpose,
  state,
}: {
  purpose: EvidencePurpose;
  state: EvidenceFileState | undefined;
}) {
  const t = useTranslations('evidence');
  switch (evidenceDisplay(state)) {
    case 'download':
      return null;
    case 'pending':
      return <p>{t(`${purpose}.pendingShort`)}</p>;
    case 'rejected':
      return (
        <p>
          <strong>{t(`${purpose}.rejected`)}</strong>
        </p>
      );
  }
}
