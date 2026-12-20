import 'server-only';

import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListMyStaffEventsUrl,
  type listMyStaffEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import type { StaffEventDTO } from '@/lib/api/generated/model';

import { doorRole, type DoorRole, isClubManager } from '../door';

/** Görevli listesinde aranacak en çok sayfa (100'erli). Bulunamazsa yetki `unknown` kalır. */
const MAX_PAGES = 3;
const LIMIT = 100;

async function findStaffRow(eventId: string): Promise<StaffEventDTO | undefined> {
  let cursor: string | undefined;
  for (let i = 0; i < MAX_PAGES; i++) {
    const page = await fetchMine<listMyStaffEventsResponse>(
      getListMyStaffEventsUrl({ limit: LIMIT, ...(cursor ? { cursor } : {}) }),
    );
    const row = page.items.find((e) => e.event_id === eventId);
    if (row || !page.next_cursor) return row;
    cursor = page.next_cursor;
  }
  return undefined;
}

/**
 * Oturumdaki kişinin bu etkinliğin kapısındaki yetkisi (ipucu; WEB-176). Kulüp yöneticisi için istek atılmaz. Öteki
 * kişilerde `listMyStaffEvents` okunur (Go `door_access`): satır yoksa ya da okuma başarısızsa `unknown`, sayfa yine
 * açılır. İstek başına bir kez (layout ve sayfa paylaşır).
 */
export const loadDoorRole = cache(
  async (eventId: string, role: string | undefined): Promise<DoorRole> => {
    if (isClubManager(role)) return doorRole(role, undefined);
    try {
      return doorRole(role, await findStaffRow(eventId));
    } catch (error) {
      unstable_rethrow(error);
      return doorRole(role, undefined);
    }
  },
);
