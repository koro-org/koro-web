// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCancelMyDataRequestMockHandler,
  getCreateMyDataRequestMockHandler,
  getDownloadMyDataExportMockHandler,
} from '@/lib/api/generated/endpoints/kvkk/kvkk.msw';
import type { DsrSelfDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { DataRequestActions, DataRequestForm, dataRequestSchema } from './data-requests';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const dsr = (over: Partial<DsrSelfDTO> = {}): DsrSelfDTO => ({
  dsr_id: '0190a000-0000-7000-8000-0000000000d1',
  type: 'access',
  status: 'received',
  received_at: '2026-10-01T09:00:00Z',
  due_at: '2026-10-31T09:00:00Z',
  ...over,
});

const created = (type: DsrSelfDTO['type']) => dsr({ type });

beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  vi.mocked(hardNavigate).mockReset();
});

describe('dataRequestSchema', () => {
  const empty = { password: '', totp_code: '' };
  it('silme dışında kanıt istenmez ve gövdeye girmez', () => {
    expect(
      dataRequestSchema('password', false).parse({ type: 'access', details: '', reauth: empty }),
    ).toEqual({ type: 'access', details: undefined });
  });

  it('silme başvurusunda kanıt zorunlu (çeviri anahtarıyla)', () => {
    const r = dataRequestSchema('password', false).safeParse({
      type: 'erasure',
      details: '',
      reauth: empty,
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues).toEqual([
      expect.objectContaining({ path: ['reauth', 'password'], message: 'forms.errors.required' }),
    ]);
  });

  it('MFA’lı hesapta TOTP kanıtı gövdeye girer, parola girmez', () => {
    expect(
      dataRequestSchema('totp', false).parse({
        type: 'erasure',
        details: 'kapat',
        reauth: { password: 'x', totp_code: '123456' },
      }),
    ).toEqual({
      type: 'erasure',
      details: 'kapat',
      reauth: { password: undefined, totp_code: '123456' },
    });
  });
});

describe('DataRequestForm', () => {
  it('erişim başvurusu: kanıt alanı yok, gövdede reauth yok', async () => {
    const calls = recorder();
    server.use(
      getCreateMyDataRequestMockHandler(
        async (info) => (await calls.record(info), created('access')),
      ),
    );
    renderWithProviders(<DataRequestForm mfaEnabled={false} />);
    const user = userEvent.setup();
    expect(screen.queryByLabelText('Mevcut parolan')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));
    expect(await screen.findByText('Başvurunu aldık.')).toBeTruthy();
    expect(calls.bodies).toEqual([{ type: 'access' }]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('silme başvurusu kanıtı baştan ister ve gönderir', async () => {
    const calls = recorder();
    server.use(
      getCreateMyDataRequestMockHandler(
        async (info) => (await calls.record(info), created('erasure')),
      ),
    );
    renderWithProviders(<DataRequestForm mfaEnabled={false} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Silme (hesabımı kapat)' }));
    await user.type(screen.getByLabelText('Mevcut parolan'), 'parola-parola-parola');
    await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));
    await screen.findByText('Başvurunu aldık.');
    expect(calls.bodies).toEqual([
      { type: 'erasure', reauth: { password: 'parola-parola-parola' } },
    ]);
  });

  it('Go başka türde de kanıt isterse (reauth_required) kanıt alanı açılır', async () => {
    server.use(
      problem('post', '/api/v1/me/data-requests', {
        code: 'identity.reauth_required',
        status: 403,
      }),
    );
    renderWithProviders(<DataRequestForm mfaEnabled />);
    const user = userEvent.setup();
    expect(screen.queryByLabelText('Doğrulama kodu')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));
    expect(await screen.findByLabelText('Doğrulama kodu')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('yeniden doğrulaman');
  });

  it('aynı türden açık başvuru: Go’nun iletisi', async () => {
    server.use(
      problem('post', '/api/v1/me/data-requests', { code: 'kvkk.duplicate_request', status: 409 }),
    );
    renderWithProviders(<DataRequestForm mfaEnabled={false} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain('açık bir başvurun zaten var');
  });
});

describe('DataRequestActions', () => {
  it('yalnız alındı/kimlik denetimi aşamasında geri çekilebilir (onaylı)', async () => {
    let cancelled = 0;
    server.use(
      getCancelMyDataRequestMockHandler(() => (cancelled++, dsr({ status: 'cancelled' }))),
    );
    const { unmount } = renderWithProviders(<DataRequestActions dsr={dsr()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Başvuruyu geri çek' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Başvuruyu geri çek' }));
    await waitFor(() => expect(cancelled).toBe(1));
    expect(navigationMock.router.refresh).toHaveBeenCalled();
    unmount();

    renderWithProviders(<DataRequestActions dsr={dsr({ status: 'in_progress' })} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('yanıtlanmış dışa aktarma: imzalı adres istek anında alınır ve açılır', async () => {
    server.use(
      getDownloadMyDataExportMockHandler({
        url: 'https://s3.koro.example/export.zip?X-Amz-Signature=x',
        expires_at: '2026-10-25T10:05:00Z',
      }),
    );
    renderWithProviders(<DataRequestActions dsr={dsr({ type: 'export', status: 'completed' })} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Verilerimi indir' }));
    await waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith(
        'https://s3.koro.example/export.zip?X-Amz-Signature=x',
      ),
    );
  });

  it('dosyanın süresi geçtiyse Go’nun iletisi', async () => {
    server.use(
      problem('get', '/api/v1/me/data-requests/:id/export', {
        code: 'kvkk.export_expired',
        status: 410,
      }),
    );
    renderWithProviders(<DataRequestActions dsr={dsr({ type: 'export', status: 'completed' })} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Verilerimi indir' }));
    expect((await screen.findByRole('alert')).textContent).toContain('süresi doldu');
  });
});
