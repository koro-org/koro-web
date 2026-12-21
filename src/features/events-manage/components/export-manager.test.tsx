// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCreateEventExportMockHandler,
  getDownloadEventExportMockHandler,
} from '@/lib/api/generated/endpoints/events/events.msw';
import type { ExportDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { navigationMock } from '@/test/navigation-mock';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { ExportListView, ExportRequestForm } from './export-manager';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const EVENT = '0190a000-0000-7000-8000-00000000e001';
const ME = '0190a000-0000-7000-8000-0000000000b1';
const OTHER = '0190a000-0000-7000-8000-0000000000b2';

const exp = (over: Partial<ExportDTO>): ExportDTO => ({
  export_id: '0190a000-0000-7000-8000-0000000000x1',
  created_at: '2026-10-25T10:00:00Z',
  expires_at: '2026-11-01T10:00:00Z',
  download_count: 0,
  fields: ['first_name'],
  format: 'xlsx',
  reason: 'Yaka kartı basımı için',
  requested_by: ME,
  row_count: 12,
  status: 'ready',
  ...over,
});

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  vi.mocked(hardNavigate).mockReset();
});

describe('dışa aktarma', () => {
  it('talep: seçilen sütunlar, gerekçe ve aynı istekte parola; e-posta sütunu yok', async () => {
    const created = recorder();
    server.use(
      getCreateEventExportMockHandler(
        async (info) => (await created.record(info), exp({ status: 'queued' })),
      ),
    );
    renderWithProviders(
      <ExportRequestForm
        eventId={EVENT}
        form={{
          schema: {
            schema_version: 1,
            fields: [
              { key: 'tshirt', type: 'single_select', required: true, label: { tr: 'Beden' } },
              { key: 'sponsor', type: 'consent', required: false },
            ],
          },
        }}
        reauth="password"
      />,
    );
    const user = userEvent.setup();
    const columns = screen.getByRole('group', { name: 'Sütunlar' });
    expect(within(columns).queryByLabelText(/e-?posta/i)).toBeNull();
    expect(within(columns).queryByLabelText(/sponsor/i)).toBeNull();
    await user.click(within(columns).getByLabelText('Ad'));
    await user.click(within(columns).getByLabelText('Yanıt: Beden'));
    await user.type(screen.getByLabelText('Gerekçe'), 'Yaka kartı basımı için');
    await user.type(screen.getByLabelText('Mevcut parolan'), 'gizli-parola');
    await user.click(screen.getByRole('button', { name: 'Dışa aktarmayı başlat' }));
    await vi.waitFor(() => expect(created.bodies).toHaveLength(1));
    expect(created.bodies[0]).toEqual({
      fields: ['first_name', 'answers.tshirt'],
      format: 'xlsx',
      reason: 'Yaka kartı basımı için',
      reauth: { password: 'gizli-parola' },
    });
    expect(await screen.findByText(/Dosya hazırlanıyor/)).toBeTruthy();
  });

  it('sütun seçilmeden gönderilmez', async () => {
    const created = recorder();
    server.use(
      getCreateEventExportMockHandler(async (info) => (await created.record(info), exp({}))),
    );
    renderWithProviders(<ExportRequestForm eventId={EVENT} form={null} reauth="totp" />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Gerekçe'), 'Yaka kartı basımı için');
    await user.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await user.click(screen.getByRole('button', { name: 'Dışa aktarmayı başlat' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(created.bodies).toEqual([]);
  });

  it('indirme yalnız tıklanınca, önbelleksiz; yalnız kendi hazır talebinde düğme', async () => {
    server.use(
      getDownloadEventExportMockHandler({
        url: 'https://s3.koro.example/export.xlsx?X-Amz-Signature=x',
        expires_at: '2026-10-25T10:05:00Z',
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(
      <ExportListView
        eventId={EVENT}
        userId={ME}
        first={{
          items: [
            exp({}),
            exp({ export_id: '0190a000-0000-7000-8000-0000000000x2', requested_by: OTHER }),
            exp({
              export_id: '0190a000-0000-7000-8000-0000000000x3',
              status: 'queued',
              row_count: null,
            }),
          ],
        }}
      />,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    const buttons = screen.getAllByRole('button', { name: 'İndir' });
    expect(buttons).toHaveLength(1);
    expect(screen.getByText('Başka bir yönetici')).toBeTruthy();
    await userEvent.setup().click(buttons[0]!);
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith(
        'https://s3.koro.example/export.xlsx?X-Amz-Signature=x',
      ),
    );
    const call = fetchSpy.mock.calls.find(([url]) => String(url).endsWith('/download'));
    expect(call?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });
});
