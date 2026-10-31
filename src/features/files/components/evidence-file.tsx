import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { evidenceDisplay, type EvidenceFileState, type EvidencePurpose } from '../evidence';

/**
 * Kayda bağlı kanıt dosyası (dekont, teslim kanıtı …; BE-154): durum `clean` (ya da alan yok) → indirme düğmesi
 * (`download`; imzalı adres yine yalnız tıklanınca); `pending` → tarama notu, düğme yok; `rejected` → "reddedildi
 * (güvenlik taraması)" rozeti, düğme yok, okura kimin yenileyeceği; yenileyebilen rolde (ipucu çağıranda) `replace`
 * (`ReplaceEvidence`). Sunucu ve istemci bileşenlerinde kullanılır (durumsuz).
 */
export function EvidenceFile({
  purpose,
  state,
  download,
  replace,
}: {
  purpose: EvidencePurpose;
  state: EvidenceFileState | undefined;
  download: ReactNode;
  replace?: ReactNode;
}) {
  const t = useTranslations('evidence');
  switch (evidenceDisplay(state)) {
    case 'download':
      return <>{download}</>;
    case 'pending':
      return <p>{t('pending')}</p>;
    case 'rejected':
      return (
        <div>
          <p>
            <strong>{t(`${purpose}.rejected`)}</strong>{' '}
            {replace ? t(`${purpose}.replaceHint`) : t(`${purpose}.waiting`)}
          </p>
          {replace ?? null}
        </div>
      );
  }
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
