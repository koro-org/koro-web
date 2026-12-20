// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCancelEventResponseMock,
  getDecideEventRegistrationResponseMock,
  getDeleteEventDraftMockHandler,
  getReissueRegistrationTicketMockHandler,
} from '@/lib/api/generated/endpoints/events/events.msw';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { EventStatusActions } from './event-status-actions';
import { RegistrationActions } from './registration-actions';
import { StaffManager } from './staff-manager';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const EVENT = '0190a000-0000-7000-8000-00000000e001';
const REG = '0190a000-0000-7000-8000-00000000a001';

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  navigationMock.router.replace.mockClear();
});

describe('etkinlik durum eylemleri', () => {
  it('yayımlanmış etkinlik gerekçeyle iptal edilir (gerekçe formu, onay, gövde)', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post('*/api/v1/events/:eventId/cancel', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(getCancelEventResponseMock());
      }),
    );
    renderWithProviders(
      <EventStatusActions
        orgId={ORG}
        kind="club"
        event={{
          event_id: EVENT,
          status: 'published',
          title: 'Tanışma',
          requires_registration: true,
        }}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByText('Diğer işlemler'));
    await user.click(screen.getByRole('button', { name: 'Etkinliği iptal et' }));
    await user.type(screen.getByLabelText('İptal gerekçesi'), 'Salon kullanılamıyor');
    await user.click(screen.getByRole('button', { name: 'Evet: Etkinliği iptal et' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(bodies).toEqual([{ cancel_reason: 'Salon kullanılamıyor' }]);
  });

  it('taslak silinince listeye dönülür; form durumu okunamadıysa yayın kalır, Go hatası çevrilir (E8)', async () => {
    server.use(
      getDeleteEventDraftMockHandler(),
      problem('post', '/api/v1/events/:eventId/publish', {
        status: 422,
        code: 'events.form_required',
      }),
    );
    renderWithProviders(
      <EventStatusActions
        orgId={ORG}
        kind="club"
        event={{ event_id: EVENT, status: 'draft', title: 'Tanışma', requires_registration: true }}
        form={{ kind: 'unknown' }}
      />,
    );
    // Okunamayan form "sürüm yok" sayılmaz: hazırla düğmesi değil, açıklama + yayımlama.
    expect(screen.getByText(/Kayıt formunun durumu okunamadı/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Kayıt formunu hazırla' })).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Etkinliği yayımla' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Etkinliği yayımla' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/kayıt formunun bir sürümünü/);
    await user.click(screen.getByText('Diğer işlemler'));
    await user.click(screen.getByRole('button', { name: 'Taslağı sil' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Taslağı sil' }));
    await vi.waitFor(() =>
      expect(navigationMock.router.replace).toHaveBeenCalledWith(`/kulup/${ORG}/etkinlikler`),
    );
  });
});

describe('taslağa dönen yöneticinin sıradaki adımı (WEB-177, E8)', () => {
  const draft = (requiresRegistration: boolean) => ({
    event_id: EVENT,
    status: 'draft' as const,
    title: 'Tanışma',
    requires_registration: requiresRegistration,
  });
  const formPath = `/kulup/${ORG}/etkinlikler/${EVENT}/form`;

  it('kayıt isteyen taslakta yayımlanmış form yoksa önce "Kayıt formunu hazırla"; yayımla düğmesi yok', () => {
    renderWithProviders(
      <EventStatusActions orgId={ORG} kind="club" event={draft(true)} form={{ kind: 'none' }} />,
    );
    expect(screen.getByRole('link', { name: 'Kayıt formunu hazırla' }).getAttribute('href')).toBe(
      formPath,
    );
    expect(screen.getByText(/kayıt formunun bir sürümünü yayımla/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Etkinliği yayımla' })).toBeNull();
    // Taslağı silme yine "Diğer işlemler"de.
    expect(screen.getByRole('button', { name: 'Taslağı sil' })).toBeTruthy();
  });

  it('yayımlanmış sürüm varsa "Etkinliği yayımla" öne çıkar ve hangi sürümün kullanılacağı yazar', () => {
    renderWithProviders(
      <EventStatusActions
        orgId={ORG}
        kind="club"
        event={draft(true)}
        form={{ kind: 'published', version: 2 }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Etkinliği yayımla' })).toBeTruthy();
    expect(screen.getByText(/2\. sürümüyle alınır/).textContent).toMatch(
      /yayımlamadığın değişiklikler kullanılmaz/,
    );
    expect(screen.getByRole('link', { name: 'Kayıt formunu gör' }).getAttribute('href')).toBe(
      formPath,
    );
    expect(screen.queryByRole('link', { name: 'Kayıt formunu hazırla' })).toBeNull();
  });

  it('kayıt istemeyen taslakta form adımı hiç anılmaz', () => {
    const { container } = renderWithProviders(
      <EventStatusActions orgId={ORG} kind="club" event={draft(false)} form={{ kind: 'none' }} />,
    );
    expect(screen.getByRole('button', { name: 'Etkinliği yayımla' })).toBeTruthy();
    expect(container.textContent).not.toMatch(/[Kk]ayıt formu/);
  });

  it('hiçbir şey kendiliğinden yayımlanmaz: onaysız istek yok', async () => {
    const calls: string[] = [];
    server.use(
      http.post('*/api/v1/events/:eventId/publish', ({ request }) => {
        calls.push(request.url);
        return HttpResponse.json({});
      }),
    );
    renderWithProviders(
      <EventStatusActions
        orgId={ORG}
        kind="club"
        event={draft(true)}
        form={{ kind: 'published', version: 1 }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Etkinliği yayımla' }));
    expect(calls).toEqual([]);
  });
});

describe('kayda org eylemleri', () => {
  it('onay modunda bekleyen kayda karar + not; bilet yenileme yalnız onaylıda', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(
        '*/api/v1/events/:eventId/registrations/:registrationId/decision',
        async ({ request }) => {
          bodies.push(await request.json());
          return HttpResponse.json(getDecideEventRegistrationResponseMock());
        },
      ),
    );
    renderWithProviders(
      <RegistrationActions
        eventId={EVENT}
        registration={{ registration_id: REG, status: 'pending' }}
        manual
      />,
    );
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: 'Bileti yenile' })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Bekleme listesine al' }));
    await user.type(screen.getByLabelText('Karar notu (öğrenciye gösterilmez)'), 'Sonraki dönem');
    await user.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    await vi.waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ decision: 'waitlisted', decision_note: 'Sonraki dönem' });
  });

  it('onaylı kaydın biletini yeniler; belirteç dönmez, sürüm bildirilir', async () => {
    const keys: (string | null)[] = [];
    server.use(
      getReissueRegistrationTicketMockHandler(({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        return { version: 3 };
      }),
    );
    renderWithProviders(
      <RegistrationActions
        eventId={EVENT}
        registration={{ registration_id: REG, status: 'confirmed' }}
        manual={false}
      />,
    );
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: 'Kararı kaydet' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Bileti yenile' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Bileti yenile' }));
    expect(await screen.findByText(/sürüm 3/)).toBeTruthy();
    expect(keys[0]).toBeTruthy();
  });
});

describe('görevliler', () => {
  it('e-postayla ekler; rol değiştirir', async () => {
    const added: unknown[] = [];
    const updated: unknown[] = [];
    server.use(
      http.post('*/api/v1/events/:eventId/staff', async ({ request }) => {
        added.push(await request.json());
        return HttpResponse.json(
          { user_id: 'u9', first_name: 'Ali', last_name: 'V.', role: 'scanner' },
          { status: 201 },
        );
      }),
      http.patch('*/api/v1/events/:eventId/staff/:userId', async ({ request }) => {
        updated.push(await request.json());
        return HttpResponse.json({
          user_id: 'u1',
          first_name: 'Ece',
          last_name: 'K.',
          role: 'manager',
        });
      }),
    );
    renderWithProviders(
      <StaffManager
        eventId={EVENT}
        staff={[{ user_id: 'u1', first_name: 'Ece', last_name: 'K.', role: 'scanner' }]}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByRole('radio', { name: 'Giriş kaydı' })).toBeTruthy();
    expect(screen.getByText(/Web’de bilet kodunu elle girer/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Kapı yönetimi yetkisi ver' }));
    await vi.waitFor(() => expect(updated).toEqual([{ role: 'manager' }]));
    await user.type(screen.getByLabelText('E-posta adresi'), 'ali@ogr.edu.tr');
    await user.click(screen.getByRole('button', { name: 'Ekle' }));
    await vi.waitFor(() => expect(added).toEqual([{ email: 'ali@ogr.edu.tr', role: 'scanner' }]));
    expect(await screen.findByText('Görevli eklendi.')).toBeTruthy();
  });
});
