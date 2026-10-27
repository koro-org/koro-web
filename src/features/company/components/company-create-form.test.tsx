// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cartStore } from '@/features/purchases/cart/store';
import { getCreateCompanyResponseMock } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CompanyCreateForm } from './company-create-form';

// Bağlantı hedefi nesne olabilir (`signInHref`): testte `pathname?sorgu` olarak yazılır.
vi.mock('@/i18n/navigation', async () => {
  const { navigationMock } = await import('@/test/navigation-mock');
  return {
    ...navigationMock,
    Link({
      href,
      children,
    }: {
      href: string | { pathname: string; query?: Record<string, string> };
      children: ReactNode;
    }) {
      const to =
        typeof href === 'string'
          ? href
          : `${href.pathname}?${new URLSearchParams(href.query).toString()}`;
      return <a href={to}>{children}</a>;
    },
  };
});

const ORG = '0190a000-0000-7000-8000-00000000c036';

type Seen = { body: unknown; key: string | null };

function createHandler(seen: Seen[]) {
  return http.post('*/api/v1/companies', async ({ request }) => {
    seen.push({ body: await request.json(), key: request.headers.get('idempotency-key') });
    return HttpResponse.json(
      getCreateCompanyResponseMock({
        org_id: ORG,
        kind: 'company',
        name: 'Örnek Yazılım',
        slug: 'ornek-yazilim',
        status: 'pending_review',
        verified: false,
      }),
      { status: 201, headers: { ETag: '"c1"' } },
    );
  });
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Şirket adı'), 'Örnek Yazılım');
  await user.type(screen.getByLabelText('Sektör kodu'), 'yazilim');
  await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '11-50');
}

const submit = () => screen.getByRole('button', { name: 'Şirketi kaydet' });

beforeEach(() => vi.restoreAllMocks());

describe('CompanyCreateForm (createCompany; WEB-036, Q-33)', () => {
  it('zorunlu alanlar boşsa istek gitmez; ad, sektör ve çalışan sayısı hatası görünür', async () => {
    const seen: Seen[] = [];
    server.use(createHandler(seen));
    renderWithProviders(<CompanyCreateForm />);
    const user = userEvent.setup();
    await user.click(submit());
    const summary = await screen.findByRole('alert');
    expect(within(summary).getByText(/Şirket adı/)).toBeTruthy();
    expect(within(summary).getByText(/Sektör kodu/)).toBeTruthy();
    expect(within(summary).getByText(/Çalışan sayısı/)).toBeTruthy();
    expect(seen).toEqual([]);
  });

  it('boş isteğe bağlı alanlar gönderilmez; Idempotency-Key taşır; başarıda oturum durumu silinir, yeniden giriş bağlantısı panele döner', async () => {
    const seen: Seen[] = [];
    server.use(createHandler(seen));
    const clearAll = vi.spyOn(cartStore, 'clearAll');
    const { client } = renderWithProviders(<CompanyCreateForm />);
    client.setQueryData(['/api/v1/me'], { user_id: 'u1' });
    const user = userEvent.setup();
    await fillRequired(user);
    await user.type(screen.getByLabelText('Web sitesi'), 'https://ornek.com.tr');
    await user.click(submit());

    const done = await screen.findByRole('status');
    expect(within(done).getByRole('heading', { name: 'Şirket kaydın alındı' })).toBeTruthy();
    expect(
      within(done).getByText(/Örnek Yazılım Koro ekibinin incelemesini bekliyor/),
    ).toBeTruthy();
    expect(within(done).getByText(/bütün oturumların kapatıldı/)).toBeTruthy();
    expect(within(done).getByRole('link', { name: 'Yeniden giriş yap' }).getAttribute('href')).toBe(
      `/giris?next=${encodeURIComponent(`/sirket/${ORG}`)}`,
    );

    expect(seen).toHaveLength(1);
    expect(seen[0]!.body).toEqual({
      name: 'Örnek Yazılım',
      sector_code: 'yazilim',
      size_band: '11-50',
      website_url: 'https://ornek.com.tr',
    });
    expect(seen[0]!.key).toMatch(/^[A-Za-z0-9_-]{8,255}$/);
    expect(clearAll).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['/api/v1/me'])).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Şirketi kaydet' })).toBeNull();
  });

  it('Go 409 orgs.slug_taken adres alanında görünür; aynı gövdeyle yeniden deneme aynı anahtarı, değişen gövde yenisini taşır', async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post('*/api/v1/companies', ({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        return HttpResponse.json(
          {
            type: 'urn:koro:problem:orgs.slug_taken',
            title: 'Slug is already in use',
            status: 409,
            code: 'orgs.slug_taken',
            errors: [{ location: 'body.slug', message: 'taken' }],
          },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }),
    );
    renderWithProviders(<CompanyCreateForm />);
    const user = userEvent.setup();
    await fillRequired(user);
    await user.type(screen.getByLabelText('Sayfa adresi'), 'ornek');
    await user.click(submit());
    const slug = screen.getByLabelText('Sayfa adresi');
    await vi.waitFor(() => expect(slug.getAttribute('aria-invalid')).toBe('true'));
    expect(
      screen.getAllByText('Bu adres başka bir organizasyonda kullanılıyor.').length,
    ).toBeGreaterThan(0);

    await user.click(submit());
    await vi.waitFor(() => expect(keys).toHaveLength(2));
    await user.type(slug, '-yazilim');
    await user.click(submit());
    await vi.waitFor(() => expect(keys).toHaveLength(3));
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('Go 403 (hesap şirket kaydına uygun değil) form düzeyinde gösterilir, form kalır', async () => {
    server.use(problem('post', '/api/v1/companies', { code: 'authz.forbidden', status: 403 }));
    renderWithProviders(<CompanyCreateForm />);
    const user = userEvent.setup();
    await fillRequired(user);
    await user.click(submit());
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(submit()).toBeTruthy();
  });
});
