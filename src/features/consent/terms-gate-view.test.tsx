// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { getGetNoticeVersionMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import { termsNotice } from '@/test/fixtures/notices';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { PhoneSection } from '@/features/security/components/phone-section';

import { TermsGateView } from './terms-gate-view';

const nav = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => nav.pathname,
}));

const ORG = '0192f0a4-0000-7000-8000-0000000000a1';

function renderAt(
  pathname: string,
  exemptSections?: Parameters<typeof TermsGateView>[0]['exemptSections'],
) {
  nav.pathname = pathname;
  server.use(getGetNoticeVersionMockHandler(termsNotice));
  renderWithProviders(
    <TermsGateView noticeVersionId={termsNotice.notice_version_id} exemptSections={exemptSections}>
      <main id="main">
        <h1>Konuşmalar</h1>
      </main>
    </TermsGateView>,
  );
}

const TITLE = 'Kullanım koşullarını kabul et';
const phoneSection = { securityPhone: <PhoneSection available reauth="password" /> };

describe('TermsGateView (T-404, BE-162b)', () => {
  it('konuşma ekranı kabulsüz açılır; not koşul sayfasına bağlanır', () => {
    renderAt(`/sirket/${ORG}/konusmalar`);
    expect(screen.getByRole('heading', { name: 'Konuşmalar' })).toBeTruthy();
    expect(screen.getByRole('note').textContent).toMatch(/konuşmayı kapatabilir/);
    expect(
      screen.getByRole('link', { name: 'Koşulları oku ve kabul et' }).getAttribute('href'),
    ).toBe('/ayarlar/kullanim-kosullari');
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
  });

  it('başka ekran kabul ekranıyla örtülür; muaf konuşmalara bağlantı verilir', async () => {
    renderAt('/panel');
    // Ekran çizilince iner (WEB-214): inene dek içerik görünmez.
    expect(screen.queryByText('Konuşmalar')).toBeNull();
    expect(await screen.findByRole('heading', { name: TITLE })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Konuşmalar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Konuşmalara git' }).getAttribute('href')).toBe(
      '/mesajlar',
    );
    expect(await screen.findByRole('checkbox')).toBeTruthy();
  });

  it('güvenlik ayarları: kabul ekranı + altında yalnız telefon/SMS bölümü; sayfanın geri kalanı örtülü (WEB-067)', async () => {
    renderAt('/ayarlar/guvenlik', phoneSection);
    expect(await screen.findByRole('heading', { name: TITLE })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Telefon numarası' })).toBeTruthy();
    expect(screen.getByText(/koşulları kabul etmeden de yönetebilirsin/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Doğrulama kodu gönder' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Konuşmalar' })).toBeNull();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(await screen.findByRole('checkbox')).toBeTruthy();
  });

  it('telefon bölümü başka ekranda kabul ekranına eklenmez', async () => {
    renderAt('/panel', phoneSection);
    expect(await screen.findByRole('heading', { name: TITLE })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Telefon numarası' })).toBeNull();
    expect(screen.queryByText(/koşulları kabul etmeden de yönetebilirsin/)).toBeNull();
  });
});
