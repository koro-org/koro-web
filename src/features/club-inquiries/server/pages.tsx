import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { GeriBaglanti } from '@/components/koro/geri-baglanti';
import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { baglantiClassName, FiltreBos } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { OrgForbidden } from '@/features/org/components/org-forbidden';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import {
  getGetReceivedClubInquiryUrl,
  getGetSentClubInquiryUrl,
  getListClubInquiryBlocksUrl,
  getListReceivedClubInquiriesUrl,
  getListSentClubInquiriesUrl,
  type getSentClubInquiryResponse,
  type listClubInquiryBlocksResponse,
  type listSentClubInquiriesResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { serverEnv } from '@/lib/env';
import { isUuid } from '@/lib/ids';
import { cn } from '@/lib/utils';

import { inquiryPaths, type InquirySurface, sideOf } from '../api';
import { BlockedCompanies } from '../components/blocked-companies';
import { InquiryList } from '../components/inquiry-list';
import { InquiryThread } from '../components/inquiry-thread';
import { INQUIRY_GROUPS, INQUIRY_MESSAGE_PAGE_SIZE, INQUIRY_PAGE_SIZE } from '../model';
import { requireInquiries } from './status';

/**
 * Yazışma sayfaları (WEB-189): şirkette Mesajlar › Kulüpler, kulüp ve üniversitede Talepler. Üç panelin rota dosyaları
 * bu iki işleyiciyi çağırır (tür dışında aynı). Solda talepler, sağda seçilen talep; dar ekranda talep açıkken liste
 * yerine dönüş bağlantısı. Süzgeç (`?durum=`: Go `status_group`) ikisinin üstünde, talep açıkken de korunur. Yazışma kapalıysa sayfa bulunamadı, okurun
 * iki adımlı doğrulaması eksikse paneldeki ortak uyarı (`requireInquiries`; WEB-210). Önbelleksiz; çağıran
 * `guardOrgPage` içinde bekler.
 */
type Search = Promise<SearchParams>;

/** Yazışma sayfalarının `searchParams`'ı. */
export type InquirySearch = { searchParams: Search };

export async function renderInquiries(ctx: OrgContext, search: Search): Promise<ReactNode> {
  return renderMailbox(ctx, await search);
}

export async function renderInquiry(
  ctx: OrgContext,
  inquiryId: string,
  search: Search,
): Promise<ReactNode> {
  if (!isUuid(inquiryId)) notFound();
  return renderMailbox(ctx, await search, inquiryId);
}

/** Talep alınmayan şirketler (WEB-203): yalnız kulüp ve üniversitede. */
export async function renderInquiryBlocks(ctx: OrgContext): Promise<ReactNode> {
  const { mfaRequired } = await requireInquiries(ctx);
  if (mfaRequired) return <OrgForbidden code="authz.mfa_required" />;
  const [t, first] = await Promise.all([
    getTranslations('clubInquiries'),
    fetchMine<listClubInquiryBlocksResponse>(
      getListClubInquiryBlocksUrl(ctx.orgId, { limit: INQUIRY_PAGE_SIZE }),
    ),
  ]);
  return (
    <main id="main">
      <PanelSayfa>
        <div className="flex flex-col [&>p]:mt-0">
          <GeriBaglanti href={ctx.paths.receivedInquiries}>{t('list.back')}</GeriBaglanti>
          <PanelBaslik>{t('blocks.title')}</PanelBaslik>
        </div>
        {first.items.length === 0 ? (
          <BosDurum kind="start" title={t('blocks.empty')} description={t('blocks.emptyBody')} />
        ) : (
          <>
            <Ikincil>{t('blocks.intro')}</Ikincil>
            <BlockedCompanies
              orgId={ctx.orgId}
              first={first}
              mediaOrigin={serverEnv().KORO_PUBLIC_MEDIA_ORIGIN}
            />
          </>
        )}
      </PanelSayfa>
    </main>
  );
}

async function renderMailbox(
  ctx: OrgContext,
  search: SearchParams,
  activeId?: string,
): Promise<ReactNode> {
  const { mfaRequired } = await requireInquiries(ctx);
  if (mfaRequired) return <OrgForbidden code="authz.mfa_required" />;
  const surface: InquirySurface = { orgId: ctx.orgId, kind: ctx.kind };
  const side = sideOf(surface);
  const paths = inquiryPaths(surface);
  const group = enumParam(search, STATUS_PARAM, INQUIRY_GROUPS);
  const list = side === 'company' ? getListSentClubInquiriesUrl : getListReceivedClubInquiriesUrl;
  const one = side === 'company' ? getGetSentClubInquiryUrl : getGetReceivedClubInquiryUrl;
  const [t, first, thread] = await Promise.all([
    getTranslations('clubInquiries'),
    fetchMine<listSentClubInquiriesResponse>(
      list(ctx.orgId, { limit: INQUIRY_PAGE_SIZE, ...(group ? { status_group: group } : {}) }),
    ),
    activeId
      ? fetchMine<getSentClubInquiryResponse>(
          one(ctx.orgId, activeId, { limit: INQUIRY_MESSAGE_PAGE_SIZE }),
        )
      : undefined,
  ]);
  const blocks =
    side === 'host' ? (
      <Link href={ctx.paths.inquiryBlocks} className={cn(baglantiClassName, 'w-fit')}>
        {t('blocks.title')}
      </Link>
    ) : null;
  return (
    <main id="main">
      <PanelSayfa genis>
        <PanelBaslik>{t('list.title')}</PanelBaslik>
        {first.items.length === 0 && !thread && !group ? (
          <>
            <BosDurum
              kind="start"
              title={t(`empty.${side}.title`)}
              description={t(`empty.${side}.body`)}
              action={
                side === 'company' ? (
                  <Link
                    href={ctx.paths.company.calendar}
                    className={buttonVariants({ size: 'sm' })}
                  >
                    {t('empty.company.action')}
                  </Link>
                ) : undefined
              }
            />
            {blocks}
          </>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Dar ekranda talep açıkken liste gibi süzgeç de gizlenir. */}
            <div
              className={cn(
                'flex-wrap items-center justify-between gap-x-6 gap-y-3 [&>nav]:mb-0',
                thread ? 'hidden lg:flex' : 'flex',
              )}
            >
              <FilterNav
                chips
                label={t('filter.label')}
                path={paths.list}
                name={STATUS_PARAM}
                {...(group ? { current: group } : {})}
                options={[
                  { label: t('filter.all') },
                  ...INQUIRY_GROUPS.map((value) => ({ value, label: t(`filter.${value}`) })),
                ]}
              />
              {blocks}
            </div>
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
              <div className={cn('min-w-0 flex-col gap-3', thread ? 'hidden lg:flex' : 'flex')}>
                {first.items.length === 0 ? (
                  <FiltreBos title={t('filter.empty')} clearHref={paths.list} />
                ) : (
                  <nav aria-label={t('list.title')}>
                    <InquiryList
                      // Süzgeç değişince eklenen sayfalar kalmaz.
                      key={group ?? ''}
                      surface={surface}
                      // İki okuma aynı anda gider: açık talebin satırı da talebin kendi okumasını gösterir ("Yeni" kalmaz).
                      first={{
                        ...first,
                        items: first.items.map((item) =>
                          item.club_inquiry_id === activeId && thread ? thread.inquiry : item,
                        ),
                      }}
                      mediaOrigin={serverEnv().KORO_PUBLIC_MEDIA_ORIGIN}
                      {...(group ? { group } : {})}
                      {...(activeId ? { activeId } : {})}
                    />
                  </nav>
                )}
              </div>
              {thread ? (
                <div className="flex min-w-0 flex-col gap-3">
                  <div className="lg:hidden [&>p]:my-0">
                    <GeriBaglanti
                      href={group ? `${paths.list}?${STATUS_PARAM}=${group}` : paths.list}
                    >
                      {t('list.back')}
                    </GeriBaglanti>
                  </div>
                  <InquiryThread
                    key={thread.inquiry.club_inquiry_id}
                    surface={surface}
                    first={thread}
                  />
                </div>
              ) : first.items.length === 0 ? null : (
                <p className="m-0 hidden rounded-2xl px-6 py-8 text-center text-muted-foreground ring-1 ring-border ring-inset lg:block">
                  {t('list.choose')}
                </p>
              )}
            </div>
          </div>
        )}
      </PanelSayfa>
    </main>
  );
}
