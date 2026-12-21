// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCreateTargetedPostMockHandler,
  getCreateTargetedPostResponseMock,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import { getListUniversitiesMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getCountAudienceMockHandler } from '@/lib/api/generated/endpoints/outreach/outreach.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { CreateTargetedPostForm } from './targeted-post-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const SEGMENT = '0190a000-0000-7000-8000-00000000b001';
const definition = { club: [ORG] };

beforeEach(() => navigationMock.router.push.mockClear());

function renderForm(segments = [] as Parameters<typeof CreateTargetedPostForm>[0]['segments']) {
  renderWithProviders(
    <CreateTargetedPostForm
      orgId={ORG}
      kind="club"
      audience={{ definition }}
      segments={segments}
      events={[]}
    />,
  );
  return userEvent.setup();
}

describe('hedefli gönderi', () => {
  it('kulübün üyelerine: tanım gövdede, bildirim kanallarıyla, Idempotency-Key zorunlu', async () => {
    const created = recorder();
    const keys: (string | null)[] = [];
    server.use(
      getCreateTargetedPostMockHandler(async (info) => {
        await created.record(info);
        keys.push(info.request.headers.get('idempotency-key'));
        return getCreateTargetedPostResponseMock();
      }),
    );
    const user = renderForm();
    expect(screen.queryByRole('radio', { name: 'Kayıtlı bir kitle' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Kulübün bütün üyeleri' })).toBeNull();
    expect(screen.getByText(/Yalnızca kulüp üyeleri görür/)).toBeTruthy();
    await user.type(screen.getByLabelText('Duyuru metni'), 'Genel kurul cuma');
    await user.click(
      screen.getByRole('checkbox', { name: 'Yayımlanınca kitleye bildirim gönder' }),
    );
    await user.click(screen.getByRole('checkbox', { name: 'E-posta' }));
    await user.click(screen.getByRole('button', { name: 'Hedefli taslağı kaydet' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(`/kulup/${ORG}/duyurular`),
    );
    expect(created.bodies).toEqual([
      expect.objectContaining({
        kind: 'text',
        audience: { definition },
        dispatch: { channels: ['email'] },
      }),
    ]);
    expect(keys[0]).toBeTruthy();
  });

  it('bildirim seçilip kanal seçilmezse istek gitmez', async () => {
    const created = recorder();
    server.use(
      getCreateTargetedPostMockHandler(async (info) => {
        await created.record(info);
        return getCreateTargetedPostResponseMock();
      }),
    );
    const user = renderForm();
    await user.type(screen.getByLabelText('Duyuru metni'), 'x');
    await user.click(
      screen.getByRole('checkbox', { name: 'Yayımlanınca kitleye bildirim gönder' }),
    );
    await user.click(screen.getByRole('button', { name: 'Hedefli taslağı kaydet' }));
    expect(await screen.findByText(/Bildirim kanalları: Bir seçenek seç/)).toBeTruthy();
    expect(created.bodies).toEqual([]);
  });

  it('segment seçilir, saklanan tahmini gösterilir; kapsam dışı hata çevrilir', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/targeted-posts', {
        status: 422,
        code: 'outreach.target_out_of_scope',
      }),
    );
    const user = renderForm([
      { value: SEGMENT, label: 'Yönetim', estimate: { key: 'belowThreshold' } },
    ]);
    await user.click(screen.getByRole('radio', { name: 'Kayıtlı bir kitle' }));
    await user.selectOptions(screen.getByLabelText(/^Kayıtlı kitle/), SEGMENT);
    expect(screen.getByText(/10’dan az öğrenci/)).toBeTruthy();
    await user.type(screen.getByLabelText('Duyuru metni'), 'x');
    await user.click(screen.getByRole('button', { name: 'Hedefli taslağı kaydet' }));
    expect(await screen.findByText(/Kulüpler yalnız kendi üyelerini hedefleyebilir/)).toBeTruthy();
  });

  it('kitle sayımı yalnız düğmeyle; 10’un altında sayı yok', async () => {
    const counted = recorder();
    server.use(
      getCountAudienceMockHandler(async (info) => {
        await counted.record(info);
        return { below_threshold: true, count: null, dimensions: 1 };
      }),
    );
    const user = renderForm();
    expect(counted.bodies).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Tahmini üye sayısını göster' }));
    expect((await screen.findByText(/Tahmini kitle/)).textContent).toBe(
      'Tahmini kitle: 10’dan az öğrenci',
    );
    expect(counted.bodies).toEqual([{ definition }]);
  });

  it('sayım bütçesi bitince çevrili hata', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/audience-counts', { status: 429, code: 'rate_limited' }),
    );
    const user = renderForm();
    await user.click(screen.getByRole('button', { name: 'Tahmini üye sayısını göster' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Çok fazla deneme');
  });
});

describe('şirketin hedefli gönderisi (WEB-052)', () => {
  const U1 = '0190a000-0000-7000-8000-0000000000a1';

  function renderCompany(
    segments = [] as Parameters<typeof CreateTargetedPostForm>[0]['segments'],
  ) {
    renderWithProviders(
      <CreateTargetedPostForm
        orgId={ORG}
        kind="company"
        audience={{ editable: true }}
        segments={segments}
        events={[]}
      />,
    );
    return userEvent.setup();
  }

  it('kitle formda tanımlanır (boyutsuz istek gitmez); gönderi hep ticari, bildirim uygulama içine gitmez', async () => {
    const created = recorder();
    server.use(
      getListUniversitiesMockHandler(() => ({
        items: [
          {
            university_id: U1,
            name: 'Ege Üniversitesi',
            city: 'İzmir',
            org_id: 'o',
            type: 'state',
          },
        ],
      })),
      getCreateTargetedPostMockHandler(async (info) => {
        await created.record(info);
        return getCreateTargetedPostResponseMock();
      }),
    );
    const user = renderCompany();
    expect(screen.queryByRole('checkbox', { name: /Sponsorlu/ })).toBeNull();
    expect(screen.getByText(/Şirket duyuruları her zaman “Tanıtım”/)).toBeTruthy();
    await user.type(screen.getByLabelText('Duyuru metni'), 'Staj programı');
    await user.click(screen.getByRole('button', { name: 'Hedefli taslağı kaydet' }));
    expect((await screen.findAllByText(/En az bir ölçüt seç/)).length).toBeGreaterThan(0);
    expect(created.bodies).toEqual([]);

    await user.click(screen.getByLabelText('4. sınıf'));
    await user.type(screen.getByLabelText('Üniversite ara'), 'ege{Enter}');
    await user.click(
      await screen.findByRole('button', { name: 'Ege Üniversitesi üniversitesini seç' }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: 'Yayımlanınca kitleye bildirim gönder' }),
    );
    expect(screen.queryByRole('checkbox', { name: 'Uygulama içi' })).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'E-posta' }));
    await user.click(screen.getByRole('button', { name: 'Hedefli taslağı kaydet' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(`/sirket/${ORG}/duyurular`),
    );
    expect(created.bodies).toEqual([
      expect.objectContaining({
        kind: 'text',
        commercial_flag: true,
        audience: { definition: { uni: [U1], year: [4] } },
        dispatch: { channels: ['email'] },
      }),
    ]);
  });

  it('segmentle hedefler; hak yoksa çevrili hata', async () => {
    const created = recorder();
    server.use(
      getCreateTargetedPostMockHandler(async (info) => {
        await created.record(info);
        return getCreateTargetedPostResponseMock();
      }),
    );
    const user = renderCompany([
      { value: SEGMENT, label: 'Mühendisler', estimate: { key: 'approx', count: 40 } },
    ]);
    await user.click(screen.getByRole('radio', { name: 'Kayıtlı bir kitle' }));
    await user.selectOptions(screen.getByLabelText(/^Kayıtlı kitle/), SEGMENT);
    await user.type(screen.getByLabelText('Duyuru metni'), 'x');
    server.use(
      problem('post', '/api/v1/orgs/:orgId/targeted-posts', {
        status: 403,
        code: 'entitlements.not_entitled',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Hedefli taslağı kaydet' }));
    expect(await screen.findByText(/kullanmak için hakkın yok/)).toBeTruthy();
  });

  it('değer alt sınırı (BE-203): kitle konumu forma çevrilir, seçim işaretlenir, sayı yok (WEB-090)', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/targeted-posts', {
        status: 422,
        code: 'outreach.audience_value_too_small',
        errors: [{ location: 'body.audience.definition.club_category[1]', message: 'x' }],
      }),
    );
    const user = renderCompany();
    await user.type(screen.getByLabelText('Duyuru metni'), 'Staj programı');
    const group = screen.getByText('Kulüp kategorisi', { selector: 'legend' }).closest('fieldset')!;
    await user.click(within(group).getByLabelText('Kariyer'));
    await user.click(within(group).getByLabelText('Teknoloji'));
    await user.click(screen.getByRole('button', { name: 'Hedefli taslağı kaydet' }));
    // Gövde seçenek sırasıyla gider (teknoloji, kariyer); konumdaki 1. değer = kariyer.
    expect(await within(group).findByText(/çok az öğrenciye ulaşıyor/)).toBeTruthy();
    const flagged = within(group).getByText('Çok az öğrenci').closest('label')!;
    expect(flagged.textContent).toContain('Kariyer');
    expect(group.textContent).not.toMatch(/\d/);
    expect(navigationMock.router.push).not.toHaveBeenCalled();
  });

  it('kayıtlı segmentin alt sınır reddi segment seçimine yazılır', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/targeted-posts', {
        status: 422,
        code: 'outreach.audience_value_too_small',
        errors: [{ location: 'body.audience.segment_id.dept[0]', message: 'x' }],
      }),
    );
    const user = renderCompany([
      { value: SEGMENT, label: 'Mühendisler', estimate: { key: 'approx', count: 40 } },
    ]);
    await user.click(screen.getByRole('radio', { name: 'Kayıtlı bir kitle' }));
    await user.selectOptions(screen.getByLabelText(/^Kayıtlı kitle/), SEGMENT);
    expect(screen.getByText(/yaklaşık 40 öğrenci/)).toBeTruthy();
    await user.type(screen.getByLabelText('Duyuru metni'), 'x');
    await user.click(screen.getByRole('button', { name: 'Hedefli taslağı kaydet' }));
    const select = screen.getByLabelText(/^Kayıtlı kitle/);
    await waitFor(() => expect(select.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.queryByText('Çok az öğrenci')).toBeNull();
  });
});
