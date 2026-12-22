// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAdminQueryUsersMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { getAdminCreateDataRequestMockHandler } from '@/lib/api/generated/endpoints/kvkk/kvkk.msw';
import type { AdminUserSummaryDTO, DsrAdminDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { ADMIN_ACTIONS, type PlatformRole } from '../../roles';
import { APPLICANT_PAGE_SIZE, maskEmail, toApplicantRow } from './applicant';
import { DsrCreateForm } from './components/dsr-create-form';

const { context } = vi.hoisted(() => ({ context: vi.fn() }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/features/admin/server/context', () => ({
  openAdminPage: context,
  loadAdminContext: context,
}));
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { default: Page } = await import('@/app/[locale]/(admin)/admin/kvkk/basvurular/yeni/page');

const C = tr.admin.privacy.dsr.create;
const F = C.find;
const ME = '0190a000-0000-7000-8000-0000000000a1';
const ADA = '0190a000-0000-7000-8000-0000000000a2';
const DSR_ID = '0190a000-0000-7000-8000-0000000000d1';

const summary = (over: Partial<AdminUserSummaryDTO> = {}): AdminUserSummaryDTO => ({
  user_id: ADA,
  email: 'ada.yilmaz@example.com',
  first_name: 'Ada',
  last_name: 'Yılmaz',
  status: 'suspended',
  mfa_enabled: true,
  sms_mfa_enabled: false,
  signup_persona: 'company',
  created_at: '2026-01-10T10:00:00Z',
  last_login_at: '2026-12-01T10:00:00Z',
  ...over,
});

const created = (over: Partial<DsrAdminDTO> = {}): DsrAdminDTO => ({
  dsr_id: DSR_ID,
  type: 'erasure',
  channel: 'post',
  status: 'received',
  received_at: '2026-12-20T09:00:00Z',
  due_at: '2027-01-19T09:00:00Z',
  days_left: 30,
  export_available: false,
  created_at: '2026-12-20T09:00:00Z',
  updated_at: '2026-12-20T09:00:00Z',
  ...over,
});

/** Arama ve kayıt isteklerini kaydeden taklit: Ada ve oturumdaki görevlinin kendi hesabı bulunur. */
function api() {
  const searches: { url: string; body: unknown }[] = [];
  const creates: unknown[] = [];
  server.use(
    getAdminQueryUsersMockHandler(async ({ request }) => {
      searches.push({ url: request.url, body: await request.json() });
      return {
        items: [
          summary(),
          summary({ user_id: ME, email: 'gorevli@example.com', first_name: 'Görevli' }),
        ],
      };
    }),
    getAdminCreateDataRequestMockHandler(async ({ request }) => {
      creates.push(await request.json());
      return created();
    }),
  );
  return { searches, creates };
}

async function chooseTypeAndChannel(u: ReturnType<typeof userEvent.setup>) {
  await u.selectOptions(screen.getByLabelText(C.type), 'erasure');
  await u.selectOptions(screen.getByLabelText(C.channel), 'post');
}

async function searchAda(u: ReturnType<typeof userEvent.setup>) {
  await u.type(screen.getByLabelText(F.q), 'ada.yilmaz@example.com');
  await u.click(screen.getByRole('button', { name: 'Ara' }));
  return screen.findByRole('button', { name: `Seç: Ada Yılmaz · a•••@example.com` });
}

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.replace.mockClear();
  context.mockReset();
});

describe('applicant (WEB-180): en az bilgi', () => {
  it('e-postanın yalnız ilk harfi ve alan adı görünür', () => {
    expect(maskEmail('ada.yilmaz@example.com')).toBe('a•••@example.com');
    expect(maskEmail(' şule@örnek.edu.tr ')).toBe('ş•••@örnek.edu.tr');
    expect(maskEmail('a@b.co')).toBe('a•••@b.co');
    expect(maskEmail('adres-degil')).toBe('•••');
    expect(maskEmail('@example.com')).toBe('•••');
  });

  it('satır yalnız kimlik, ad ve maskeli e-posta taşır; kendi hesabı seçilemez', () => {
    const row = toApplicantRow(summary(), ME);
    expect(row).toEqual({
      value: ADA,
      pickable: true,
      name: 'Ada Yılmaz',
      email: 'a•••@example.com',
    });
    expect(toApplicantRow(summary({ user_id: ME }), ME).pickable).toBe(false);
    expect(
      toApplicantRow({ user_id: ADA, first_name: ' ', last_name: undefined, email: undefined }, ME),
    ).toEqual({ value: ADA, pickable: true });
  });
});

