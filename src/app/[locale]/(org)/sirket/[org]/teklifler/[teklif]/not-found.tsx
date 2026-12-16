'use client';

import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';

import { BosDurum } from '@/components/koro/bos-durum';
import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { orgPanelPaths } from '@/lib/routes';

/** Paket yok (`durum=bos`; WEB-114): satıştan kalkmış ya da bağlantı eski → "Paketlere dön". */
export default function NotFound() {
  const t = useTranslations('purchases.offering');
  const { org } = useParams<{ org: string }>();
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t('notFound.heading')}</PanelBaslik>
        <BosDurum
          kind="no-results"
          title={t('notFound.title')}
          description={t('notFound.body')}
          action={
            <Link
              href={orgPanelPaths('company', org).offerings}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('back')}
            </Link>
          }
        />
      </PanelSayfa>
    </main>
  );
}
