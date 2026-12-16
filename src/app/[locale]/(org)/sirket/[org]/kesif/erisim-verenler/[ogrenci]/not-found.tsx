'use client';

import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';

import { BosDurum } from '@/components/koro/bos-durum';
import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Profil açılmıyor (`durum=kaldirildi`/`bos`; WEB-114): öğrenci erişimini geri aldı ya da izin yok (Go 404; ikisi
 * ayırt edilmez) → "İletişim taleplerine git".
 */
export default function NotFound() {
  const t = useTranslations('companyStudents');
  const { org } = useParams<{ org: string }>();
  const paths = orgPanelPaths('company', org).company;
  return (
    <main id="main">
      <PanelSayfa>
        <p className="m-0">
          <Link href={paths.students} className="inline-flex min-h-9 items-center">
            {t('profile.back')}
          </Link>
        </p>
        <h1 className="m-0 panel-baslik-1">{t('revoked.heading')}</h1>
        <BosDurum
          kind="no-results"
          title={t('revoked.title')}
          description={t('revoked.body')}
          action={
            <Link
              href={paths.contactRequests}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('revoked.action')}
            </Link>
          }
        />
      </PanelSayfa>
    </main>
  );
}
