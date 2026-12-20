import type { MemberDTO } from '@/lib/api/generated/model';

/** Sorumlu seçeneği: şirketin aktif panel üyesi (şirket çalışanı; öğrenci verisi değil). */
export type Assignee = { userId: string; name: string };

const COMPANY_PANEL_ROLES: readonly string[] = ['company_owner', 'company_admin', 'recruiter'];

/** Üye listesinden sorumlu seçenekleri: aktif şirket rolleri, ada göre (Türkçe harf sırası). */
export function toAssignees(members: readonly MemberDTO[]): Assignee[] {
  return members
    .filter((m) => m.status === 'active' && COMPANY_PANEL_ROLES.includes(m.role))
    .map((m) => ({
      userId: m.user.user_id,
      name: [m.user.first_name, m.user.last_name].filter(Boolean).join(' '),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}
