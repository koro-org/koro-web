import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { GeriBaglanti } from '@/components/koro/geri-baglanti';
import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { fetchMine } from '@/features/me/server/fetch';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import {
  getGetReceivedClubInquiryUrl,
  getGetSentClubInquiryUrl,
  getListReceivedClubInquiriesUrl,
  getListSentClubInquiriesUrl,
  type getSentClubInquiryResponse,
  type listSentClubInquiriesResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { serverEnv } from '@/lib/env';
import { isUuid } from '@/lib/ids';
import { cn } from '@/lib/utils';

import { inquiryPaths, type InquirySurface, sideOf } from '../api';
import { InquiryList } from '../components/inquiry-list';
import { InquiryThread } from '../components/inquiry-thread';
import { INQUIRY_MESSAGE_PAGE_SIZE, INQUIRY_PAGE_SIZE } from '../model';
import { requireInquiries } from './status';

/**
 * Yazışma sayfaları (WEB-189): şirkette Mesajlar › Kulüpler, kulüp ve üniversitede Talepler. Üç panelin rota dosyaları
 * bu iki işleyiciyi çağırır (tür dışında aynı). Solda talepler, sağda seçilen talep; dar ekranda talep açıkken liste
 * yerine dönüş bağlantısı. Yazışma kapalıysa sayfa bulunamadı (`requireInquiries`). Önbelleksiz; çağıran
 * `guardOrgPage` içinde bekler.
 */
export function renderInquiries(ctx: OrgContext): Promise<ReactNode> {
  return renderMailbox(ctx);
}

export async function renderInquiry(ctx: OrgContext, inquiryId: string): Promise<ReactNode> {
  if (!isUuid(inquiryId)) notFound();
  return renderMailbox(ctx, inquiryId);
}

async function renderMailbox(ctx: OrgContext, activeId?: string): Promise<ReactNode> {
  await requireInquiries(ctx);
  const surface: InquirySurface = { orgId: ctx.orgId, kind: ctx.kind };
  const side = sideOf(surface);
  const paths = inquiryPaths(surface);
  const list = side === 'company' ? getListSentClubInquiriesUrl : getListReceivedClubInquiriesUrl;
  const one = side === 'company' ? getGetSentClubInquiryUrl : getGetReceivedClubInquiryUrl;
  const [t, first, thread] = await Promise.all([
    getTranslations('clubInquiries'),
    fetchMine<listSentClubInquiriesResponse>(list(ctx.orgId, { limit: INQUIRY_PAGE_SIZE })),
    activeId
      ? fetchMine<getSentClubInquiryResponse>(
          one(ctx.orgId, activeId, { limit: INQUIRY_MESSAGE_PAGE_SIZE }),
        )
      : undefined,
  ]);
  return (
    <main id="main">
      <PanelSayfa genis>
        <PanelBaslik>{t('list.title')}</PanelBaslik>
        {first.items.length === 0 && !thread ? (
          <BosDurum
            kind="start"
            title={t(`empty.${side}.title`)}
            description={t(`empty.${side}.body`)}
            action={
              side === 'company' ? (
                <Link href={ctx.paths.company.calendar} className={buttonVariants({ size: 'sm' })}>
                  {t('empty.company.action')}
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
            <nav
              aria-label={t('list.title')}
              className={cn('min-w-0 flex-col gap-3', thread ? 'hidden lg:flex' : 'flex')}
            >
              <InquiryList
                surface={surface}
                // İki okuma aynı anda gider: açık talebin satırı da talebin kendi okumasını gösterir ("Yeni" kalmaz).
                first={{
                  ...first,
                  items: first.items.map((item) =>
                    item.club_inquiry_id === activeId && thread ? thread.inquiry : item,
                  ),
                }}
                mediaOrigin={serverEnv().KORO_PUBLIC_MEDIA_ORIGIN}
                {...(activeId ? { activeId } : {})}
              />
            </nav>
            {thread ? (
              <div className="flex min-w-0 flex-col gap-3">
                <div className="lg:hidden [&>p]:my-0">
                  <GeriBaglanti href={paths.list}>{t('list.back')}</GeriBaglanti>
                </div>
                <InquiryThread
                  key={thread.inquiry.club_inquiry_id}
                  surface={surface}
                  first={thread}
                />
              </div>
            ) : (
              <p className="m-0 hidden rounded-2xl px-6 py-8 text-center text-muted-foreground ring-1 ring-border ring-inset lg:block">
                {t('list.choose')}
              </p>
            )}
          </div>
        )}
      </PanelSayfa>
    </main>
  );
}
