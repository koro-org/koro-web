import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import type { OrgContext } from '@/features/org/server/context';
import {
  getListServicesUrl,
  type listServicesResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import {
  getListOrgEventsUrl,
  type listOrgEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import {
  getListOrgPayeesUrl,
  type listOrgPayeesResponse,
} from '@/lib/api/generated/endpoints/parties/parties';

import type { OfferingChoices } from '../components/offering-form';

/** Etkinlik seçeneği için okunacak en çok etkinlik (sözleşmenin sayfa üst sınırı). */
const EVENT_CHOICES = 100;

/**
 * Teklif formunun seçenekleri (WEB-012): org'un satabileceği hizmetler (`listServices`: etkin + mali müşavir onaylı),
 * org'un alacaklıları (`listOrgPayees`; IBAN istemciye gitmez, yalnız unvan) ve taslak/yayımlanmış etkinlikleri
 * (`listOrgEvents`, en yakın önce). Yalnız formun gösterdiği alanlar istemci bileşenine verilir.
 */
export async function loadOfferingChoices(ctx: OrgContext): Promise<OfferingChoices> {
  const [services, payees, events] = await Promise.all([
    fetchMine<listServicesResponse>(getListServicesUrl()),
    fetchMine<listOrgPayeesResponse>(getListOrgPayeesUrl(ctx.orgId)),
    fetchMine<listOrgEventsResponse>(
      getListOrgEventsUrl(ctx.orgId, {
        limit: EVENT_CHOICES,
        status: ['draft', 'published'],
        sort: 'starts_at',
      }),
    ),
  ]);
  return {
    services: services.items.map((s) => ({
      service_id: s.service_id,
      name: s.name,
      default_vat_rate_bp: s.default_vat_rate_bp,
    })),
    payees: payees.items.map((p) => ({
      payee_id: p.payee_id,
      title: p.legal_party.title,
      is_default: p.is_default,
    })),
    events: events.items.map((e) => ({
      event_id: e.event_id,
      title: e.title,
      starts_at: e.starts_at,
    })),
    universityApproval: ctx.kind === 'club',
  };
}
