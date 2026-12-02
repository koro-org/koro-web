import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';

import { type BotView, KOROBOT_ANCHOR, RETENTION_DAYS } from '../view';

/** Metin anahtarları (sıra burada). */
const COLLECTED = ['title', 'time', 'place', 'source', 'clubs'] as const;
const NOT_COLLECTED = ['people', 'rawPage', 'images', 'social', 'login'] as const;
const MANNERS = ['robots', 'gap', 'rate', 'official'] as const;

const LINK = 'font-medium text-primary underline underline-offset-2 break-all';
const CODE = 'block whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-sm';

/**
 * Kaynaklar (07 Ç-15, §6.2; WEB-094 taşıması, içerik WEB-092): toplanan etkinliklerin nereden geldiği, ne toplanmadığı,
 * kaydın kaldırılması, kulübün sahiplenilmesi ve KoroBot (`#korobot`: User-Agent, nezaket kuralları, robots.txt ile
 * engelleme, saklama). Uzun açıklamanın sitedeki tek yeri burası; başlığın altında paragraf yok (07 ilke 2). Alan adı
 * ve iletişim adresi ayardan (`botView`). **Metin taslaktır:** hukukçu onayına kadar (WEB-092, DOC-003).
 */
export async function SourcesPage({ view }: { view: BotView }) {
  const t = await getTranslations('sources');
  return (
    <main id="main">
      <h1>{t('title')}</h1>

      <SectionCard aria-labelledby="sources-collected">
        <h2 id="sources-collected">{t('collected.title')}</h2>
        <p>{t('collected.intro')}</p>
        <ul className="list-disc ps-6">
          {COLLECTED.map((key) => (
            <li key={key}>{t(`collected.items.${key}`)}</li>
          ))}
        </ul>
        <h3>{t('notCollected.title')}</h3>
        <ul className="list-disc ps-6">
          {NOT_COLLECTED.map((key) => (
            <li key={key}>{t(`notCollected.items.${key}`)}</li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t('collected.label')}</p>
      </SectionCard>

      <SectionCard aria-labelledby="sources-removal">
        <h2 id="sources-removal">{t('removal.title')}</h2>
        <p>{t('removal.button')}</p>
        {view.contact ? (
          <p>
            {view.contact.kind === 'email' ? t('removal.email') : t('removal.form')}{' '}
            <a
              href={view.contact.href}
              className={LINK}
              rel={view.contact.kind === 'url' ? 'noopener noreferrer' : undefined}
            >
              {view.contact.label}
            </a>
          </p>
        ) : null}
      </SectionCard>

      <SectionCard aria-labelledby="sources-claim">
        <h2 id="sources-claim">{t('claim.title')}</h2>
        <p>{t('claim.body')}</p>
      </SectionCard>

      <SectionCard id={KOROBOT_ANCHOR} aria-labelledby="sources-korobot" className="scroll-mt-24">
        <h2 id="sources-korobot">{t('korobot.title')}</h2>
        <p>{t('korobot.intro')}</p>
        <h3>{t('identity.title')}</h3>
        <p>{t('identity.body')}</p>
        <code className={CODE}>{view.userAgent}</code>
        <h3>{t('manners.title')}</h3>
        <ul className="list-disc ps-6">
          {MANNERS.map((key) => (
            <li key={key}>{t(`manners.items.${key}`)}</li>
          ))}
        </ul>
        <h3>{t('block.title')}</h3>
        <p>{t('block.body')}</p>
        <pre className={CODE}>{view.robotsExample}</pre>
        <p className="text-sm text-muted-foreground">{t('block.note')}</p>
        <h3>{t('retention.title')}</h3>
        <p>{t('retention.body', { days: RETENTION_DAYS })}</p>
      </SectionCard>
    </main>
  );
}
