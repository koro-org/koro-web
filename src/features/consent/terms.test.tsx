// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getGetNoticeVersionMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import { getAcceptTermsMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { ApiError } from '@/lib/api/http';
import { termsNotice } from '@/test/fixtures/notices';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { isTermsNotCurrent } from './terms';
import { TermsAcceptance } from './terms-acceptance';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser: vi.fn() }));

const { termsToAccept } = await import('./terms-gate');

const ID = termsNotice.notice_version_id;
const BOX = 'Kullanım koşullarını okudum, kabul ediyorum';
const accepted = { acceptance_required: false, current_notice_version_id: ID };

beforeEach(() => navigationMock.router.refresh.mockReset());

describe('termsToAccept (getMe.terms → kapı)', () => {
  it('yalnız Go kabul isterse ve güncel sürüm varsa kapı açılır', () => {
    expect(termsToAccept({ acceptance_required: true, current_notice_version_id: ID })).toBe(ID);
    expect(termsToAccept({ acceptance_required: false, current_notice_version_id: ID })).toBeNull();
    expect(termsToAccept({ acceptance_required: true })).toBeNull();
    expect(termsToAccept(undefined)).toBeNull();
  });
});

describe('isTermsNotCurrent', () => {
  it('yalnız consent.terms_not_current', () => {
    expect(isTermsNotCurrent(new ApiError(422, { code: 'consent.terms_not_current' }))).toBe(true);
    expect(isTermsNotCurrent(new ApiError(422, { code: 'validation_failed' }))).toBe(false);
    expect(isTermsNotCurrent(new Error('x'))).toBe(false);
  });
});

describe('TermsAcceptance (yeniden kabul ekranı)', () => {
  it('güncel metni gösterir; kutu işaretlenmeden gönderilmez; kabul → X-Koro-Client: web + sayfa yenilenir', async () => {
    const calls = recorder();
    const clients: (string | null)[] = [];
    server.use(
      getGetNoticeVersionMockHandler(termsNotice),
      getAcceptTermsMockHandler(async (info) => {
        clients.push(info.request.headers.get('X-Koro-Client'));
        await calls.record(info);
        return accepted;
      }),
    );
    renderWithProviders(<TermsAcceptance noticeVersionId={ID} />);
    const title = screen.getByRole('heading', { level: 1, name: 'Kullanım koşulları güncellendi' });
    expect(document.activeElement).toBe(title);
    expect(await screen.findByText('Kullanım Koşulları')).toBeTruthy();
    expect(screen.getByText('Sürüm: 2026.10.01')).toBeTruthy();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kabul et ve devam et' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Devam etmek için kullanım koşullarını kabul etmelisin.',
    );
    expect(calls.bodies).toEqual([]);

    await user.click(screen.getByRole('checkbox', { name: BOX }));
    await user.click(screen.getByRole('button', { name: 'Kabul et ve devam et' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1));
    expect(calls.bodies).toEqual([{ notice_version_id: ID }]);
    expect(clients).toEqual(['web']);
  });

  it('consent.terms_not_current → kutu boşalır, sayfa yenilenir (yeni sürüm), ileti gösterilir', async () => {
    server.use(
      getGetNoticeVersionMockHandler(termsNotice),
      problem('post', '/api/v1/me/terms-acceptances', {
        code: 'consent.terms_not_current',
        status: 422,
      }),
    );
    renderWithProviders(<TermsAcceptance noticeVersionId={ID} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: BOX }));
    await user.click(screen.getByRole('button', { name: 'Kabul et ve devam et' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Kullanım koşulları güncellendi. Yeni metni okuyup yeniden onayla.',
    );
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect((screen.getByRole('checkbox', { name: BOX }) as HTMLInputElement).checked).toBe(false);
  });

  it('metin yüklenemezse Go iletisi + tekrar dene (en)', async () => {
    server.use(problem('get', `/api/v1/notices/${ID}`, { code: 'not_found', status: 404 }));
    renderWithProviders(<TermsAcceptance noticeVersionId={ID} />, { locale: 'en' });
    expect(
      screen.getByRole('heading', { level: 1, name: 'The terms of use have been updated' }),
    ).toBeTruthy();
    expect(await screen.findByRole('button', { name: /try again/i })).toBeTruthy();
  });
});
