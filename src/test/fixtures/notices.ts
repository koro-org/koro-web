import type { NoticeDTO } from '@/lib/api/generated/model';

/** Kayıt sayfası testleri için metin örnekleri (gerçek kişi verisi yok). */
const base = {
  audience: 'student',
  locale: 'tr-TR',
  version: '2026.10.01',
  status: 'published',
} as const;

export const privacyNotice: NoticeDTO = {
  ...base,
  notice_version_id: '0190a000-0000-7000-8000-000000000001',
  kind: 'privacy_notice',
  title: 'Aydınlatma Metni',
  body_md: 'Birinci paragraf.\n\nİkinci paragraf.',
  body_sha256: 'a'.repeat(64),
};

export const termsNotice: NoticeDTO = {
  ...base,
  notice_version_id: '0190a000-0000-7000-8000-000000000002',
  kind: 'terms_of_use',
  title: 'Kullanım Koşulları',
  body_md: 'Koşullar.',
  body_sha256: 'b'.repeat(64),
};

export const marketingConsent: NoticeDTO = {
  ...base,
  notice_version_id: '0190a000-0000-7000-8000-000000000003',
  kind: 'consent_text',
  purpose_code: 'marketing_email',
  collectable: true,
  scope_type: 'none',
  title: 'Kampanya e-postaları',
  body_md: 'Kampanya izni metni.',
  body_sha256: 'c'.repeat(64),
};

export const smsConsentUncollectable: NoticeDTO = {
  ...base,
  notice_version_id: '0190a000-0000-7000-8000-000000000004',
  kind: 'consent_text',
  purpose_code: 'marketing_sms',
  collectable: false,
  title: 'Kampanya SMS',
  body_md: 'SMS izni metni.',
  body_sha256: 'd'.repeat(64),
};

/** Etkinlik kaydı başına verilen amaç (BE-123): hesap düzeyinde kutu/düğme almaz. */
export const registrationScopedConsent: NoticeDTO = {
  ...base,
  notice_version_id: '0190a000-0000-7000-8000-000000000005',
  kind: 'consent_text',
  purpose_code: 'event_photo',
  collectable: true,
  scope_type: 'registration',
  title: 'Etkinlik fotoğrafları',
  body_md: 'Fotoğraf izni metni.',
  body_sha256: 'e'.repeat(64),
};

export const allNotices = [
  privacyNotice,
  termsNotice,
  marketingConsent,
  smsConsentUncollectable,
  registrationScopedConsent,
];
