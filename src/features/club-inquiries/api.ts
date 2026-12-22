import { type ReportFormValues, reportOutcome, reportReasonBody } from '@/features/feed/report';
import {
  endClubInquiry,
  endReceivedClubInquiry,
  getReceivedClubInquiry,
  getSentClubInquiry,
  listReceivedClubInquiries,
  listSentClubInquiries,
  reportClubInquiry,
  reportReceivedClubInquiry,
  sendClubInquiryMessage,
  sendReceivedClubInquiryMessage,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ClubInquiryMessageBody } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import type { InquiryGroup, InquirySide } from './model';

/**
 * Talebin iki yüzeyi (BE-289): şirket `/orgs/{org_id}/club-inquiries…`, kulüp ve üniversite
 * `/orgs/{org_id}/received-inquiries…`. DTO'lar ortak. İstekler tarayıcıda Orval'ın ham fonksiyonlarıyla (sorgu
 * önbelleği yok, okumalar `no-store`); 2xx dışı `ApiError`.
 */
export type InquirySurface = { orgId: string; kind: PanelKind };

export const sideOf = ({ kind }: Pick<InquirySurface, 'kind'>): InquirySide =>
  kind === 'company' ? 'company' : 'host';

type Page = { limit: number; cursor?: string };
type Options = { headers?: Record<string, string> };

export function inquiryApi(surface: InquirySurface) {
  const { orgId } = surface;
  const company = sideOf(surface) === 'company';
  return {
    list: (page: Page & { status_group?: InquiryGroup }) =>
      company
        ? listSentClubInquiries(orgId, page, NO_STORE)
        : listReceivedClubInquiries(orgId, page, NO_STORE),
    /** Okumak kurumun okunmamış sayısını sıfırlar; kulübün ilk okuması talebi "görüldü" yapar (Go). */
    get: async (id: string, page: Page) =>
      okData(
        await (company
          ? getSentClubInquiry(orgId, id, page, NO_STORE)
          : getReceivedClubInquiry(orgId, id, page, NO_STORE)),
      ),
    send: async (id: string, body: ClubInquiryMessageBody, options: Options) =>
      okData(
        await (company
          ? sendClubInquiryMessage(orgId, id, body, options)
          : sendReceivedClubInquiryMessage(orgId, id, body, options)),
      ),
    /** Süren yazışmayı bitirir; geri alınamaz, karşı tarafa bildirim gitmez. */
    end: async (id: string) =>
      okData(await (company ? endClubInquiry(orgId, id) : endReceivedClubInquiry(orgId, id))),
    /** Karşı tarafın mesajını şikâyet eder; `messageId` yoksa talebin kendisini (Go: karşı tarafın son mesajı). */
    report: async (
      id: string,
      messageId: string | undefined,
      values: ReportFormValues,
      options: (body: unknown) => Options,
    ) => {
      const body = { ...reportReasonBody(values), ...(messageId ? { message_id: messageId } : {}) };
      return reportOutcome(
        await (company
          ? reportClubInquiry(orgId, id, body, options({ id, ...body }))
          : reportReceivedClubInquiry(orgId, id, body, options({ id, ...body }))),
      );
    },
  };
}

export type InquiryApi = ReturnType<typeof inquiryApi>;

/** Yüzeyin yolları: şirkette Mesajlar › Kulüpler, kulüp ve üniversitede Talepler. */
export function inquiryPaths(surface: InquirySurface) {
  const paths = orgPanelPaths(surface.kind, surface.orgId);
  return sideOf(surface) === 'company'
    ? { list: paths.company.clubInquiries, inquiry: paths.company.clubInquiry }
    : { list: paths.receivedInquiries, inquiry: paths.receivedInquiry };
}
