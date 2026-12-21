import { inquiryPaths } from '@/features/club-inquiries/api';
import { pipelineDueHref } from '@/features/company/home/pending';
import { clubPath } from '@/features/public/paths';
import { LEGACY_CLUB_PATTERN, matchAppLink, type RouteContext, webRouteOf } from '@/lib/app-links';
import { isUuid } from '@/lib/ids';
import { isPanelKind, orgPanelPaths, type PanelKind } from '@/lib/routes';

import {
  CLUB_INQUIRY_KIND_PREFIX,
  INGEST_SUGGESTIONS_KIND,
  PIPELINE_DUE_KIND,
  PIPELINE_KIND_PREFIX,
} from './kind';

/**
 * Bildirimin `link_path`'i → web bağlantısı. Eşleme tek tablodadır (`@/lib/app-links`, sözleşmenin
 * `x-koro-link-paths` kataloğundan); web karşılığı olmayan ya da biçim dışı yol bağlantı olmaz (bildirim metni yine
 * görünür). Eski biçim `/clubs/{club_org_id}` (BE-122 öncesi) kulüp kimliğiyle gelir: slug `clubSlug` ile (public,
 * önbellekli `getClub`) bulunur; bulunamazsa bağlantı yok. Org biçimleri (`/orgs/{org_id}[/…]`, BE-127, BE-144) okurun o
 * org'daki üyeliğinin türüyle doğru panele gider (`orgKindLookup`); üye olmadığı org'un bağlantısı yok.
 */
export type ClubSlugLookup = (clubId: string) => Promise<string | undefined>;

export type NotificationLinkContext = RouteContext & {
  clubSlug: ClubSlugLookup;
  /** Kurumlar arası yazışma o kurumda açık mı (WEB-189); yalnız talep bildirimi varsa sorulur. */
  inquiriesOpen?: (orgId: string) => Promise<boolean>;
};

/** Üyelik listesinden org türü (panel kökü; `getMe.memberships`). Paneli olmayan tür (platform, STK) yok sayılır. */
export function orgKindLookup(
  memberships: readonly { org_id: string; org_kind: string }[],
): (orgId: string) => PanelKind | undefined {
  return (orgId) => {
    const kind = memberships.find((m) => m.org_id === orgId)?.org_kind;
    return kind && isPanelKind(kind) ? kind : undefined;
  };
}

/**
 * Bildirim türü (`kind`) verilirse genel org bağlantısı türün kendi ekranına daralır: `ingest.suggestions_ready`
 * (BE-210) → kulüp panelinin "Etkinlik önerileri" sayfası (WEB-092); takip bildirimleri (BE-288 `pipeline.*`; Go'nun
 * bağlantısı `/orgs/{org_id}`, takip rotası notify kataloğunda yok) → `data.item_id` varsa şirket panelinin takip kartı,
 * `pipeline.due_steps` → bugünün takip adımları listesi (WEB-188); iş birliği talebi bildirimleri (BE-289) →
 * `data.club_inquiry_id`'nin yazışması, okurun tarafında (WEB-189; yazışma kapalıysa panelin ana sayfası). Okur o org'da o türün üyesi değilse olağan eşleme.
 */
export async function notificationHref(
  linkPath: string | undefined,
  { clubSlug, inquiriesOpen, ...ctx }: NotificationLinkContext,
  kind?: string,
  data?: Readonly<Record<string, string>>,
): Promise<string | undefined> {
  const match = matchAppLink(linkPath);
  if (!match) return undefined;
  if (kind === INGEST_SUGGESTIONS_KIND && match.pattern === '/orgs/{org_id}') {
    const orgId = match.params.org_id!;
    if (ctx.orgKind?.(orgId) === 'club') return orgPanelPaths('club', orgId).importedEvents;
  }
  if (kind?.startsWith(PIPELINE_KIND_PREFIX) && match.pattern === '/orgs/{org_id}') {
    const orgId = match.params.org_id!;
    if (ctx.orgKind?.(orgId) === 'company') {
      const paths = orgPanelPaths('company', orgId);
      const itemId = data?.item_id;
      if (itemId && isUuid(itemId)) return paths.company.pipelineItem(itemId);
      if (kind === PIPELINE_DUE_KIND) return pipelineDueHref(paths);
    }
  }
  if (kind?.startsWith(CLUB_INQUIRY_KIND_PREFIX) && match.pattern === '/orgs/{org_id}') {
    const orgId = match.params.org_id!;
    const orgKind = ctx.orgKind?.(orgId);
    const inquiryId = data?.club_inquiry_id;
    if (orgKind && inquiryId && isUuid(inquiryId) && (await inquiriesOpen?.(orgId))) {
      return inquiryPaths({ kind: orgKind, orgId }).inquiry(inquiryId);
    }
  }
  if (match.pattern === LEGACY_CLUB_PATTERN) {
    const id = match.params.club_org_id;
    const slug = id && isUuid(id) ? await clubSlug(id).catch(() => undefined) : undefined;
    return slug ? clubPath(slug) : undefined;
  }
  return webRouteOf(match, ctx);
}
