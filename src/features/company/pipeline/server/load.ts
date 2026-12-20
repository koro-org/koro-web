import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListOrgMembersUrl,
  type listOrgMembersResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import {
  getListPipelineItemsUrl,
  type listPipelineItemsResponse,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';
import type { PipelineItemDTO, PipelineStageCountsDTO } from '@/lib/api/generated/model';

import { toAssignees, type Assignee } from '../assignees';
import {
  BOARD_LIMIT,
  CLOSED_STAGES,
  OPEN_STAGES,
  type PipelineFilters,
  pipelineListParams,
} from '../model';
import type { TrackingSummary } from '../tracking';

/**
 * Pano verisi (WEB-187): açık aşamalar sonraki adım sırasıyla (`counts=true`: sütun sayaçları, aşama süzgeci hariç
 * aynı süzgeçle), kapalı aşamalar son harekete göre; her biri en çok `BOARD_LIMIT`. Devam imleci kalırsa `truncated`
 * (panoda "listede gör" bandı). Oturumlu, önbelleksiz okuma (`fetchMine`).
 */
export async function loadBoard(
  orgId: string,
  filters: PipelineFilters,
): Promise<{ items: PipelineItemDTO[]; counts?: PipelineStageCountsDTO; truncated: boolean }> {
  const base = pipelineListParams({ ...filters, stage: undefined, sort: undefined });
  const [open, closed] = await Promise.all([
    fetchMine<listPipelineItemsResponse>(
      getListPipelineItemsUrl(orgId, {
        ...base,
        stage: [...OPEN_STAGES],
        sort: 'next_step_on',
        counts: true,
        limit: BOARD_LIMIT,
      }),
    ),
    fetchMine<listPipelineItemsResponse>(
      getListPipelineItemsUrl(orgId, {
        ...base,
        stage: [...CLOSED_STAGES],
        sort: 'last_activity',
        limit: BOARD_LIMIT,
      }),
    ),
  ]);
  return {
    items: [...open.items, ...closed.items],
    ...(open.counts_by_stage ? { counts: open.counts_by_stage } : {}),
    truncated: Boolean(open.next_cursor),
  };
}

/** Şirketin aktif panel üyeleri (sorumlu seçimi; Go yine denetler: `pipeline.assignee_not_member`). */
export async function loadAssignees(orgId: string): Promise<Assignee[]> {
  const page = await fetchMine<listOrgMembersResponse>(
    getListOrgMembersUrl(orgId, { status: 'active', limit: 100 }),
  );
  return toAssignees(page.items);
}

/** Takvim için en çok okunan sayfa (× 100 kayıt). */
const TRACKED_MAX_PAGES = 5;

/**
 * Takvimdeki etkinliklerin takip özeti (etkinlik kimliği → kayıt): yan paneldeki Takip bloğu, "Yalnız takiptekiler"
 * süzgeci ve çipteki aşama işareti. BE-287'nin `listCompanyCalendar`'ı gelince (WEB-188) bu okuma kalkar, özet takvim
 * yanıtında gelir. Sayfa sınırı aşılırsa eksik özet zararsızdır: panel kaydı yine bulur (409 → `event_id` okuması).
 */
export async function loadTrackedEvents(orgId: string): Promise<Record<string, TrackingSummary>> {
  const out: Record<string, TrackingSummary> = {};
  let cursor: string | undefined;
  for (let n = 0; n < TRACKED_MAX_PAGES; n++) {
    const page = await fetchMine<listPipelineItemsResponse>(
      getListPipelineItemsUrl(orgId, { limit: 100, ...(cursor ? { cursor } : {}) }),
    );
    for (const item of page.items) {
      const eventId = item.event?.event_id;
      if (eventId) out[eventId] = { itemId: item.item_id, stage: item.stage };
    }
    const next = page.next_cursor || undefined;
    if (!next || next === cursor) break;
    cursor = next;
  }
  return out;
}
