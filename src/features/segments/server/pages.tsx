import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import {
  Ikincil,
  PanelBant,
  PanelBaslik,
  PanelSayfa,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/link-tabs';
import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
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
import {
  getGetClubUrl,
  getGetDepartmentUrl,
  getGetUniversityUrl,
  type getClubResponse,
  type getDepartmentResponse,
  type getUniversityResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import type { SegmentDefinitionDTO, SegmentDTO } from '@/lib/api/generated/model';
import { isUuid } from '@/lib/ids';

import { ArchiveSegment } from '../components/segment-forms';
import { SegmentSummary } from '../components/segment-summary';
import { SegmentTable } from '../components/segment-table';
import {
  type ChosenItem,
  type ChosenItems,
  toChosenClub,
  toChosenDepartment,
  toChosenEvent,
  toChosenUniversity,
} from '../definition';
import { SEGMENT_STATES, segmentState } from '../list';

/**
 * Segment sayfaları (WEB-011 kulüp, WEB-046 şirket; aynı liste ve ayrıntı iskeleti). Bileşen değil işlevdir: okumalar
 * sayfanın `guardOrgPage`'i içinde beklenir. Panele özgü olan yalnız oluşturma ve düzenleme formudur (kulüp: sabit
 * tanım "kulübün üyeleri" + ad değişikliği; şirket: tanım düzenleyicisi). Segment toplu tanımdır (kişisel veri yok):
 * imleç URL'de.
 */

/**
 * Kitleler (`listSegments`; WEB-113 P2): başlık + (şirkette) "Kitle oluştur" bağlantısı (`action`; düzenleyici ayrı
 * sayfa), etkin/arşivlenmiş sekmeleri, tablo (ad, Go'nun saklı tahmini "yaklaşık N", son sayım). Kulüpte yeni segment
 * formu (`createForm`) etkin listenin üstünde kalır. `intro`: başlığın (şirkette bölüm başlığı ve sekme şeridinin)
 * altındaki tek açıklama cümlesi (koro-design v1.2 `kitle.mjs`, WEB-166).
 */
export async function renderSegmentList(
  ctx: OrgContext,
  search: SearchParams,
  createForm: ReactNode,
  action?: ReactNode,
  intro?: ReactNode,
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
      <PanelSayfa genis>
        <PanelBaslik sag={action}>{t('list.title')}</PanelBaslik>
        {intro ? <Ikincil>{intro}</Ikincil> : null}
        {state === 'active' ? createForm : null}
        <LinkTabs
          label={t('list.stateFilter')}
          value={state}
          className="mb-0"
          items={SEGMENT_STATES.map((value) => ({
            value,
            href:
              value === 'active'
                ? ctx.paths.segments
                : `${ctx.paths.segments}?${STATUS_PARAM}=${value}`,
            label: t(`list.states.${value}`),
          }))}
        />
        {page.items.length === 0 ? (
          <YalinKart>
            <BosDurum kind="start" title={t('list.empty')} />
          </YalinKart>
        ) : (
          <SegmentTable items={page.items} href={ctx.paths.segment} />
        )}
        <Pager path={ctx.paths.segments} nextCursor={page.next_cursor} query={query} />
      </PanelSayfa>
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
      <PanelSayfa genis>
        <PanelBaslik
          sag={
            <Link href={ctx.paths.segments} className={buttonVariants({ variant: 'secondary' })}>
              {t('backToList')}
            </Link>
          }
        >
          {s.name}
        </PanelBaslik>
        {/* Şirket düzenleyicisinde kapsam ve tahmin yan karttadır (prototip `kitle.html`); özet yalnız kulüpte ve arşivde. */}
        {edit.title === 'renameTitle' || s.archived_at ? (
          <SegmentSummary orgId={ctx.orgId} segment={s} />
        ) : null}
        {s.archived_at ? (
          <PanelBant>{t('archivedNote')}</PanelBant>
        ) : (
          <>
            {edit.title === 'renameTitle' ? (
              <YalinKart aria-labelledby="segment-edit-title">
                <h2 id="segment-edit-title" className="m-0 panel-baslik-2">
                  {t('form.renameTitle')}
                </h2>
                {form}
              </YalinKart>
            ) : (
              form
            )}
            <YalinKart aria-labelledby="segment-archive-title">
              <h2 id="segment-archive-title" className="m-0 panel-baslik-2">
                {t('form.archiveTitle')}
              </h2>
              <p className="m-0 panel-govde text-muted-foreground">{t('form.archiveIntro')}</p>
              <ArchiveSegment
                orgId={ctx.orgId}
                segment={{ segment_id: s.segment_id, name: s.name }}
              />
            </YalinKart>
          </>
        )}
      </PanelSayfa>
    </main>
  );
}

/** Kimlik biçimindeyse okur (403/404 → `null`); biçim dışı kimlik okunmaz. */
async function readOptional<R extends { status: number; data: unknown }>(
  id: string,
  url: (id: string) => string,
) {
  return isUuid(id) ? fetchMine<R>(url(id), { missing: [403, 404] }) : null;
}

/**
 * Tanımdaki seçili öğelerin gösterimi (WEB-046 etkinlik, WEB-052 üniversite/bölüm/kulüp), boyut başına en çok 100:
 * etkinlik `getEvent` (Go'nun `targetable` bayrağı), üniversite `getUniversity`, bölüm `getDepartment` (WEB-053,
 * BE-166: ad + üniversitesi; kapanmış bölüm `is_active=false` ile adını korur, rozetle), kulüp `getClub` (hassas kulüp
 * `membership_private` → hedeflenemez). Okunamayan öğe yalnız kimlikle ve hedeflenemez işaretiyle gelir; okur onu
 * çıkarır, aksi hâlde Go kaydı 422 ile reddeder.
 */
export async function loadChosenItems(definition: SegmentDefinitionDTO): Promise<ChosenItems> {
  const unreadable = (value: string): ChosenItem => ({ value, targetable: false });
  const [uni, dept, club, event] = await Promise.all([
    Promise.all(
      (definition.uni ?? []).map(async (id) => {
        const u = await readOptional<getUniversityResponse>(id, getGetUniversityUrl);
        return u ? toChosenUniversity(u) : unreadable(id);
      }),
    ),
    Promise.all(
      (definition.dept ?? []).map(async (id) => {
        const d = await readOptional<getDepartmentResponse>(id, getGetDepartmentUrl);
        return d ? toChosenDepartment(d) : unreadable(id);
      }),
    ),
    Promise.all(
      (definition.club ?? []).map(async (id) => {
        const c = await readOptional<getClubResponse>(id, getGetClubUrl);
        return c
          ? toChosenClub({
              club_id: c.club_id,
              name: c.org.name,
              membership_private: c.membership_private,
            })
          : unreadable(id);
      }),
    ),
    Promise.all(
      (definition.event ?? []).map(async (id) => {
        const e = await readOptional<getEventResponse>(id, getGetEventUrl);
        return e ? toChosenEvent(e) : unreadable(id);
      }),
    ),
  ]);
  return { uni, dept, club, event };
}
