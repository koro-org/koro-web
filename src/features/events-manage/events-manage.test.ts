import { describe, expect, it } from 'vitest';

import type { EventDTO, RegistrationOrgDTO } from '@/lib/api/generated/model';

import { fromZonedInput, toZonedInput } from './datetime';
import { descriptionToText, textToDescription } from './description';
import {
  createEventBody,
  eventDefaults,
  eventFormSchema,
  eventPatchBody,
  newEventDefaults,
} from './event-form-model';
import { exportAnswerFields } from './exports';
import { toRegistrationRow } from './registrations';

const TZ = 'Europe/Istanbul';

describe('etkinlik saati (gösterim saat dilimi)', () => {
  it('İstanbul yerel saati ↔ UTC', () => {
    expect(fromZonedInput('2026-11-05T19:00', TZ)).toBe('2026-11-05T16:00:00.000Z');
    expect(toZonedInput('2026-11-05T16:00:00Z', TZ)).toBe('2026-11-05T19:00');
  });

  it('yaz saati olan bölgede de doğru (Berlin, ekim geçişi sonrası)', () => {
    expect(fromZonedInput('2026-07-01T12:00', 'Europe/Berlin')).toBe('2026-07-01T10:00:00.000Z');
    expect(fromZonedInput('2026-12-01T12:00', 'Europe/Berlin')).toBe('2026-12-01T11:00:00.000Z');
  });

  it('biçim dışı girdi', () => {
    expect(fromZonedInput('05.11.2026 19:00', TZ)).toBeUndefined();
    expect(toZonedInput(undefined, TZ)).toBe('');
    expect(toZonedInput('saçma', TZ)).toBe('');
  });
});

describe('açıklama: Tiptap ↔ düz metin', () => {
  it('paragraflar ve satır sonları gidip gelir', () => {
    const doc = textToDescription('Merhaba\ndünya\n\nİkinci paragraf');
    expect(doc).toEqual({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Merhaba' },
            { type: 'hardBreak' },
            { type: 'text', text: 'dünya' },
          ],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'İkinci paragraf' }] },
      ],
    });
    expect(descriptionToText(doc)).toEqual({
      text: 'Merhaba\ndünya\n\nİkinci paragraf',
      plain: true,
    });
    expect(textToDescription('  \n\n ')).toBeUndefined();
  });

  it('zengin belge düz değildir (değiştirilmedikçe gönderilmez)', () => {
    const rich = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Başlık' }] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'kalın', marks: [{ type: 'bold' }] }],
        },
      ],
    };
    expect(descriptionToText(rich)).toEqual({ text: 'Başlık\n\nkalın', plain: false });
  });
});

const event = (over: Partial<EventDTO> = {}): EventDTO =>
  ({
    event_id: 'e1',
    title: 'Robotik atölyesi',
    slug: 'robotik-atolyesi',
    summary: 'Özet',
    category: 'workshop',
    format: 'in_person',
    starts_at: '2026-11-05T16:00:00Z',
    ends_at: '2026-11-05T18:00:00Z',
    display_timezone: TZ,
    location_name: 'Amfi',
    capacity: 40,
    waitlist_enabled: false,
    requires_registration: true,
    registration_mode: 'auto',
    visibility: 'public',
    checkin_enabled: true,
    status: 'published',
    created_at: '2026-10-01T09:00:00Z',
    updated_at: '2026-10-01T09:00:00Z',
    confirmed_count: 3,
    org: { kind: 'club', name: 'Robotik', org_id: 'o1', slug: 'robotik' },
    ...over,
  }) as EventDTO;

