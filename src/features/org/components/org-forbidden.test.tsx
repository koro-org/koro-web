// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { StepUpProvider } from '@/components/forms/step-up';
import { SECURITY_PATH } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

/** 403 ekranı: iki adımlı doğrulama eksikse "erişimin yok" denmez, çalışan sonraki adım verilir (WEB-193). */
const me = vi.hoisted(() => ({ mfa_enabled: false, platform_roles: ['platform_admin'] }));
vi.mock('server-only', () => ({}));
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser: async () => me }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { OrgForbidden } = await import('./org-forbidden');
const t = tr.org.forbidden;

async function show(code?: string) {
  const tree = await resolveServerTree(await OrgForbidden({ code }));
  renderWithProviders(<StepUpProvider>{tree as ReactElement}</StepUpProvider>);
}

beforeEach(() => {
  me.mfa_enabled = false;
});

describe('OrgForbidden', () => {
  it('doğrulama uygulaması kurulu değil: başlık, neden ve kurulum bağlantısı; kod düğmesi yok', async () => {
    await show('authz.mfa_required');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t.mfaTitle);
    expect(screen.getByText(t.mfaSetupBody)).toBeTruthy();
    expect(screen.getByRole('link', { name: t.mfaSetup }).getAttribute('href')).toBe(SECURITY_PATH);
    expect(screen.queryByRole('button', { name: t.stepUp })).toBeNull();
    expect(screen.queryByText(t.title)).toBeNull();
  });

  it('kurulu: kod düğmesi, kurulum bağlantısı yok', async () => {
    me.mfa_enabled = true;
    await show('authz.mfa_required');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t.mfaTitle);
    expect(screen.getByText(t.mfaVerifyBody)).toBeTruthy();
    expect(screen.getByRole('button', { name: t.stepUp })).toBeTruthy();
    expect(screen.queryByRole('link', { name: t.mfaSetup })).toBeNull();
  });

  it('düz 403: erişim yok ekranı, doğrulama adımı yok', async () => {
    await show('forbidden');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t.title);
    expect(screen.queryByRole('button', { name: t.stepUp })).toBeNull();
    expect(screen.queryByRole('link', { name: t.mfaSetup })).toBeNull();
  });
});
