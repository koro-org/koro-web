import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';

import { type BotView, RETENTION_DAYS } from '../view';

/** Metin anahtarları (sıra burada). */
const COLLECTED = ['title', 'time', 'place', 'source', 'clubs'] as const;
const NOT_COLLECTED = ['people', 'rawPage', 'images', 'social', 'login'] as const;
const MANNERS = ['robots', 'gap', 'rate', 'official'] as const;

const LINK = 'font-medium text-primary underline underline-offset-2 break-all';
const CODE = 'block whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-sm';

/**
 * KoroBot bilgi sayfası (WEB-092, Q-68; BE-210 User-Agent'ı buraya bağlanır): ne toplandığı, ne toplanmadığı, nezaket
 * kuralları, robots.txt ile engelleme, saklama ve kaldırma yolu. Alan adı ve iletişim adresi ayardan (`botView`).
 * **Metin taslaktır:** hukukçu onayına kadar (WEB-092 ticket'ı, DOC-003 hukukçu listesi).
 */
export async function BotPage({ view }: { view: BotView }) {
  const t = await getTranslations('bot');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p className="text-lg text-muted-foreground">{t('intro')}</p>

      <SectionCard aria-labelledby="bot-identity">
        <h2 id="bot-identity">{t('identity.title')}</h2>
        <p>{t('identity.body')}</p>
        <code className={CODE}>{view.userAgent}</code>
      </SectionCard>

      <SectionCard aria-labelledby="bot-collected">
        <h2 id="bot-collected">{t('collected.title')}</h2>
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

      <SectionCard aria-labelledby="bot-manners">
        <h2 id="bot-manners">{t('manners.title')}</h2>
        <ul className="list-disc ps-6">
          {MANNERS.map((key) => (
            <li key={key}>{t(`manners.items.${key}`)}</li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard aria-labelledby="bot-block">
        <h2 id="bot-block">{t('block.title')}</h2>
        <p>{t('block.body')}</p>
        <pre className={CODE}>{view.robotsExample}</pre>
        <p className="text-sm text-muted-foreground">{t('block.note')}</p>
      </SectionCard>

      <SectionCard aria-labelledby="bot-retention">
        <h2 id="bot-retention">{t('retention.title')}</h2>
        <p>{t('retention.body', { days: RETENTION_DAYS })}</p>
      </SectionCard>

      <SectionCard aria-labelledby="bot-removal">
        <h2 id="bot-removal">{t('removal.title')}</h2>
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
    </main>
  );
}