describe('etkinlik formu → gövde', () => {
  const schema = eventFormSchema(TZ);

  it('oluşturma: boş isteğe bağlı alan gitmez; saat UTC; üniversite görünürlüğü kulübün üniversitesi', () => {
    const values = schema.parse({
      ...newEventDefaults(),
      title: 'Tanışma',
      starts_at: '2026-11-05T19:00',
      ends_at: '2026-11-05T21:00',
      visibility: 'university',
      description: 'Herkes davetli',
    });
    expect(createEventBody(values, 'u1')).toEqual({
      title: 'Tanışma',
      category: 'other',
      format: 'in_person',
      starts_at: '2026-11-05T16:00:00.000Z',
      ends_at: '2026-11-05T18:00:00.000Z',
      waitlist_enabled: false,
      requires_registration: true,
      registration_mode: 'auto',
      visibility: 'university',
      checkin_enabled: false,
      is_sensitive_category: false,
      visibility_university_id: 'u1',
      description_json: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Herkes davetli' }] }],
      },
    });
  });

  it('düzenleme: yalnız değişen alan; boşaltılan isteğe bağlı alan clear’a; zengin açıklama dokunulmazsa gitmez', () => {
    const { values: initial, plainDescription } = eventDefaults(event());
    expect(plainDescription).toBe(true);
    expect(initial.starts_at).toBe('2026-11-05T19:00');
    const values = schema.parse({
      ...initial,
      title: 'Robotik atölyesi 2',
      capacity: '',
      location_name: '',
      remove_cover: true,
    });
    expect(
      eventPatchBody(
        values,
        { title: true, capacity: true, location_name: true, remove_cover: true },
        undefined,
      ),
    ).toEqual({
      title: 'Robotik atölyesi 2',
      clear: ['location_name', 'capacity', 'cover_file_id'],
    });
    expect(eventPatchBody(values, {}, undefined)).toEqual({});
  });

  it('saat değişikliği ISO olarak; açıklama silinirse clear', () => {
    const values = schema.parse({
      ...eventDefaults(event()).values,
      starts_at: '2026-11-05T20:00',
      description: '',
    });
    expect(eventPatchBody(values, { starts_at: true, description: true }, undefined)).toEqual({
      starts_at: '2026-11-05T17:00:00.000Z',
      clear: ['description_json'],
    });
  });

  it('kapalı kayıt ve yüz yüze etkinlikte görünmeyen ayarlar doğrulanmaz ve gönderilmez', () => {
    const input = {
      ...eventDefaults(event()).values,
      requires_registration: false,
      capacity: '-1',
      registration_opens_at: 'x',
      online_url: 'x',
      waitlist_enabled: true,
    };
    const values = schema.parse(input);
    const body = createEventBody(values, undefined);
    expect(body.requires_registration).toBe(false);
    for (const key of [
      'capacity',
      'registration_mode',
      'registration_opens_at',
      'waitlist_enabled',
      'checkin_enabled',
      'online_url',
    ])
      expect(body).not.toHaveProperty(key);
    expect(input.capacity).toBe('-1');
    expect(
      eventPatchBody(values, { title: true, capacity: true, online_url: true }, undefined),
    ).toEqual({ title: 'Robotik atölyesi' });
  });

  it('kayıtlı ayarları ve bağlantıyı kaldırmak için ayrı onay gerekir', () => {
    const current = event({
      format: 'hybrid',
      online_url: 'https://example.test/live',
      waitlist_enabled: true,
    });
    const edit = eventFormSchema(TZ, current);
    const next = {
      ...eventDefaults(current).values,
      requires_registration: false,
      format: 'in_person',
    };
    expect(edit.safeParse(next).success).toBe(false);
    expect(edit.safeParse({ ...next, confirm_link_reset: true }).success).toBe(false);
    const values = edit.parse({
      ...next,
      confirm_link_reset: true,
      confirm_registration_reset: true,
    });
    expect(
      eventPatchBody(values, { requires_registration: true, format: true }, undefined),
    ).toEqual({
      requires_registration: false,
      format: 'in_person',
      checkin_enabled: false,
      waitlist_enabled: false,
      clear: [
        'online_url',
        'capacity',
        'registration_opens_at',
        'registration_closes_at',
        'cancel_deadline_at',
      ],
    });
  });

  it('zorunlu saat boş ya da biçim dışıysa form durur', () => {
    const r = schema.safeParse({ ...newEventDefaults(), title: 'Tanışma', starts_at: 'x' });
    expect(r.success).toBe(false);
  });
});

describe('kişisel verinin azaltılması', () => {
  it('kayıt satırına yanıtlar ve rıza girmez', () => {
    const row = toRegistrationRow({
      registration_id: 'r1',
      status: 'confirmed',
      created_at: '2026-10-20T10:00:00Z',
      source: 'web',
      answers: { tshirt: 'm' },
      answers_sensitive: { health: 'x' },
      consent_snapshot: { event_sponsor_share: true },
      user: {
        user_id: 'u1',
        first_name: 'Deniz',
        last_name: 'Yılmaz',
        university: { name: 'ODTÜ' },
      },
    } as unknown as RegistrationOrgDTO);
    expect(row).toEqual({
      registrationId: 'r1',
      name: 'Deniz Yılmaz',
      university: 'ODTÜ',
      status: 'confirmed',
      createdAt: '2026-10-20T10:00:00Z',
    });
  });

  it('dışa aktarma yanıt sütunları rıza alanını içermez', () => {
    const form = {
      schema: {
        schema_version: 1 as const,
        fields: [
          { key: 'tshirt', type: 'single_select' as const, required: true, label: { tr: 'Beden' } },
          { key: 'sponsor', type: 'consent' as const, required: false },
        ],
      },
    };
    expect(exportAnswerFields(form, 'tr')).toEqual([{ value: 'answers.tshirt', label: 'Beden' }]);
    expect(exportAnswerFields(null, 'tr')).toEqual([]);
  });
});
