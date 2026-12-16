'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { OnayPenceresi } from '@/components/koro/panel/onay';
import { useRouter } from '@/i18n/navigation';
import {
  downloadCompanyStudentCv,
  revokeCompanyAccessGrant,
} from '@/lib/api/generated/endpoints/students/students';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Öğrenci erişimi eylemleri (WEB-013; BE-046).
 *
 * - `CvDownload`: öğrencinin güncel CV'si; ≤ 5 dk imzalı adres **yalnız tıklanınca** ham istekle ve önbelleksiz alınır
 *   (`openSignedDownload`), adres çubuğuna/geçmişe girmez; her çağrı Go'da denetlenir.
 * - `RevokeAccessForm`: şirket düzey 3 erişimi bırakır (geri alınamaz: öğrenci yeniden izin vermeden profil açılmaz).
 *   Onay penceresiyle (koro-design `erisim-verenler.html` `#…-birak`; WEB-114), gövde boş, `Idempotency-Key` ile
 *   (adım yükseltme `OnayPenceresi`'nin `useApiAction`'ında). Başarıda listeye dönülür.
 */
export function CvDownload({ orgId, userId }: { orgId: string; userId: string }) {
  const t = useTranslations('companyStudents.actions');
  return (
    <ActionButton
      run={() => openSignedDownload(() => downloadCompanyStudentCv(orgId, userId, NO_STORE))}
    >
      {t('downloadCv')}
    </ActionButton>
  );
}

export function RevokeAccessForm({ orgId, userId }: { orgId: string; userId: string }) {
  const t = useTranslations('companyStudents.actions');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  return (
    <OnayPenceresi
      trigger={t('revoke')}
      title={t('revokeTitle')}
      body={t('revokeIntro')}
      confirm={t('revoke')}
      cancel={t('cancel')}
      run={async () => {
        const body = {};
        return okData(
          await revokeCompanyAccessGrant(orgId, userId, body, {
            headers: idempotency.headers(body),
          }),
        );
      }}
      onDone={() => {
        idempotency.reset();
        router.replace(orgPanelPaths('company', orgId).company.students);
      }}
    />
  );
}
