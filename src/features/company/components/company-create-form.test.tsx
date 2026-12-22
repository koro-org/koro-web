// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as cartState from '@/features/purchases/cart/state';
import { getCreateCompanyResponseMock } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { problem, server } from '@/test/msw';
import { pickOption } from '@/test/combobox';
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

const SECTORS = [
  { value: 'software', label: 'Bilişim ve yazılım' },
  { value: 'energy', label: 'Enerji' },
  { value: 'other', label: 'Diğer' },
];

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Şirket adı'), 'Örnek Yazılım');
  await pickOption(user, 'Sektör', 'bilis', 'Bilişim ve yazılım');
  await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '11-50');
  await user.type(screen.getByLabelText('Vergi kimlik numarası'), '123 456 78-90');
  await user.type(screen.getByLabelText('Vergi dairesi'), 'Kadıköy');
}

const submit = () => screen.getByRole('button', { name: 'İncelemeye gönder' });

beforeEach(() => vi.restoreAllMocks());

describe('CompanyCreateForm (createCompany; WEB-036, Q-33)', () => {
  it('mevcut şirket paneline dönüş yalnız ilgili hesapta, inceleme bilgisi başvuru öncesinde', () => {
    const { unmount } = renderWithProviders(<CompanyCreateForm sectors={SECTORS} hasCompany />);
    expect(screen.getByRole('heading', { name: 'Yeni şirket başvurusu' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Şirket paneline dön' }).getAttribute('href')).toBe(
      '/sirket',
    );
    expect(screen.getByText(/Koro ekibi başvurunu inceleyecek/)).toBeTruthy();
    unmount();
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    expect(screen.queryByRole('link', { name: 'Şirket paneline dön' })).toBeNull();
  });

  it('şirket türü değişince yardım değişir, tüzel kişiye dönünce TCKN gönderilmez', async () => {
    const seen: Seen[] = [];
    server.use(createHandler(seen));
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    const user = userEvent.setup();
    await fillRequired(user);
    expect(screen.getByText(/Şirket türü/)).toBeTruthy();
    expect(screen.getByText(/10 haneli vergi kimlik numarasını/)).toBeTruthy();
    expect(screen.queryByText(/11 haneli/)).toBeNull();
    await user.click(screen.getByLabelText(/Şahıs şirketi/));
    expect(screen.queryByText(/10 haneli vergi kimlik numarasını/)).toBeNull();
    expect(screen.getByText(/11 haneli/)).toBeTruthy();
    await user.type(screen.getByLabelText('T.C. kimlik numarası'), '10000000146');
    await user.click(screen.getByLabelText(/Tüzel kişi/));
    expect(screen.queryByLabelText('T.C. kimlik numarası')).toBeNull();
    expect(screen.queryByText(/11 haneli/)).toBeNull();
    await user.click(submit());
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.body).toMatchObject({ tax_no: '1234567890' });
    expect(seen[0]!.body).not.toHaveProperty('tckn');
  });

  it('zorunlu alanlar boşsa istek gitmez; ad, sektör ve çalışan sayısı hatası görünür', async () => {
    const seen: Seen[] = [];
    server.use(createHandler(seen));
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    const user = userEvent.setup();
    await user.click(submit());
    const summary = await screen.findByRole('alert');
    expect(within(summary).getByText(/Şirket adı/)).toBeTruthy();
    expect(within(summary).getByText(/Sektör/)).toBeTruthy();
    expect(within(summary).getByText(/Çalışan sayısı/)).toBeTruthy();
    expect(within(summary).getByText(/Vergi kimlik numarası/)).toBeTruthy();
    expect(within(summary).getByText(/Vergi dairesi/)).toBeTruthy();
    expect(seen).toEqual([]);
  });

  it('boş isteğe bağlı alanlar gönderilmez; Idempotency-Key taşır; başarıda oturum durumu silinir, yeniden giriş bağlantısı panele döner', async () => {
    const seen: Seen[] = [];
    server.use(createHandler(seen));
    const clearAll = vi.spyOn(cartState, 'clearAllCarts');
    const { client } = renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    client.setQueryData(['/api/v1/me'], { user_id: 'u1' });
    const user = userEvent.setup();
    await fillRequired(user);
    await user.type(screen.getByLabelText('Web sitesi'), 'https://ornek.com.tr');
    await user.click(submit());

    expect(await screen.findByRole('heading', { name: 'Şirket kaydın alındı' })).toBeTruthy();
    const done = screen.getByRole('status');
    expect(within(done).getByText('Koro ekibi kaydını inceleyecek.')).toBeTruthy();
    expect(within(done).getByText(/bütün oturumların kapatıldı/)).toBeTruthy();
    expect(within(done).getByRole('link', { name: 'Panele git' }).getAttribute('href')).toBe(
      `/giris?next=${encodeURIComponent(`/sirket/${ORG}`)}`,
    );
    expect(within(done).getByRole('link', { name: 'Şirketlerimi gör' }).getAttribute('href')).toBe(
      `/giris?next=${encodeURIComponent('/sirket')}`,
    );

    expect(seen).toHaveLength(1);
    expect(seen[0]!.body).toEqual({
      name: 'Örnek Yazılım',
      sector_code: 'software',
      size_band: '11-50',
      website_url: 'https://ornek.com.tr',
      tax_no: '1234567890',
      tax_office: 'Kadıköy',
    });
    expect(seen[0]!.key).toMatch(/^[A-Za-z0-9_-]{8,255}$/);
    expect(clearAll).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['/api/v1/me'])).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'İncelemeye gönder' })).toBeNull();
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
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    const user = userEvent.setup();
    await fillRequired(user);
    await user.type(screen.getByLabelText('Şirket sayfası adresi'), 'ornek');
    await user.click(submit());
    const slug = screen.getByLabelText('Şirket sayfası adresi');
    await vi.waitFor(() => expect(slug.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getAllByText('Bu adresi başka bir kuruluş kullanıyor.').length).toBeGreaterThan(
      0,
    );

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
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    const user = userEvent.setup();
    await fillRequired(user);
    await user.click(submit());
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(submit()).toBeTruthy();
    expect(screen.queryByText('Kaydın gönderilemedi.')).toBeNull();
  });

  it('Go 5xx: "Kaydın gönderilemedi." + istek kimliği, bilgiler formda kalır; düğme "Yeniden dene" (WEB-114)', async () => {
    server.use(
      http.post('*/api/v1/companies', () =>
        HttpResponse.json(
          {
            type: 'urn:koro:problem:internal',
            title: 'Internal',
            status: 500,
            code: 'internal',
            instance: 'urn:koro:request:abc123',
          },
          { status: 500, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    const user = userEvent.setup();
    await fillRequired(user);
    await user.click(submit());
    expect(await screen.findByText('Kaydın gönderilemedi.')).toBeTruthy();
    expect(screen.getByText('İstek kimliği abc123')).toBeTruthy();
    expect((screen.getByLabelText('Şirket adı') as HTMLInputElement).value).toBe('Örnek Yazılım');
    expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeTruthy();
  });

  it('şahıs şirketi: yalnız TCKN gider (önce yazılan VKN gitmez); KVKK notu görünür (BE-165, WEB-054)', async () => {
    const seen: Seen[] = [];
    server.use(createHandler(seen));
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    const user = userEvent.setup();
    await fillRequired(user);
    await user.click(screen.getByLabelText(/Şahıs şirketi/));
    expect(screen.queryByLabelText('Vergi kimlik numarası')).toBeNull();
    const tckn = screen.getByLabelText('T.C. kimlik numarası');
    expect(tckn.getAttribute('autocomplete')).toBe('off');
    expect(screen.getByText(/yalnız doğrular; saklamaz/)).toBeTruthy();
    await user.type(tckn, '10000000146');
    await user.click(submit());
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.body).toMatchObject({ tckn: '10000000146', tax_office: 'Kadıköy' });
    expect(seen[0]!.body).not.toHaveProperty('tax_no');
    expect(seen[0]!.body).not.toHaveProperty('tax_id_kind');
  });

  it('biçim dışı numara istemcide durur (VKN 10, TCKN 11 rakam)', async () => {
    const seen: Seen[] = [];
    server.use(createHandler(seen));
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    const user = userEvent.setup();
    await fillRequired(user);
    const vkn = screen.getByLabelText('Vergi kimlik numarası');
    await user.clear(vkn);
    await user.type(vkn, '12345');
    await user.click(submit());
    await vi.waitFor(() => expect(vkn.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getAllByText('VKN 10 rakamdan oluşur.').length).toBeGreaterThan(0);
    await user.click(screen.getByLabelText(/Şahıs şirketi/));
    await user.type(screen.getByLabelText('T.C. kimlik numarası'), '1234567890');
    await user.click(submit());
    expect((await screen.findAllByText('TCKN 11 rakamdan oluşur.')).length).toBeGreaterThan(0);
    expect(seen).toEqual([]);
  });

  it('Go 422 orgs.tax_id_required ve sağlama hatası alanların yanında görünür', async () => {
    let calls = 0;
    server.use(
      http.post('*/api/v1/companies', () => {
        calls += 1;
        const body =
          calls === 1
            ? {
                type: 'urn:koro:problem:orgs.tax_id_required',
                title: 'Tax ID required',
                status: 422,
                code: 'orgs.tax_id_required',
                errors: [
                  { location: 'body.tax_no', message: 'required', code: 'orgs.tax_id_required' },
                  {
                    location: 'body.tax_office',
                    message: 'required',
                    code: 'orgs.tax_id_required',
                  },
                ],
              }
            : {
                type: 'urn:koro:problem:validation_failed',
                title: 'Validation failed',
                status: 422,
                code: 'validation_failed',
                errors: [{ location: 'body.tax_no', message: 'must be a valid VKN' }],
              };
        return HttpResponse.json(body, {
          status: 422,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }),
    );
    renderWithProviders(<CompanyCreateForm sectors={SECTORS} />);
    const user = userEvent.setup();
    await fillRequired(user);
    await user.click(submit());
    const vkn = screen.getByLabelText('Vergi kimlik numarası');
    const office = screen.getByLabelText('Vergi dairesi');
    await vi.waitFor(() => expect(vkn.getAttribute('aria-invalid')).toBe('true'));
    expect(office.getAttribute('aria-invalid')).toBe('true');
    expect(
      screen.getAllByText(
        'Vergi kimliği (VKN ya da şahıs şirketi için TCKN) ve vergi dairesi zorunlu.',
      ).length,
    ).toBeGreaterThan(0);
    await user.click(submit());
    await vi.waitFor(() => expect(calls).toBe(2));
    await vi.waitFor(() => expect(vkn.getAttribute('aria-invalid')).toBe('true'));
    expect(office.getAttribute('aria-invalid')).toBeNull();
  });
});
