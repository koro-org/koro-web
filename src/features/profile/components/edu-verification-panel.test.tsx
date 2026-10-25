// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getListUniversitiesMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import {
  getStartEduVerificationMockHandler,
  getSubmitEduDocumentMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { ensureWebCrypto, FILE_ID, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { EduVerificationPanel } from './edu-verification-panel';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeAll(ensureWebCrypto);
beforeEach(() => navigationMock.router.refresh.mockReset());

const UNI = '0190a000-0000-7000-8000-000000000201';

describe('EduVerificationPanel', () => {
  it('durum ve maskeli adres gösterilir; .edu.tr bağlantısı istenince tek sonuç metni', async () => {
    const calls = recorder();
    server.use(getStartEduVerificationMockHandler(async (info) => (await calls.record(info), {})));
    renderWithProviders(
      <EduVerificationPanel
        verification={{
          status: 'lapsed',
          method: 'edu_email',
          edu_email: 'd***@ogr.ornek.edu.tr',
          university: { id: UNI, name: 'Örnek Üniversitesi' },
        }}
      />,
    );
    expect(screen.getByText('Süresi doldu')).toBeTruthy();
    expect(screen.getByText('d***@ogr.ornek.edu.tr')).toBeTruthy();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Üniversite e-posta adresin'), 'deniz@ogr.ornek.edu.tr');
    await user.click(screen.getByRole('button', { name: 'Doğrulama bağlantısı gönder' }));
    expect(
      await screen.findByRole('heading', { name: 'Üniversite e-postanı kontrol et' }),
    ).toBeTruthy();
    expect(calls.bodies).toEqual([{ edu_email: 'deniz@ogr.ornek.edu.tr' }]);
  });

  it('tanınmayan alan adı: belgeyle doğrulama önerisi', async () => {
    server.use(
      problem('post', '/api/v1/me/edu-verifications', {
        code: 'identity.edu_domain_unknown',
        status: 422,
      }),
    );
    renderWithProviders(<EduVerificationPanel verification={{ status: 'none' }} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Üniversite e-posta adresin'), 'deniz@ornek.edu.tr');
    await user.click(screen.getByRole('button', { name: 'Doğrulama bağlantısı gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Öğrenci belgesiyle');
  });

  it('belge: üniversite aranır (Enter formu göndermez), dosya imzalı adrese yüklenir, belge gönderilir', async () => {
    const api = uploadHandlers();
    const submitted = recorder();
    const queries: (string | null)[] = [];
    server.use(
      ...api.handlers,
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      getListUniversitiesMockHandler(({ request }) => {
        queries.push(new URL(request.url).searchParams.get('q'));
        return {
          items: [
            {
              university_id: UNI,
              org_id: 'o1',
              name: 'Örnek Üniversitesi',
              city: 'Ankara',
              type: 'state',
            },
          ],
        };
      }),
      getSubmitEduDocumentMockHandler(async (info) => {
        await submitted.record(info);
        return {
          verification_id: '0190a000-0000-7000-8000-000000000801',
          method: 'document',
          status: 'pending',
          submitted_at: '2026-10-25T10:00:00Z',
        };
      }),
    );
    renderWithProviders(<EduVerificationPanel verification={{ status: 'none' }} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Üniversite ara'), 'Örnek{Enter}');
    await user.click(await screen.findByRole('radio', { name: 'Örnek Üniversitesi (Ankara)' }));
    expect(queries).toEqual(['Örnek']);
    await user.upload(
      screen.getByLabelText('Öğrenci belgesi'),
      new File(['%PDF-1.7'], 'belge.pdf', { type: 'application/pdf' }),
    );
    const form = screen.getByRole('button', { name: 'Belgeyi gönder' }).closest('form')!;
    await user.click(within(form).getByRole('button', { name: 'Belgeyi gönder' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(api.create.bodies).toEqual([expect.objectContaining({ purpose: 'edu_document' })]);
    expect(submitted.bodies).toEqual([{ university_id: UNI, document_file_id: FILE_ID }]);
  });

  it('incelemede belge varken yeni belge formu yok', () => {
    renderWithProviders(
      <EduVerificationPanel verification={{ status: 'pending', method: 'document' }} />,
    );
    expect(screen.queryByRole('button', { name: 'Belgeyi gönder' })).toBeNull();
    expect(screen.getByText(/İncelemede bekleyen bir belgen var/)).toBeTruthy();
  });
});
