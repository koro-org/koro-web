import { BadgeCheckIcon, ExternalLinkIcon } from 'lucide-react';
import { getFormatter, getTimeZone, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Amblem } from '@/components/koro/kulup-karti';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { buttonVariants } from '@/components/ui/button';
import { RichText } from '@/features/events/components/rich-text';
import { type RichBlock, toRichBlocks } from '@/features/events/rich-text';
import { DurumCipi } from '@/features/me/components/site-page';
import { shortTime } from '@/features/me/short-time';
import { labelOr } from '@/features/public/labels';
import { eventPath, orgPath, postPath } from '@/features/public/paths';
import { safeExternalUrl } from '@/features/public/text';
import { Link } from '@/i18n/navigation';
import type { EventOrgDTO, PostDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import { formatCalendarDay } from '../calendar-day';
import { postTitle } from '../seo';
import { type PostHideMode, PostReaderActions } from './post-reader-actions';

/** Düz, tek paragraflık duyuruda başlık aynı metnin kopyasıysa tam metni bağlantı olarak tut.
 * Kısa girişler, farklı başlıklar, zengin içerik ve bağlantılar aynen kalır. */
function repeatedTitle(post: PostDTO, blocks: RichBlock[]): string | undefined {
  const [paragraph] = blocks;
  if (
    post.kind !== 'text' ||
    !post.title ||
    blocks.length !== 1 ||
    paragraph?.type !== 'paragraph' ||
    paragraph.content.length !== 1
  )
    return;
  const [line] = paragraph.content;
  if (line?.type !== 'text' || line.bold || line.italic || line.href) return;
  if (line.text === post.title) return line.text;
  const prefix = post.title.replace(/(?:\.\.\.|…)$/, '');
  if (
    prefix !== post.title &&
    prefix.includes(' ') &&
    prefix.length > line.text.length / 2 &&
    line.text.length > prefix.length &&
    line.text.startsWith(prefix)
  )
    return line.text;
}

/**
 * Gönderinin kısa yayın zamanı ("Şimdi", "3 sa", "12 Ara"; `shortTime`): akış kartı ve ana sayfanın kompakt duyuru kartı
 * ortak.
 */
export async function postTime(publishedAt: string): Promise<string> {
  const [t, format, timeZone] = await Promise.all([
    getTranslations('feed.time'),
    getFormatter(),
    getTimeZone(),
  ]);
  const when = shortTime(publishedAt, new Date());
  if (when.unit === 'date')
    return format.dateTime(when.date, { day: 'numeric', month: 'short', timeZone });
  return when.unit === 'now' ? t('now') : t(when.unit, { count: when.count });
}

/**
 * Akış gönderileri (koro-design B10 `koro-akis-liste`, WEB-111; `getFeed`, `listMySavedPosts`, `listMyHiddenPosts`):
 * kartlar alt alta. Okur eylemleri yalnız Go `viewer` döndürdüyse (oturumlu okur ipucu). `hide="refresh"`: akışta
 * "Gizle" kartı akıştan düşürür (kaydedilenlerde yok); `hide="undo"`: gizlenenlerde geri al (WEB-038).
 */
export async function PostList({
  items,
  hide,
}: {
  items: PostDTO[];
  hide?: Exclude<PostHideMode, 'status'>;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {items.map((post) => (
        <li key={post.post_id}>
          <PostArticle
            post={post}
            link
            actions={
              post.viewer ? (
                <PostReaderActions
                  postId={post.post_id}
                  viewer={post.viewer}
                  hide={hide}
                  likeCount={post.like_count}
                />
              ) : null
            }
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Gönderi kartı (koro-design `koro-akis-gonderi`, WEB-111; akış kartı, gönderi sayfası ve "Senin için" fırsat kartı
 * ortak): yazar (amblem, ad + doğrulama tiki, kısa zaman), "Tanıtım" çipi (ticari içerik), başlık (listede gönderi
 * sayfasına bağlantı), gövde (Tiptap JSON kapalı ağaçla, `toRichBlocks`), fırsat bloğu (tür, yer, son başvuru,
 * uygun sınıflar; dış bağlantılı fırsatta "Başvuru sayfasına git", iletişim talebiyle gelende tek satır), etkinlik
 * paylaşımında etkinliğe giden takvim yapraklı bağlantı (düzenleyen başka kuruluşsa adıyla), eylem satırı. Görseller
 * imzalı adres olduğu için çizilmez (alternatif metinleri ekran okuyucuya listelenir; NOTLAR §6.9).
 * `headingLevel` 1: gönderi sayfası; 4: panelin öneri bölümü. `badges`: başlık altındaki ek rozetler (öneri gerekçesi).
 */
export async function PostArticle({
  post,
  headingLevel = 2,
  link = false,
  actions,
  badges,
  eventCard,
}: {
  post: PostDTO;
  headingLevel?: 1 | 2 | 3 | 4;
  /** Başlık gönderi sayfasına bağlanır (liste kartı). */
  link?: boolean;
  actions?: ReactNode;
  badges?: ReactNode;
  /** Gönderi sayfasında bağlı etkinliğin büyük kartı (verilirse küçük bağlantının yerine). */
  eventCard?: ReactNode;
}) {
  const [t, types, modes, format, timeZone, whenText] = await Promise.all([
    getTranslations('feed'),
    getTranslations('feed.opportunityTypes'),
    getTranslations('feed.workModes'),
    getFormatter(),
    getTimeZone(),
    post.published_at ? postTime(post.published_at) : null,
  ]);
  const authorPath = orgPath(post.author.kind, post.author.slug);
  const titleId = `post-${post.post_id}`;
  const Heading = `h${headingLevel}` as const;
  const body = toRichBlocks(post.body_json);
  const repeated = repeatedTitle(post, body);
  const title = repeated ?? postTitle(post);
  const opportunity = post.opportunity;
  const applyUrl = safeExternalUrl(opportunity?.external_url);
  const place = [
    opportunity?.city,
    opportunity?.work_mode ? labelOr(modes, opportunity.work_mode) : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        // Gönderi sayfasında da kart (`koro-akis-gonderi--detay`).
        'flex min-w-0 flex-col gap-3 rounded-koro-kart bg-card p-5 ring-[1.5px] ring-border ring-inset [&_p]:mb-0',
      )}
    >
      <header className="flex items-start gap-3">
        <Amblem name={post.author.name} seed={post.author.org_id} size="sm" />
        <p className="m-0 flex min-w-0 flex-1 flex-col text-sm">
          <span className="inline-flex flex-wrap items-center gap-1 font-bold">
            {authorPath ? (
              <Link href={authorPath} className="text-foreground no-underline hover:underline">
                {post.author.name}
              </Link>
            ) : (
              post.author.name
            )}
            {post.author.verified ? (
              <BadgeCheckIcon
                role="img"
                aria-label={t('verified')}
                className="size-[18px] text-primary"
              />
            ) : null}
          </span>
          {post.published_at ? (
            <span className="text-muted-foreground">
              <time dateTime={post.published_at}>{whenText}</time>
              {post.edited_at ? ` · ${t('edited')}` : null}
            </span>
          ) : null}
        </p>
        {post.commercial_label ? <DurumCipi>{t('commercial')}</DurumCipi> : null}
      </header>
      <Heading
        id={titleId}
        className={cn(
          'my-0 font-bold break-words',
          headingLevel === 1
            ? 'text-[32px] leading-[38px] tracking-[-0.025em]'
            : 'text-xl leading-[26px] tracking-[-0.01em]',
        )}
      >
        {link ? (
          <Link
            href={postPath(post.post_id)}
            className="text-foreground no-underline hover:underline"
          >
            {title}
          </Link>
        ) : (
          title
        )}
      </Heading>
      {badges}
      {!repeated && body.length > 0 ? <RichText blocks={body} /> : null}
      {post.media.length > 0 ? (
        <ul aria-label={t('media')} className="sr-only">
          {post.media.map((m) => (
            <li key={m.file_id}>{m.alt_text || t('imageWithoutAlt')}</li>
          ))}
        </ul>
      ) : null}
      {opportunity ? (
        <div className="flex flex-col gap-3 rounded-[20px] bg-muted p-4">
          <p>
            <DurumCipi className="bg-card">{labelOr(types, opportunity.type)}</DurumCipi>
          </p>
          <dl className="m-0 flex flex-wrap gap-x-5 gap-y-2 [&_dd]:m-0 [&_dd]:font-bold [&_dt]:text-[13px] [&_dt]:font-normal [&_dt]:text-muted-foreground">
            {place ? (
              <div>
                <dt>{t('place')}</dt>
                <dd>{place}</dd>
              </div>
            ) : null}
            {opportunity.deadline ? (
              <div>
                <dt>{t('deadline')}</dt>
                <dd>
                  <time dateTime={opportunity.deadline}>
                    {formatCalendarDay(format, opportunity.deadline)}
                  </time>
                </dd>
              </div>
            ) : null}
            {opportunity.eligible_years?.length ? (
              <div>
                <dt>{t('eligibleYears')}</dt>
                <dd>{t('eligibleYearsValue', { years: opportunity.eligible_years.join(', ') })}</dd>
              </div>
            ) : null}
          </dl>
          {opportunity.apply_via === 'external_url' && applyUrl ? (
            <a
              href={applyUrl}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className={buttonVariants({ size: 'sm', className: 'self-start' })}
            >
              {t('applyExternal')}
              <ExternalLinkIcon aria-hidden="true" />
              <span className="sr-only"> {t('newTab')}</span>
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">{t('applyContact')}</p>
          )}
        </div>
      ) : null}
      {post.event
        ? (eventCard ?? (
            <Link
              href={eventPath(post.event.event_id, post.event.slug)}
              className="flex items-center gap-3 self-start rounded-[16px] bg-muted p-2 pe-4 text-foreground no-underline hover:bg-accent"
            >
              <TakvimYapragi date={post.event.starts_at} timeZone={timeZone} size="sm" />
              <span className="flex flex-col">
                <span className="font-bold">{post.event.title}</span>
                <span className="text-[13px] text-muted-foreground">
                  {format.dateTime(new Date(post.event.starts_at), {
                    timeStyle: 'short',
                    timeZone,
                  })}
                  {post.event.org && post.event.org.org_id !== post.author.org_id ? (
                    <EventOrganizer org={post.event.org} />
                  ) : null}
                </span>
              </span>
            </Link>
          ))
        : null}
      {actions ?? (
        <p className="text-sm text-muted-foreground">{t('likes', { count: post.like_count })}</p>
      )}
    </article>
  );
}

async function EventOrganizer({ org }: { org: EventOrgDTO }) {
  const t = await getTranslations('feed');
  return (
    <>
      {' · '}
      {t('eventOrganizer')}: {org.name}
    </>
  );
}