describe('DsrCreateForm: başvuranın hesabını formda seçme (WEB-180)', () => {
  it('görevli hesabı formdan ayrılmadan arar ve seçer; gövdede yalnız user_id gider', async () => {
    const { searches, creates } = api();
    renderWithProviders(<DsrCreateForm canSearch selfId={ME} />);
    const u = userEvent.setup();
    expect(screen.getByRole('radio', { name: C.applicants.account })).toHaveProperty(
      'checked',
      true,
    );
    // Arama yalnız düğmeyle: yazarken istek yok, ölçüt gövdede, adreste değil.
    await u.type(screen.getByLabelText(F.q), 'ada.yilmaz@example.com');
    expect(searches).toEqual([]);
    await u.click(screen.getByRole('button', { name: 'Ara' }));
    const pick = await screen.findByRole('button', { name: 'Seç: Ada Yılmaz · a•••@example.com' });
    expect(searches).toHaveLength(1);
    expect(new URL(searches[0]!.url).search).toBe('');
    expect(searches[0]!.body).toEqual({ q: 'ada.yilmaz@example.com', limit: APPLICANT_PAGE_SIZE });

    // En az bilgi: tam e-posta, durum, kayıt türü, MFA, tarih ve hesap özeti bağlantısı yok.
    const results = pick.closest('ul')!;
    expect(results.textContent).toContain('Ada Yılmaz · a•••@example.com');
    expect(results.textContent).not.toContain('ada.yilmaz@example.com');
    expect(results.textContent).not.toMatch(/Askıda|Şirket|iki adımlı|2026/);
    expect(within(results).queryByRole('link')).toBeNull();
    // Kendi hesabı görünür ama seçilemez.
    expect(within(results).getByText(F.own)).toBeTruthy();
    expect(within(results).getAllByRole('button')).toHaveLength(1);

    await u.click(pick);
    expect(screen.getByText(`Seçilen hesap: Ada Yılmaz · a•••@example.com`)).toBeTruthy();
    // Seçimden sonra arama ve sonuçlar ekrandan kalkar.
    expect(screen.queryByLabelText(F.q)).toBeNull();
    expect(screen.queryByText(F.own)).toBeNull();

    await chooseTypeAndChannel(u);
    await u.click(screen.getByRole('button', { name: C.submit }));
    await vi.waitFor(() => expect(creates).toHaveLength(1));
    expect(creates[0]).toEqual({ type: 'erasure', channel: 'post', user_id: ADA });
    await vi.waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(ADMIN_PATHS.dataRequest(DSR_ID)),
    );
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });

  it('"Koro hesabı yok" seçimi temizler ve kimlik alanını kapatır; geri dönünce arama boş açılır', async () => {
    const { creates } = api();
    renderWithProviders(<DsrCreateForm canSearch selfId={ME} />);
    const u = userEvent.setup();
    await u.click(await searchAda(u));
    expect(screen.getByText(/^Seçilen hesap:/)).toBeTruthy();

    await u.click(screen.getByRole('radio', { name: C.applicants.noAccount }));
    expect(screen.queryByText(/^Seçilen hesap:/)).toBeNull();
    expect(screen.queryByLabelText(F.q)).toBeNull();
    expect(screen.queryByRole('group', { name: C.account })).toBeNull();

    // Geri dönülünce önceki seçim yok, arama boş; eski kimlik formda da kalmamış (gönderim seçim ister).
    await u.click(screen.getByRole('radio', { name: C.applicants.account }));
    expect(screen.queryByText(/^Seçilen hesap:/)).toBeNull();
    expect((screen.getByLabelText(F.q) as HTMLInputElement).value).toBe('');
    expect(screen.queryByText(F.own)).toBeNull();
    await chooseTypeAndChannel(u);
    await u.click(screen.getByRole('button', { name: C.submit }));
    const group = await screen.findByRole('group', { name: C.account });
    expect(await within(group).findByText(F.required)).toBeTruthy();
    expect(creates).toEqual([]);

    // Hesapsız başvuru: gövdede kimlik yok; hesap alanının hatası da gider.
    await u.click(screen.getByRole('radio', { name: C.applicants.noAccount }));
    expect(screen.queryByText(F.required)).toBeNull();
    await u.type(screen.getByLabelText(C.requesterEmail), 'basvuran@example.com');
    await u.click(screen.getByRole('button', { name: C.submit }));
    await vi.waitFor(() => expect(creates).toHaveLength(1));
    expect(creates[0]).toEqual({
      type: 'erasure',
      channel: 'post',
      requester_email: 'basvuran@example.com',
    });
  });

  it('"Koro hesabı var"a geçilince elle yazılan ad ve e-posta silinir', async () => {
    api();
    renderWithProviders(<DsrCreateForm canSearch selfId={ME} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('radio', { name: C.applicants.noAccount }));
    await u.type(screen.getByLabelText(C.requesterName), 'Ada Yılmaz');
    await u.type(screen.getByLabelText(C.requesterEmail), 'ada@example.com');
    await u.click(screen.getByRole('radio', { name: C.applicants.account }));
    await u.click(screen.getByRole('radio', { name: C.applicants.noAccount }));
    expect((screen.getByLabelText(C.requesterName) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(C.requesterEmail) as HTMLInputElement).value).toBe('');
  });

  it('hesap seçilmeden gönderim: alanda neden yazar, istek gitmez; "Başka hesap seç" seçimi kaldırır', async () => {
    const { creates } = api();
    renderWithProviders(<DsrCreateForm canSearch selfId={ME} />);
    const u = userEvent.setup();
    await chooseTypeAndChannel(u);
    await u.click(screen.getByRole('button', { name: C.submit }));
    const group = await screen.findByRole('group', { name: C.account });
    expect(within(group).getByText(F.required)).toBeTruthy();
    const error = within(group).getByText(F.required);
    expect(group.getAttribute('aria-describedby')).toBe(error.id);
    // Hata özetindeki bağlantı alanın grubuna gider (kimliği alanın kimliği).
    const summaryLink = screen.getByRole('link', { name: new RegExp(C.account) });
    expect(summaryLink.getAttribute('href')).toBe(`#${group.id}`);
    expect(creates).toEqual([]);

    await u.click(await searchAda(u));
    expect(within(group).queryByText(F.required)).toBeNull();
    await u.click(screen.getByRole('button', { name: F.change }));
    expect(screen.queryByText(/^Seçilen hesap:/)).toBeNull();
    expect(document.activeElement).toBe(group);
    expect((screen.getByLabelText(F.q) as HTMLInputElement).value).toBe('');
    await u.click(screen.getByRole('button', { name: C.submit }));
    expect(await within(group).findByText(F.required)).toBeTruthy();
    expect(creates).toEqual([]);
  });

  it('arama reddi (403) aramanın yanında yazar; form gönderilmez', async () => {
    const { creates } = api();
    server.use(problem('post', '/api/v1/admin/users/search', { code: 'forbidden', status: 403 }));
    renderWithProviders(<DsrCreateForm canSearch selfId={ME} />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText(F.q), 'Ada');
    await u.keyboard('{Enter}');
    expect(await screen.findByText(tr.errors.forbidden)).toBeTruthy();
    expect(creates).toEqual([]);
  });

  it('arama ipucu yoksa eski kimlik alanı kalır, arama yok', async () => {
    const { searches, creates } = api();
    renderWithProviders(<DsrCreateForm canSearch={false} selfId={ME} />);
    const u = userEvent.setup();
    expect(screen.queryByLabelText(F.q)).toBeNull();
    const id = screen.getByLabelText(C.userId);
    await chooseTypeAndChannel(u);
    await u.type(id, ADA);
    await u.click(screen.getByRole('button', { name: C.submit }));
    await vi.waitFor(() => expect(creates).toHaveLength(1));
    expect(creates[0]).toEqual({ type: 'erasure', channel: 'post', user_id: ADA });
    expect(searches).toEqual([]);
  });
});

