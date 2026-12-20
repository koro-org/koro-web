// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CheckinItemDTO, CheckinResultDTO } from '@/lib/api/generated/model';
import { ensureWebCrypto } from '@/test/files';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CheckinDesk } from './checkin-desk';
import { CheckinListView } from './checkin-list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const EVENT = '0190a000-0000-7000-8000-00000000e001';
type Seen = { key: string | null; body: Record<string, unknown> };

beforeAll(ensureWebCrypto);
beforeEach(() => navigationMock.router.refresh.mockClear());

function handler(seen: Seen[], answers: (CheckinResultDTO | 'network')[]) {
  return http.post('*/api/v1/events/:eventId/check-ins', async ({ request }) => {
    seen.push({
      key: request.headers.get('idempotency-key'),
      body: (await request.json()) as Record<string, unknown>,
    });
    const answer = answers.shift()!;
    return answer === 'network' ? HttpResponse.error() : HttpResponse.json(answer);
  });
}

describe('CheckinDesk (elle kod)', () => {
  it('ağ hatasında aynı kod aynı taramadır (aynı anahtar + client_scan_id); cevap gelince sonraki kod yeni tarama', async () => {
    const seen: Seen[] = [];
    server.use(
      handler(seen, [
        'network',
        { result: 'ok', attendee: { attendee_display: 'Deniz Y.' }, previous: null },
        { result: 'not_found', previous: null },
      ]),
    );
    renderWithProviders(<CheckinDesk eventId={EVENT} />);
    const user = userEvent.setup();
    const input = screen.getByLabelText('Bilet kodu');
    await user.type(input, '7KQ2-M9TX');
    await user.click(screen.getByRole('button', { name: 'Girişi kaydet' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Girişi kaydet' }));
    expect(await screen.findByText('Giriş kaydedildi')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Deniz Y.');
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);

    expect(seen).toHaveLength(2);
    expect(seen[0]!.key).toBeTruthy();
    expect(seen[1]!.key).toBe(seen[0]!.key);
    expect(seen[1]!.body).toEqual(seen[0]!.body);
    expect(seen[0]!.body).toMatchObject({ method: 'manual_code', manual_code: '7KQ2-M9TX' });
    expect(seen[0]!.body.client_scan_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(typeof seen[0]!.body.scanned_at).toBe('string');
    expect((input as HTMLInputElement).value).toBe('');

    await user.type(input, '7KQ2-M9TX');
    await user.click(screen.getByRole('button', { name: 'Girişi kaydet' }));
    expect(await screen.findByText('Kod bulunamadı')).toBeTruthy();
    expect(seen[2]!.key).not.toBe(seen[0]!.key);
    expect(seen[2]!.body.client_scan_id).not.toBe(seen[0]!.body.client_scan_id);
  });

  it('daha önce okutulmuş bilet: ilk okutma zamanı ve okutan', async () => {
    const seen: Seen[] = [];
    server.use(
      handler(seen, [
        {
          result: 'already_checked_in',
          attendee: { attendee_display: 'Ece K.' },
          previous: { checked_in_at: '2026-11-05T16:05:00Z', staff_display: 'Ali V.' },
        },
      ]),
    );
    renderWithProviders(<CheckinDesk eventId={EVENT} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Bilet kodu'), 'AAAA-BBBB');
    await user.click(screen.getByRole('button', { name: 'Girişi kaydet' }));
    expect(await screen.findByText('Bu bilet daha önce okutuldu')).toBeTruthy();
    expect(screen.getByText(/İlk okutma: 19:05 · Ali V\./)).toBeTruthy();
  });

  it('K09: yeni kod yazılınca, yanıt beklenirken ve bağlantı koptuğunda önceki kişinin sonucu görünmez', async () => {
    const seen: Seen[] = [];
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const answers: (CheckinResultDTO | 'network' | 'held')[] = [
      { result: 'ok', attendee: { attendee_display: 'Örnek A.' }, previous: null },
      'held',
      { result: 'not_found', previous: null },
    ];
    server.use(
      http.post('*/api/v1/events/:eventId/check-ins', async ({ request }) => {
        seen.push({
          key: request.headers.get('idempotency-key'),
          body: (await request.json()) as Record<string, unknown>,
        });
        const answer = answers.shift()!;
        if (answer === 'held') {
          await held;
          return HttpResponse.error();
        }
        return answer === 'network' ? HttpResponse.error() : HttpResponse.json(answer);
      }),
    );
    renderWithProviders(<CheckinDesk eventId={EVENT} />);
    const user = userEvent.setup();
    const input = screen.getByLabelText('Bilet kodu');
    const status = () => screen.getByRole('status').textContent ?? '';
    const submit = () => user.click(screen.getByRole('button', { name: 'Girişi kaydet' }));

    await user.type(input, 'AAAA-BBBB');
    await submit();
    expect(await screen.findByText('Giriş kaydedildi')).toBeTruthy();
    expect(status()).toContain('Örnek A.');

    // İkinci kodun ilk karakteri: önceki sonuç ve ad kalkar.
    await user.type(input, 'C');
    expect(status()).toBe('');
    await user.type(input, 'CCC-DDDD');

    // Yanıt beklenirken: yalnız "kontrol ediliyor".
    await submit();
    await waitFor(() => expect(seen).toHaveLength(2));
    expect(status()).toBe('Kod kontrol ediliyor…');
    expect(status()).not.toContain('Örnek A.');

    // Bağlantı koptu: sonuç alınamadı, önceki başarı geri gelmez.
    release();
    expect(await screen.findByRole('alert')).toBeTruthy();
    await waitFor(() => expect(status()).toContain('Bu kod için sonuç alınamadı.'));
    expect(status()).not.toContain('Giriş kaydedildi');
    expect(status()).not.toContain('Örnek A.');

    // Aynı kod yeniden: aynı tarama, gerçek sonuç.
    await submit();
    expect(await screen.findByText('Kod bulunamadı')).toBeTruthy();
    expect(status()).not.toContain('sonuç alınamadı');
    expect(seen[2]!.key).toBe(seen[1]!.key);
    expect(seen[2]!.body).toEqual(seen[1]!.body);
  });

  it('K09: başarısız kod değiştirilince uyarı kalkar; boş gönderimde önceki sonuç kalkar', async () => {
    server.use(
      handler(
        [],
        ['network', { result: 'ok', attendee: { attendee_display: 'Ece K.' }, previous: null }],
      ),
    );
    renderWithProviders(<CheckinDesk eventId={EVENT} />);
    const user = userEvent.setup();
    const input = screen.getByLabelText('Bilet kodu');
    const status = () => screen.getByRole('status').textContent ?? '';
    const submit = () => user.click(screen.getByRole('button', { name: 'Girişi kaydet' }));

    await user.type(input, 'AAAA-BBBB');
    await submit();
    await waitFor(() => expect(status()).toContain('sonuç alınamadı'));
    await user.type(input, 'X');
    expect(status()).toBe('');

    await user.clear(input);
    await user.type(input, 'EEEE-FFFF');
    await submit();
    expect(await screen.findByText('Giriş kaydedildi')).toBeTruthy();
    // Form boşaldı; boş gönderim yerel hata verir, önceki kişinin sonucu kalmaz.
    await submit();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(status()).toBe('');
  });

  it('düzenleyen askıda (BE-251): sonuç adsız, ayraç sarkmaz', async () => {
    server.use(
      handler(
        [],
        [
          {
            result: 'already_checked_in',
            previous: { checked_in_at: '2026-11-05T16:05:00Z', staff_display: '' },
          },
        ],
      ),
    );
    renderWithProviders(<CheckinDesk eventId={EVENT} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Bilet kodu'), 'AAAA-BBBB');
    await user.click(screen.getByRole('button', { name: 'Girişi kaydet' }));
    expect(await screen.findByText('İlk okutma: 19:05')).toBeTruthy();
  });
});

describe('CheckinListView', () => {
  const scan = (over: Partial<CheckinItemDTO>): CheckinItemDTO => ({
    checkin_id: '0190a000-0000-7000-8000-00000000e0c1',
    attendee_display: 'Deniz Y.',
    method: 'qr',
    scanned_at: '2026-11-05T16:05:00Z',
    voided: false,
    ...over,
  });
  it('ad varsa geçersiz kılma adla; askıda "Ad gizli", geçersiz kılma yok', () => {
    const { unmount } = renderWithProviders(
      <CheckinListView eventId={EVENT} first={{ items: [scan({})] }} canVoid />,
    );
    expect(screen.getByRole('button', { name: 'Deniz Y.: girişi geçersiz kıl' })).toBeTruthy();
    unmount();
    renderWithProviders(
      <CheckinListView
        eventId={EVENT}
        first={{ items: [scan({ attendee_display: '' })] }}
        canVoid
      />,
    );
    expect(screen.getByText('Ad gizli')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('K10: yalnız okutma yetkisinde geçersiz kılma düğmesi yok, ad görünür', () => {
    renderWithProviders(
      <CheckinListView eventId={EVENT} first={{ items: [scan({})] }} canVoid={false} />,
    );
    expect(screen.getByText('Deniz Y.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
