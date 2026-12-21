import type { ClubInquiryDTO, ClubInquiryMessageDTO } from '@/lib/api/generated/model';

export const INQUIRY_ID = '0192f0a4-6666-7000-8000-000000000001';
export const INQUIRY_COMPANY = '0192f0a4-1111-7000-8000-000000000001';
export const INQUIRY_CLUB = '0192f0a4-2222-7000-8000-000000000001';

/** Kurumlar arası iş birliği talebi örneği (WEB-189 testleri). */
export function inquiry(over: Partial<ClubInquiryDTO> = {}): ClubInquiryDTO {
  return {
    club_inquiry_id: INQUIRY_ID,
    company: {
      org_id: INQUIRY_COMPANY,
      kind: 'company',
      name: 'Örnek Teknoloji',
      slug: 'ornek-teknoloji',
    },
    host: { org_id: INQUIRY_CLUB, kind: 'club', name: 'Robotik Kulübü', slug: 'robotik' },
    event: { event_id: '0192f0a4-3333-7000-8000-000000000001', title: 'Bahar Kariyer Günü' },
    topic: 'sponsorship',
    subject: 'Sponsorluk teklifi',
    status: 'sent',
    can_send: true,
    unread_count: 0,
    created_at: '2026-12-20T09:00:00Z',
    last_activity_at: '2026-12-20T09:00:00Z',
    expires_at: '2027-01-19T09:00:00Z',
    ...over,
  };
}

export function inquiryMessage(
  n: number,
  sender_side: ClubInquiryMessageDTO['sender_side'],
  text: string,
): ClubInquiryMessageDTO {
  return {
    message_id: `0192f0a4-7777-7000-8000-00000000000${n}`,
    sender_side,
    text,
    created_at: `2026-12-20T09:0${n}:00Z`,
  };
}
