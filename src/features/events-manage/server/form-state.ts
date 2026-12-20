import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  type getEventFormDraftResponse,
  getGetEventFormDraftUrl,
} from '@/lib/api/generated/endpoints/events/events';
import { ApiError } from '@/lib/api/server';

import { type FormState, formStateOf } from '../form-state';

/**
 * Taslak etkinliğin kayıt formu durumu (WEB-177, E8): `getEventFormDraft.current_version_no` (yayımlanmış güncel
 * sürüm; ilk yayından önce yok). Go hatası `unknown` olur, sayfa düşmez ve "sürüm yok" denmez.
 */
export async function loadFormState(eventId: string): Promise<FormState> {
  try {
    return formStateOf(
      await fetchMine<getEventFormDraftResponse>(getGetEventFormDraftUrl(eventId)),
    );
  } catch (error) {
    if (error instanceof ApiError) return { kind: 'unknown' };
    throw error;
  }
}
