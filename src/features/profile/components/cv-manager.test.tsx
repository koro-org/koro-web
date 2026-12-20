// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCreateMyCvMockHandler,
  getDeleteMyCvMockHandler,
  getDownloadMyCvMockHandler,
} from '@/lib/api/generated/endpoints/students/students.msw';
import type { StudentCVDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { CvManager } from './cv-manager';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

beforeAll(ensureWebCrypto);
beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  vi.mocked(hardNavigate).mockReset();
});

const cv = (over: Partial<StudentCVDTO> = {}): StudentCVDTO => ({
  cv_id: '0190a000-0000-7000-8000-0000000000b1',
  file_name: 'Deniz-CV.pdf',
  created_at: '2026-10-01T09:00:00Z',
  is_current: true,
  ...over,
});

describe('CvManager', () => {
  it('yükleme: imzalı adrese PUT → tamamla → createMyCv; sonra sayfa verisi yenilenir', async () => {
    const api = uploadHandlers();
    const created = recorder();
    const puts: { url: string; type: string | null; cookie: string | null }[] = [];
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, ({ request }) => {
        puts.push({
          url: request.url,
          type: request.headers.get('content-type'),
          cookie: request.headers.get('cookie'),
        });
        return new HttpResponse(null, { status: 200 });
      }),
      ...api.handlers,
      getCreateMyCvMockHandler(async (info) => (await created.record(info), cv())),
    );
    renderWithProviders(<CvManager cvs={[]} />);
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('CV dosyası'), pdf());
    expect(screen.getByText(/İlk CV’n otomatik olarak güncel olur/).textContent).toContain(
      'Profiline erişim verdiğin şirketler bu dosyayı indirebilir',
    );
    expect(screen.queryByRole('checkbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Yükle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(puts).toEqual([{ url: UPLOAD_URL, type: 'application/pdf', cookie: null }]);
    expect(api.create.bodies).toEqual([
      expect.objectContaining({ purpose: 'cv', content_type: 'application/pdf' }),
    ]);
    expect(created.bodies).toEqual([{ file_id: FILE_ID, make_current: false }]);
  });

  it.each([false, true])(
    'sonraki CV yüklenirken güncel dosyayı değiştirmeyi öğrenci seçer (seçili: %s)',
    async (makeCurrent) => {
      const created = recorder();
      const uploads = uploadHandlers();
      const storage = vi.fn();
      server.use(
        http.put(UPLOAD_URL.split('?')[0]!, ({ request }) => {
          storage(request.url, request.headers.get('content-type'), request.headers.get('cookie'));
          return new HttpResponse(null, { status: 200 });
        }),
        ...uploads.handlers,
        getCreateMyCvMockHandler(async (info) => (await created.record(info), cv())),
      );
      renderWithProviders(<CvManager cvs={[cv()]} />);
      const user = userEvent.setup();
      const choice = screen.getByRole('checkbox', { name: "Bunu güncel CV'm yap" });
      expect((choice as HTMLInputElement).checked).toBe(false);
      await user.upload(screen.getByLabelText('CV dosyası'), pdf());
      if (makeCurrent) await user.click(choice);
      expect((choice as HTMLInputElement).checked).toBe(makeCurrent);
      await user.click(screen.getByRole('button', { name: 'Yükle' }));
      await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1));
      expect(storage).toHaveBeenCalledExactlyOnceWith(UPLOAD_URL, 'application/pdf', null);
      expect(uploads.complete.bodies).toHaveLength(1);
      expect(created.bodies).toEqual([{ file_id: FILE_ID, make_current: makeCurrent }]);
    },
  );

  it('PDF dışı dosya istemcide durur, istek gitmez', async () => {
    const api = uploadHandlers();
    server.use(...api.handlers);
    renderWithProviders(<CvManager cvs={[]} />);
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(
      screen.getByLabelText('CV dosyası'),
      new File(['x'], 'foto.png', { type: 'image/png' }),
    );
    await user.click(screen.getByRole('button', { name: 'Yükle' }));
    expect((await screen.findByRole('alert')).textContent).toContain('dosya türü kabul edilmiyor');
    expect(api.create.bodies).toEqual([]);
  });

  it('indirme: imzalı adres istek anında alınır, önbelleğe alınmaz ve açılır', async () => {
    server.use(
      getDownloadMyCvMockHandler({
        url: 'https://s3.koro.example/cv.pdf?X-Amz-Signature=x',
        expires_at: '2026-10-25T10:05:00Z',
      }),
    );
    // MSW'nin Request'i `cache` kipini taşımaz: istemcinin fetch'e verdiği seçenek doğrudan denetlenir.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<CvManager cvs={[cv()]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'İndir' }));
    await waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith('https://s3.koro.example/cv.pdf?X-Amz-Signature=x'),
    );
    const call = fetchSpy.mock.calls.find(([url]) => String(url).endsWith('/download'));
    expect(call?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });

  it('tarama bitmeden indirme: Go’nun iletisi', async () => {
    server.use(
      problem('get', '/api/v1/me/cvs/:cvId/download', { code: 'files.not_clean', status: 409 }),
    );
    renderWithProviders(<CvManager cvs={[cv()]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'İndir' }));
    expect((await screen.findByRole('alert')).textContent).toContain('virüs taramasından');
    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it('silme onay ister; güncel olmayan CV güncel yapılabilir', async () => {
    const deleted: string[] = [];
    server.use(getDeleteMyCvMockHandler(({ params }) => void deleted.push(String(params.cvId))));
    renderWithProviders(
      <CvManager
        cvs={[
          cv(),
          cv({ cv_id: '0190a000-0000-7000-8000-0000000000b2', is_current: false, file_name: '' }),
        ]}
      />,
    );
    const user = userEvent.setup();
    const second = screen.getByRole('heading', { name: 'Adsız dosya' }).closest('article')!;
    expect(within(second).getByRole('button', { name: 'Güncel yap' })).toBeTruthy();
    const first = screen.getByRole('heading', { name: 'Deniz-CV.pdf' }).closest('article')!;
    expect(within(first).queryByRole('button', { name: 'Güncel yap' })).toBeNull();
    await user.click(within(first).getByRole('button', { name: 'Sil' }));
    await user.click(within(first).getByRole('button', { name: 'Evet: Sil' }));
    await waitFor(() => expect(deleted).toEqual(['0190a000-0000-7000-8000-0000000000b1']));
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });
});
