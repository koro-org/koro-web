import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { type ReactNode, Suspense } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { MetinBolumu, MetinDuzen } from '@/features/legal/components/metin-duzen';
import { ListeBasligi } from '@/features/public/components/liste-sayfasi';
import { CLUBS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { serverEnv } from '@/lib/env';

import { botView, CLAIM_ANCHOR, KOROBOT_ANCHOR } from '../view';

/** Bölümler ve çapaları (prototip sırası; `#korobot` `/bot` yönlendirmesinin, `#sahiplen` "Kulüpler için"in hedefi). */
const SECTIONS = [
  { key: 'collected', id: 'topluyoruz' },
  { key: 'notCollected', id: 'toplamiyoruz' },
  { key: 'removal', id: 'kaldirma' },
  { key: 'claim', id: CLAIM_ANCHOR },
  { key: 'korobot', id: KOROBOT_ANCHOR },
] as const;

/**
 * Kaynaklar (07 Ç-15; görünüm ve metin koro-design S1 B28, WEB-112): başlık, içindekiler solda, beş bölüm: ne
 * topluyoruz, ne toplamıyoruz, kaydın kaldırılması, kulübünü sahiplen ("Kulübünü bul" → kulüp listesi), KoroBot.
 * **Metin taslaktır:** görsel ve afiş toplama konusu hukuk onayıyla yeniden yazılacak (03 D-14; prototip notu).
 */
export async function SourcesPage() {
  const t = await getTranslations('sources');
  return (
    <main id="main" className="pb-14">
      <ListeBasligi>{t('title')}</ListeBasligi>
      <MetinDuzen toc={SECTIONS.map(({ key, id }) => ({ id, label: t(`${key}.title`) }))}>
        <MetinBolumu id={SECTIONS[0].id} title={t('collected.title')}>
          <p>{t('collected.what')}</p>
          <p>{t('collected.label')}</p>
        </MetinBolumu>
        <MetinBolumu id={SECTIONS[1].id} title={t('notCollected.title')}>
          <p>{t('notCollected.body')}</p>
        </MetinBolumu>
        <MetinBolumu id={SECTIONS[2].id} title={t('removal.title')}>
          <p>{t.rich('removal.body', { strong: (chunks) => <strong>{chunks}</strong> })}</p>
        </MetinBolumu>
        <MetinBolumu id={SECTIONS[3].id} title={t('claim.title')}>
          <p>{t('claim.body')}</p>
          <p className="mt-2">
            <Link href={CLUBS_PATH} className={buttonVariants({ size: 'sm' })}>
              {t('claim.cta')}
            </Link>
          </p>
        </MetinBolumu>
        <MetinBolumu id={SECTIONS[4].id} title={t('korobot.title')}>
          <p>{t('korobot.intro')}</p>
          <p>{t.rich('korobot.block', { code: (chunks) => <code>{chunks}</code> })}</p>
          <p>
            {t.rich('korobot.linktree', {
              code: (chunks) => <code>{chunks}</code>,
              contact: (chunks) => (
                <Suspense fallback={chunks}>
                  <BotContact>{chunks}</BotContact>
                </Suspense>
              ),
            })}
          </p>
        </MetinBolumu>
      </MetinDuzen>
    </main>
  );
}

/** "bize yaz": `KORO_BOT_CONTACT` ayarlıysa bağlantı, değilse düz metin (yer tutucu adres yok). Ayar istek anında okunur. */
async function BotContact({ children }: { children: ReactNode }) {
  await connection();
  const { contact } = botView(serverEnv());
  if (!contact) return children;
  return (
    <a href={contact.href} className="font-semibold text-primary underline underline-offset-3">
      {children}
    </a>
  );
}
