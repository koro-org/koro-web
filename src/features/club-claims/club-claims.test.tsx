// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getCreateClubClaimMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import type { ClubClaimDTO } from '@/lib/api/generated/model';
import { CLUB_CLAIMS_PATH, newClubClaimPath } from '@/lib/routes';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { ClubClaimForm } from './components/club-claim-form';
import { latestClaimFor } from './model';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const CLUB = '0190a000-0000-7000-8000-0000000000c2';
const CLAIMS = `/api/v1/clubs/${CLUB}/claims`;

const claim = (over: Partial<ClubClaimDTO> = {}): ClubClaimDTO => ({
  claim_id: '0190a000-0000-7000-8000-0000000000e1',
  club_id: CLUB,
  club_name: 'Robotik Kulübü',
  status: 'pending',
  role_in_club: 'Başkan',
  has_evidence_file: false,
  created_at: '2026-10-27T10:00:00Z',
  ...over,
});

/** Başvuruları (gövde + Idempotency-Key) kaydeden işleyici. */
function claimBackend() {
  const calls: { body: unknown; key: string | null }[] = [];
  server.use(
    getCreateClubClaimMockHandler(async ({ request }) => {
      calls.push({
        body: await request.clone().json(),
        key: request.headers.get('idempotency-key'),
      });
      return claim();
    }),
  );
  return calls;
}

beforeAll(ensureWebCrypto);
beforeEach(() => navigationMock.router.push.mockReset());

describe('ClubClaimForm', () => {
  it('kanıt metni de dosyası da yoksa istek atmaz; alan hatası', async () => {
    const calls = claimBackend();
    renderWithProviders(<ClubClaimForm clubId={CLUB} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kulüpteki görevin'), 'Başkan');
    await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Kanıt açıklaması yaz ya da kanıt dosyası ekle.',
    );
    expect(calls).toEqual([]);
  });

  it('metin kanıtıyla: gövde sözleşme alanları, Idempotency-Key, başarıda taleplerim', async () => {
    const calls = claimBackend();
    renderWithProviders(<ClubClaimForm clubId={CLUB} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kulüpteki görevin'), 'Başkan');
    await user.type(
      screen.getByLabelText('Kanıt açıklaması'),
      'Genel kurul tutanağında başkan seçildim.',
    );
    await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));

    await waitFor(() => expect(navigationMock.router.push).toHaveBeenCalledWith(CLUB_CLAIMS_PATH));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({
      role_in_club: 'Başkan',
      evidence_text: 'Genel kurul tutanağında başkan seçildim.',
    });
    expect(calls[0]!.key).toMatch(/^[A-Za-z0-9_-]{8,}$/);
  });

  it('dosya kanıtı çağıranın dosyası olarak yüklenir (org kimliği yok), kimliği gövdeye girer', async () => {
    const calls = claimBackend();
    const api = uploadHandlers();
    server.use(
      ...api.handlers,
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
    );
    renderWithProviders(<ClubClaimForm clubId={CLUB} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kulüpteki görevin'), 'Sayman');
    await user.upload(screen.getByLabelText('Kanıt dosyası'), pdf('tutanak.pdf'));
    await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));

    await waitFor(() => expect(navigationMock.router.push).toHaveBeenCalledWith(CLUB_CLAIMS_PATH));
    expect(api.create.bodies).toEqual([
      expect.objectContaining({ purpose: 'club_claim_evidence', filename: 'tutanak.pdf' }),
    ]);
    expect(api.create.bodies[0]).not.toHaveProperty('org_id');
    expect(calls[0]!.body).toEqual({ role_in_club: 'Sayman', evidence_file_id: FILE_ID });
  });

  it.each([
    ['directory.claim_pending', 409, 'incelenen bir talebin zaten var'],
    ['directory.minor_restricted', 403, 'yalnız reşit öğrencilere'],
    ['directory.university_mismatch', 422, 'kendi üniversitenin kulüplerini'],
    ['students.verification_required', 403, 'öğrenci doğrulaması gerekiyor'],
  ])('Go %s → formun hata iletisi, yönlenmez', async (code, status, text) => {
    server.use(problem('post', CLAIMS, { code, status }));
    renderWithProviders(<ClubClaimForm clubId={CLUB} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kulüpteki görevin'), 'Başkan');
    await user.type(screen.getByLabelText('Kanıt açıklaması'), 'Yönetim kurulu kararı.');
    await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain(text);
    expect(navigationMock.router.push).not.toHaveBeenCalled();
  });
});

describe('latestClaimFor', () => {
  it('Go yeni → eski sıralar: kulübün ilk talebi en yenisidir', () => {
    const other = claim({ club_id: '0190a000-0000-7000-8000-0000000000c9' });
    const newest = claim({ status: 'rejected', claim_id: 'a' });
    const older = claim({ status: 'withdrawn', claim_id: 'b' });
    expect(latestClaimFor([other, newest, older], CLUB)).toBe(newest);
    expect(latestClaimFor([other], CLUB)).toBeUndefined();
  });
});

describe('başvuru yolu', () => {
  it('kulüp değişmez kimliğiyle, taleplerim altında (korumalı önek)', () => {
    expect(newClubClaimPath(CLUB)).toBe(`/uyeliklerim/kulup-talepleri/yeni/${CLUB}`);
  });
});
