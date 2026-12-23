// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MeDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

const { me } = vi.hoisted(() => ({ me: vi.fn() }));
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser: me }));
vi.mock('@/features/me/server/fetch', () => ({ fetchMine: async () => ({ items: [] }) }));
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => '/ayarlar/guvenlik',
}));
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getMessages: async () => tr,
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { default: Page } = await import('@/app/[locale]/(app)/ayarlar/guvenlik/page');
const { TermsGate } = await import('@/features/consent/terms-gate');

const E = tr.errors.identity;
const S = tr.security;

const user = (over: Partial<MeDTO>) => ({
  mfa_enabled: true,
  sms_available: true,
  phone: {
    number_hint: '***67',
    verified_at: '2026-10-20T10:00:00Z',
    sms_mfa_enabled: false,
    sms_reset_allowed: true,
    sms_reset_enabled: false,
  },
  ...over,
});
const page = async () =>
  renderWithProviders(
    (await resolveServerTree(
      await Page({ params: Promise.resolve({ locale: 'tr' }) }),
    )) as ReactElement,
  );
const smsStep = () => screen.getByRole('region', { name: S.smsMfa.title });

beforeEach(() => me.mockReset());

describe('Güvenlik ayarları: ikinci adımı zorunlu rol (WEB-228)', () => {
  it('zorunlu rol: kapatma ve SMS adımını açma yok, nedenleri var', async () => {
    me.mockResolvedValue(user({ mfa_required_by_role: true }));
    await page();
    expect(screen.queryByRole('button', { name: S.mfa.disableSubmit })).toBeNull();
    expect(screen.getByText(E.mfa_required_by_role)).toBeTruthy();
    expect(within(smsStep()).queryByRole('button')).toBeNull();
    expect(within(smsStep()).getByText(E.sms_mfa_not_allowed)).toBeTruthy();
  });

  // Alanı göndermeyen sürüm `false` ile aynı sayılır.
  it.each([
    ['alan yok', {}],
    ['zorunlu değil', { mfa_required_by_role: false }],
  ])('%s: iki form da yerinde', async (_, over) => {
    me.mockResolvedValue(user(over));
    await page();
    expect(screen.getByRole('button', { name: S.mfa.disableSubmit })).toBeTruthy();
    expect(within(smsStep()).getByRole('button', { name: S.smsMfa.enable })).toBeTruthy();
    expect(screen.queryByText(E.mfa_required_by_role)).toBeNull();
    expect(screen.queryByText(E.sms_mfa_not_allowed)).toBeNull();
  });

  it.each([
    [true, true],
    [false, false],
    [undefined, false],
  ])('koşul kapısındaki telefon bölümü de bilir (%s)', async (sent, expected) => {
    me.mockResolvedValue({
      ...user({}),
      mfa_required_by_role: sent,
      terms: { acceptance_required: true, current_notice_version_id: 'surum' },
    });
    const gate = (await TermsGate({ children: null })) as ReactElement<{
      exemptSections: { securityPhone: ReactElement<{ mfaRequiredByRole: boolean }> };
    }>;
    expect(gate.props.exemptSections.securityPhone.props.mfaRequiredByRole).toBe(expected);
  });
});
