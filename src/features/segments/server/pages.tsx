import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, readCursor } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { getGetEventUrl, type getEventResponse } from '@/lib/api/generated/endpoints/events/events';
import {
  getGetSegmentUrl,
  getListSegmentsUrl,
  type getSegmentResponse,
  type listSegmentsResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import type { SegmentDTO } from '@/lib/api/generated/model';
import { isUuid } from '@/lib/ids';

import { ArchiveSegment } from '../components/segment-forms';
import { SegmentSummary } from '../components/segment-summary';
import { type ChosenEvent, toChosenEvent } from '../definition';
import { SEGMENT_STATES, segmentState } from '../list';

/**
 * Segment sayfaları (WEB-011 kulüp, WEB-046 şirket; aynı liste ve ayrıntı iskeleti). Bileşen değil işlevdir: okumalar
 * sayfanın `guardOrgPage`'i içinde beklenir. Panele özgü olan yalnız oluşturma ve düzenleme formudur (kulüp: sabit
 * tanım "kulübün üyeleri" + ad değişikliği; şirket: tanım düzenleyicisi). Segment toplu tanımdır (kişisel veri yok):
 * imleç URL'de.
 */

/** Segment listesi (`listSegments`) + etkin listede yeni segment formu. */
export async function renderSegmentList(
  ctx: OrgContext,
  search: SearchParams,
  createForm: ReactNode,
): Promise<ReactNode> {
  const state = segmentState(search);
  const cursor = readCursor(search[CURSOR_PARAM]);
  const [t, page] = await Promise.all([
    getTranslations('segments'),
    fetchMine<listSegmentsResponse>(
      getListSegmentsUrl(ctx.orgId, {
        limit: ORG_PAGE_SIZE,
        cursor,
        ...(state === 'archived' ? { archived: true } : {}),
      }),
    ),
  ]);
  const query: Record<string, string> = state === 'archived' ? { [STATUS_PARAM]: state } : {};
  return (
    <main id="main">
      <h1>{t('list.title')}</h1>
      <p>{t('list.intro')}</p>
      {state === 'active' ? createForm : null}
      <FilterNav
        label={t('list.stateFilter')}
        path={ctx.paths.segments}
        name={STATUS_PARAM}
        current={state === 'archived' ? state : undefined}
        options={SEGMENT_STATES.map((value) => ({
          value: value === 'active' ? undefined : value,
          label: t(`list.states.${value}`),
        }))}
      />
      {page.items.length === 0 ? <EmptyState title={t('list.empty')} /> : null}
      <CardList>
        {page.items.map((segment) => (
          <CardListItem key={segment.segment_id}>
            <h2>
              <Link href={ctx.paths.segment(segment.segment_id)}>{segment.name}</Link>
            </h2>
            <SegmentSummary orgId={ctx.orgId} segment={segment} />
          </CardListItem>
        ))}
      </CardList>
      <Pager path={ctx.paths.segments} nextCursor={page.next_cursor} query={query} />
    </main>
  );
}

export type SegmentEditSlot = (segment: SegmentDTO, etag: string | undefined) => Promise<ReactNode>;

/**
 * Segment (`getSegment` + ETag): özet, panelin düzenleme formu (`editForm`), arşivleme. Arşivlenmiş segment değişmez
 * (Go 409 `outreach.invalid_state`) ve hedefli gönderide seçilemez.
 */
export async function renderSegment(
  ctx: OrgContext,
  segmentId: string,
  edit: { title: 'renameTitle' | 'editTitle'; render: SegmentEditSlot },
): Promise<ReactNode> {
  if (!isUuid(segmentId)) notFound();
  const [t, segment] = await Promise.all([
    getTranslations('segments'),
    fetchMineVersioned<getSegmentResponse>(getGetSegmentUrl(ctx.orgId, segmentId)),
  ]);
  const s = segment.data;
  const form = s.archived_at ? null : await edit.render(s, segment.etag);
  return (
    <main id="main">
      <h1>{s.name}</h1>
      <p>
        <Link href={ctx.paths.segments}>{t('backToList')}</Link>
      </p>
      <SegmentSummary orgId={ctx.orgId} segment={s} />
      {s.archived_at ? (
        <p>{t('archivedNote')}</p>
      ) : (
        <>
          <SectionCard aria-labelledby="segment-edit-title">
            <h2 id="segment-edit-title">{t(`form.${edit.title}`)}</h2>
            {form}
          </SectionCard>
          <SectionCard aria-labelledby="segment-archive-title">
            <h2 id="segment-archive-title">{t('form.archiveTitle')}</h2>
            <p>{t('form.archiveIntro')}</p>
            <ArchiveSegment
              orgId={ctx.orgId}
              segment={{ segment_id: s.segment_id, name: s.name }}
            />
          </SectionCard>
        </>
      )}
    </main>
  );
}

/**
 * Tanımdaki etkinliklerin gösterimi (başlık, düzenleyen, Go'nun `targetable` bayrağı): `getEvent` ile, tanım başına en
 * çok 100. Okunamayan (silinmiş, görünmeyen) etkinlik yalnız kimlikle ve hedeflenemez işaretiyle gelir; okur onu
 * çıkarır, aksi hâlde Go kaydı 422 `outreach.event_not_targetable` ile reddeder.
 */
export async function loadChosenEvents(eventIds: readonly string[] = []): Promise<ChosenEvent[]> {
  return Promise.all(
    eventIds.map(async (eventId): Promise<ChosenEvent> => {
      const event = isUuid(eventId)
        ? await fetchMine<getEventResponse>(getGetEventUrl(eventId), { missing: [403, 404] })
        : null;
      return event ? toChosenEvent(event) : { value: eventId, targetable: false };
    }),
  );
}
