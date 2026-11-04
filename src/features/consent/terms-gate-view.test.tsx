// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { getGetNoticeVersionMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import { termsNotice } from '@/test/fixtures/notices';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { TermsGateView } from './terms-gate-view';

const nav = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => nav.pathname,
}));

const ORG = '0192f0a4-0000-7000-8000-0000000000a1';

function renderAt(pathname: string) {
  nav.pathname = pathname;
  server.use(getGetNoticeVersionMockHandler(termsNotice));
  renderWithProviders(
    <TermsGateView noticeVersionId={termsNotice.notice_version_id}>
      <main id="main">
        <h1>Konuşmalar</h1>
      </main>
    </TermsGateView>,
  );
}

describe('TermsGateView (T-404, BE-162b)', () => {
  it('konuşma ekranı kabulsüz açılır; not koşul sayfasına bağlanır', () => {
    renderAt(`/sirket/${ORG}/konusmalar`);
    expect(screen.getByRole('heading', { name: 'Konuşmalar' })).toBeTruthy();
    expect(screen.getByRole('note').textContent).toMatch(/konuşmayı kapatabilir/);
    expect(
      screen.getByRole('link', { name: 'Koşulları oku ve kabul et' }).getAttribute('href'),
    ).toBe('/ayarlar/kullanim-kosullari');
    expect(screen.queryByRole('heading', { name: 'Kullanım koşulları güncellendi' })).toBeNull();
  });

  it('başka ekran kabul ekranıyla örtülür; muaf konuşmalara bağlantı verilir', async () => {
    renderAt('/panel');
    expect(screen.getByRole('heading', { name: 'Kullanım koşulları güncellendi' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Konuşmalar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Konuşmalara git' }).getAttribute('href')).toBe(
      '/mesajlar/konusmalar',
    );
    expect(await screen.findByRole('checkbox')).toBeTruthy();
  });
});
