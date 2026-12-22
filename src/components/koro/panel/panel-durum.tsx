'use client';

import { LockKeyholeIcon, SearchXIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PanelPageName } from '@/components/shell/panel-section';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

import { PanelBaslik, PanelSayfa, YalinKart } from './panel-p2';
import { HataKutusu } from './sayfa';

const SIMGELER = { kilit: LockKeyholeIcon, yok: SearchXIcon };

/**
 * İçeriği açılamayan panel sayfası (WEB-193: erişim yok, iki adımlı doğrulama gerekiyor, askıda, bulunamadı). Dolu
 * sayfayla aynı çerçeve: sayfa başlığı → sekmeler → tek kart (simge, başlık, neden, tek sonraki adım). Menüdeki
 * sayfada h1 sayfanın adıdır, durum kartın h2'sidir; menüde olmayan adreste (ayrıntı) h1 durumun kendisidir. Hata hâli
 * `PanelRotaHatasi`.
 */
export function PanelDurum({
  title,
  body,
  action,
  icon = 'kilit',
  className,
}: {
  title: string;
  body: ReactNode;
  action?: ReactNode;
  icon?: keyof typeof SIMGELER;
  className?: string;
}) {
  return (
    <main id="main" data-durum={icon}>
      <PanelPageName>
        {(name) => (
          <PanelSayfa className={className}>
            <PanelBaslik>{name ?? title}</PanelBaslik>
            <YalinKart>
              <HataKutusu
                heading={name !== undefined}
                title={name === undefined ? undefined : title}
                body={body}
                action={action}
                icon={SIMGELER[icon]}
                iconClassName="text-muted-foreground"
                role={null}
              />
            </YalinKart>
          </PanelSayfa>
        )}
      </PanelPageName>
    </main>
  );
}

/** Aynı kart, içeriğinin kalanı okunabilen sayfada tek bölümün yerine (ör. üniversite ana sayfasında istatistikler). */
export function BolumDurumu({
  title,
  body,
  action,
}: {
  title: string;
  body: ReactNode;
  action?: ReactNode;
}) {
  return (
    <YalinKart>
      <HataKutusu
        heading
        title={title}
        body={body}
        action={action}
        icon={SIMGELER.kilit}
        iconClassName="text-muted-foreground"
        role={null}
      />
    </YalinKart>
  );
}

/** Panelin 404'ü (`not-found.tsx`; Go 404 → `notFound()`): menü yerinde kalır, panelin ana sayfasına bağlantı. */
export function PanelBulunamadi({ homeHref }: { homeHref: string }) {
  const t = useTranslations('errorPages');
  return (
    <PanelDurum
      icon="yok"
      title={t('notFound.title')}
      body={t('notFound.body')}
      action={
        <Link href={homeHref} className={buttonVariants({ variant: 'secondary' })}>
          {t('home')}
        </Link>
      }
    />
  );
}