describe('başvuru kayıt sayfası: arama yalnız kullanıcı arama ipucu olan rolde (03 §5.1)', () => {
  const ROLES: PlatformRole[] = [
    'dpo',
    'support',
    'platform_admin',
    'moderator',
    'finance_admin',
    'talent_auditor',
  ];

  it('ipucu tablosu Go politikasıyla aynı: destek, DPO, platform yöneticisi', () => {
    expect([...ADMIN_ACTIONS.userSearch].sort()).toEqual(['dpo', 'platform_admin', 'support']);
  });

  it.each(ROLES)('%s', async (role) => {
    context.mockResolvedValue({ userId: ME, roles: [role], mfaEnabled: true, reauth: 'totp' });
    renderWithProviders(
      (await resolveServerTree(
        <Page params={Promise.resolve({ locale: 'tr' })} />,
      )) as ReactElement,
    );
    // Kaydı yalnız KVKK sorumlusu açar (`dsrManage`); öteki rol form yerine erişim ekranını görür (WEB-207).
    const opens = (ADMIN_ACTIONS.dsrManage as readonly string[]).includes(role);
    expect(screen.queryByRole('search', { name: F.title }) !== null).toBe(opens);
    expect(screen.queryByText(tr.admin.forbidden.body) !== null).toBe(!opens);
    expect(screen.queryByLabelText(C.userId)).toBeNull();
  });
});
