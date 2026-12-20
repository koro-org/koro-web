// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getCreateEventResponseMock } from '@/lib/api/generated/endpoints/events/events.msw';
import type { EventDTO } from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CreateEventForm, EditEventForm } from './event-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const EVENT = '0190a000-0000-7000-8000-00000000e001';

const event = (over: Partial<EventDTO> = {}): EventDTO =>
  ({
    ...getCreateEventResponseMock(),
    event_id: EVENT,
    title: 'Robotik atölyesi',
    slug: 'robotik-atolyesi',
    summary: undefined,
    description_json: undefined,
    category: 'workshop',
    format: 'in_person',
    starts_at: '2026-11-05T16:00:00Z',
    ends_at: '2026-11-05T18:00:00Z',
    display_timezone: 'Europe/Istanbul',
    location_name: 'Amfi',
    address: undefined,
    city: undefined,
    online_url: undefined,
    capacity: 40,
    waitlist_enabled: false,
    requires_registration: true,
    registration_mode: 'auto',
    registration_opens_at: undefined,
    registration_closes_at: undefined,
    cancel_deadline_at: undefined,
    visibility: 'public',
    checkin_enabled: true,
    is_sensitive_category: false,
    cover_file_id: undefined,
    status: 'draft',
    ...over,
  }) as EventDTO;

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.refresh.mockClear();
});

describe('etkinlik formu', () => {
  it('oluşturma: saat etkinlik saat diliminde girilir, taslak açılır, yönetim sayfasına geçilir', async () => {
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.post('*/api/v1/orgs/:orgId/events', async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json(event(), { status: 201, headers: { ETag: '"e1"' } });
      }),
    );
    renderWithProviders(<CreateEventForm orgId={ORG} kind="club" universityId="u1" />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Başlık'), 'Tanışma');
    fireEvent.change(screen.getByLabelText('Başlangıç'), { target: { value: '2026-11-05T19:00' } });
    fireEvent.change(screen.getByLabelText('Bitiş'), { target: { value: '2026-11-05T21:00' } });
    await user.click(screen.getByRole('radio', { name: 'Üniversitemin öğrencileri' }));
    await user.click(screen.getByRole('button', { name: 'Taslağı oluştur' }));
    await vi.waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(`/kulup/${ORG}/etkinlikler/${EVENT}`),
    );
    expect(bodies[0]).toMatchObject({
      title: 'Tanışma',
      starts_at: '2026-11-05T16:00:00.000Z',
      ends_at: '2026-11-05T18:00:00.000Z',
      visibility: 'university',
      visibility_university_id: 'u1',
    });
    expect(bodies[0]).not.toHaveProperty('summary');
  });

  it('düzenleme: If-Match, yalnız değişen alanlar, boşaltılan isteğe bağlı alan clear’da', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(
      http.patch('*/api/v1/events/:eventId', async ({ request }) => {
        seen.push({ ifMatch: request.headers.get('if-match'), body: await request.json() });
        return HttpResponse.json(event(), { headers: { ETag: '"e2"' } });
      }),
    );
    renderWithProviders(<EditEventForm orgId={ORG} event={event()} etag={'"e1"'} />);
    const user = userEvent.setup();
    expect((screen.getByLabelText('Başlangıç') as HTMLInputElement).value).toBe('2026-11-05T19:00');
    await user.type(screen.getByLabelText('Başlık'), ' 2');
    await user.clear(screen.getByLabelText('Kontenjan'));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toEqual({
      ifMatch: '"e1"',
      body: { title: 'Robotik atölyesi 2', clear: ['capacity'] },
    });
    expect(await screen.findByText('Kaydedildi.')).toBeTruthy();
  });

  it('biçim ve kayıt geçişlerinde gizli alanlar tekrar açıldığında girdiler korunur', async () => {
    renderWithProviders(<CreateEventForm orgId={ORG} kind="club" />);
    const user = userEvent.setup();
    expect(screen.queryByLabelText('Çevrim içi bağlantı')).toBeNull();
    await user.click(screen.getByLabelText('Hibrit'));
    await user.type(screen.getByLabelText('Çevrim içi bağlantı'), 'https://example.test/canli');
    await user.click(screen.getByLabelText('Yüz yüze'));
    await user.type(screen.getByLabelText('Kontenjan'), '42');
    await user.click(screen.getByLabelText('Yönetici onayıyla'));
    await user.click(screen.getByLabelText('Kayıt gerekli'));
    for (const name of [
      'Kontenjan',
      'Otomatik',
      'Kapıda giriş kontrolü',
      'Kayıt kapanışı',
      'Çevrim içi bağlantı',
    ])
      expect(screen.queryByLabelText(name)).toBeNull();
    await user.click(screen.getByLabelText('Kayıt gerekli'));
    await user.click(screen.getByLabelText('Çevrim içi'));
    expect((screen.getByLabelText('Çevrim içi bağlantı') as HTMLInputElement).value).toBe(
      'https://example.test/canli',
    );
    expect((screen.getByLabelText('Kontenjan') as HTMLInputElement).value).toBe('42');
    expect((screen.getByLabelText('Yönetici onayıyla') as HTMLInputElement).checked).toBe(true);
  });

  it('iptal edilmiş etkinlik düzenlenemez', () => {
    renderWithProviders(<EditEventForm orgId={ORG} event={event({ status: 'cancelled' })} />);
    expect(screen.getByText(/değiştirilemez/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull();
  });
});
