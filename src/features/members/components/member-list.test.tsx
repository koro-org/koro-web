// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getApproveJoinRequestMockHandler,
  getChangeOrgMemberRoleMockHandler,
  getRemoveOrgMemberMockHandler,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import type { MemberDTO, MemberList } from '@/lib/api/generated/model';
import { MEMBERSHIPS_PATH } from '@/lib/routes';
import { navigationMock } from '@/test/navigation-mock';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { MemberListView } from './member-list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const member = (over: Partial<MemberDTO>): MemberDTO => ({
  membership_id: '0190a000-0000-7000-8000-0000000000a1',
  role: 'member',
  status: 'active',
  joined_at: '2026-09-01T10:00:00Z',
  user: { user_id: 'u1', first_name: 'Deniz', last_name: 'Yılmaz' },
  ...over,
});

const pending = member({
  membership_id: '0190a000-0000-7000-8000-0000000000a2',
  status: 'pending',
  requested_at: '2026-10-20T10:00:00Z',
  joined_at: undefined,
  user: { user_id: 'u2', first_name: 'Ece', last_name: 'Kaya' },
});
const active = member({ membership_id: '0190a000-0000-7000-8000-0000000000a1' });
const CLUB_ADMIN = { role: 'club_admin', platformAdmin: false };

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('MemberListView', () => {
  it('katılma talebini onaylar; sayfa sunucuda yenilenir', async () => {
    const approved: string[] = [];
    server.use(
      getApproveJoinRequestMockHandler(({ params }) => {
        approved.push(String(params.membershipId));
        return { ...pending, status: 'active' };
      }),
    );
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{}}
        first={{ items: [pending] }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Onayla' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(approved).toEqual([pending.membership_id]);
  });

  it('rol değişikliği ve çıkarma onay ister; gövde yalnız rol', async () => {
    const roles = recorder();
    let removed = 0;
    server.use(
      getChangeOrgMemberRoleMockHandler(async (info) => {
        await roles.record(info);
        return { ...active, role: 'club_admin' };
      }),
      getRemoveOrgMemberMockHandler(() => void removed++),
    );
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{}}
        first={{ items: [active] }}
      />,
    );
    const user = userEvent.setup();
    const row = screen.getByRole('article', { name: 'Deniz Yılmaz' });
    expect(
      within(row).getByRole('link', { name: 'Deniz Yılmaz: üye kartı' }).getAttribute('href'),
    ).toBe(`/kulup/${ORG}/uyeler/${active.membership_id}`);
    await user.click(within(row).getByRole('button', { name: 'Kulüp yöneticisi yap' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Kulüp yöneticisi yap' }));
    await vi.waitFor(() => expect(roles.bodies).toEqual([{ role: 'club_admin' }]));
    expect(within(row).queryByRole('button', { name: 'Üye yap' })).toBeNull();

    await user.click(within(row).getByRole('button', { name: 'Üyelikten çıkar' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Üyelikten çıkar' }));
    await vi.waitFor(() => expect(removed).toBe(1));
  });

  it('devamı istemcide, süzgeçle (imleç URL’ye girmez)', async () => {
    const urls: string[] = [];
    server.use(
      http.get('*/api/v1/orgs/:orgId/members', ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json({ items: [pending] });
      }),
    );
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{ status: 'pending' }}
        first={{ items: [active], next_cursor: 'c2' }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByRole('article', { name: 'Ece Kaya' })).toBeTruthy();
    const url = new URL(urls[0]!);
    expect(url.searchParams.get('cursor')).toBe('c2');
    expect(url.searchParams.get('status')).toBe('pending');
  });

  it('boş liste', () => {
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{}}
        first={{ items: [] }}
      />,
    );
    expect(screen.getByText('Bu süzgeçte kimse yok.')).toBeTruthy();
  });

  it('şirkette üye kartı bağlantısı yok; sahip satırında rol/çıkar düğmesi yok', () => {
    const owner = member({
      membership_id: '0190a000-0000-7000-8000-0000000000a3',
      role: 'company_owner',
      user: { user_id: 'u3', first_name: 'Can', last_name: 'Ak' },
    });
    const recruiter = member({ role: 'recruiter' });
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="company"
        actor={{ role: 'company_admin', platformAdmin: false }}
        filter={{}}
        first={{ items: [owner, recruiter] }}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
    const ownerRow = screen.getByRole('article', { name: 'Can Ak' });
    expect(within(ownerRow).queryByRole('button')).toBeNull();
    const row = screen.getByRole('article', { name: 'Deniz Yılmaz' });
    expect(within(row).getByRole('button', { name: 'Şirket yöneticisi yap' })).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Üyelikten çıkar' })).toBeTruthy();
  });

  it('tek temsilciye çıkarma yerine kendi üyeliklerini ve ayrılma sonucunu gösterir', () => {
    const self = member({ role: 'university_rep' });
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'university_rep', userId: self.user.user_id, platformAdmin: true }}
        filter={{}}
        first={{ items: [self] }}
      />,
    );
    const row = within(screen.getByRole('article', { name: 'Deniz Yılmaz Sen' }));
    expect(row.getByText(/yetkilerini kaybedersin ve tüm oturumların kapanır/)).toBeTruthy();
    expect(row.queryByRole('button')).toBeNull();
    expect(row.getByRole('link', { name: 'Üyeliklerimi gör' }).getAttribute('href')).toBe(
      MEMBERSHIPS_PATH,
    );
  });

  it('aynı adlı iki temsilciden yalnız eşleşen hesapta kendi görevi görünür', () => {
    const self = member({ role: 'university_rep' });
    const other = member({
      role: 'university_rep',
      membership_id: pending.membership_id,
      user: { ...self.user, user_id: 'u2' },
    });
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'university_rep', platformAdmin: false, userId: self.user.user_id }}
        filter={{ role: 'university_rep' }}
        first={{ items: [other, self], next_cursor: 'c1' }}
      />,
    );
    const otherRow = within(screen.getByRole('article', { name: 'Deniz Yılmaz' }));
    expect(otherRow.getByRole('button', { name: 'Üyelikten çıkar' })).toBeTruthy();
    expect(otherRow.queryByText('Sen')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Üyeliklerimi gör' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Üyelikten çıkar' })).toHaveLength(1);
  });

  it('üniversitede temsilci çıkarır ama rol değiştirmez; kariyer personeli ikisini de görmez', () => {
    const staff = member({ role: 'career_staff' });
    const { unmount } = renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'university_rep', platformAdmin: false }}
        filter={{}}
        first={{ items: [staff] }}
      />,
    );
    const row = screen.getByRole('article', { name: 'Deniz Yılmaz' });
    expect(
      within(row)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Üyelikten çıkar']);
    expect(within(row).queryByRole('link')).toBeNull();
    unmount();
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'career_staff', platformAdmin: false }}
        filter={{}}
        first={{ items: [staff] }}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('üye bulma ve yetki işlemleri (WEB-177, kulup-uyeler)', () => {
  const people = [
    member({
      membership_id: '0190a000-0000-7000-8000-0000000000b1',
      role: 'club_admin',
      user: { user_id: 'b1', first_name: 'Işıl', last_name: 'Çelik' },
    }),
    member({
      membership_id: '0190a000-0000-7000-8000-0000000000b2',
      user: { user_id: 'b2', first_name: 'Deniz', last_name: 'Yılmaz' },
    }),
    member({
      membership_id: '0190a000-0000-7000-8000-0000000000b3',
      user: { user_id: 'b3', first_name: 'Ece', last_name: 'Kaya' },
    }),
  ];

  /** `POST …/members/search` taklidi: gövdeleri kaydeder, sonucu işlevden verir. */
  function searchHandler(reply: (body: Record<string, unknown>) => Response | object) {
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.post('*/api/v1/orgs/:orgId/members/search', async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        bodies.push(body);
        const out = reply(body);
        return out instanceof Response ? out : HttpResponse.json(out);
      }),
    );
    return bodies;
  }

  it('ad araması listenin başında; iki harften sonra beklemeli olarak Go’da, süzgeçle, ad adrese yazılmaz', async () => {
    const bodies = searchHandler(() => ({ items: [people[0]] }));
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{ status: 'active', role: 'club_admin' }}
        first={{ items: people }}
        pageSize={100}
      />,
    );
    const user = userEvent.setup();
    const box = screen.getByRole('searchbox', { name: 'Ada göre ara' });
    // Arama kutusu ilk üyeden önce gelir.
    const first = screen.getAllByRole('article')[0]!;
    expect(box.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.type(box, 'ı');
    expect(screen.getByRole('status').textContent).toBe('Aramak için en az 2 harf yaz.');
    expect(screen.getAllByRole('article')).toHaveLength(3);
    await user.type(box, 'şıl  ');
    expect(screen.getByRole('status').textContent).toBe('Aranıyor…');
    await vi.waitFor(() => expect(screen.getByRole('status').textContent).toBe('1 kişi bulundu.'));
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-labelledby'))).toEqual([
      `member-${people[0]!.membership_id}`,
    ]);
    // Yazarken her harfe istek yok: tek gövde, boşluklar kırpılmış, süzgeç ve sayfa boyu aynı.
    expect(bodies).toEqual([{ q: 'ışıl', limit: 100, status: 'active', role: 'club_admin' }]);
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
    expect(navigationMock.router.push).not.toHaveBeenCalled();
    // Kutu boşalınca sunucudan gelen liste geri gelir.
    await user.clear(box);
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('seyrek eşleşmede boş sayfa + imleç: “daha fazla” kalır, devamı aynı sorgu ve imleçle gövdede', async () => {
    const bodies = searchHandler((body) =>
      body.cursor ? { items: [people[2]] } : { items: [], next_cursor: 'c-kaya' },
    );
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{}}
        first={{ items: people, next_cursor: 'c2' }}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByRole('searchbox', { name: 'Ada göre ara' }), 'kaya');
    await vi.waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'Şimdiye dek bu adla kimse bulunmadı. Daha fazla göstererek aramayı sürdürebilirsin.',
      ),
    );
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByRole('article', { name: 'Ece Kaya' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('1 kişi bulundu.');
    expect(bodies).toEqual([
      { q: 'kaya', limit: 25 },
      { q: 'kaya', limit: 25, cursor: 'c-kaya' },
    ]);
  });

  it('429 kibar bir “bekle” iletisi, satırlar gizlenir; öteki hata sözleşme metni', async () => {
    searchHandler((body) =>
      body.q === 'kaya'
        ? HttpResponse.json(
            { type: 'urn:koro:problem:rate_limited', status: 429, code: 'rate_limited' },
            { status: 429, headers: { 'Retry-After': '30' } },
          )
        : HttpResponse.json({ status: 503, code: 'unavailable' }, { status: 503 }),
    );
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'university_rep', platformAdmin: false }}
        filter={{}}
        first={{ items: people }}
      />,
    );
    const user = userEvent.setup();
    const box = screen.getByRole('searchbox', { name: 'Ada göre ara' });
    await user.type(box, 'kaya');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Kısa sürede çok arama yaptın. Biraz bekleyip yeniden dene.',
    );
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    await user.clear(box);
    await user.type(box, 'deniz');
    await vi.waitFor(() =>
      expect(screen.getByRole('alert').textContent).not.toBe(
        'Kısa sürede çok arama yaptın. Biraz bekleyip yeniden dene.',
      ),
    );
  });

  it('sayfa sunucuda yenilenince (satır eylemi sonrası) arama yeniden koşar', async () => {
    const bodies = searchHandler(() => ({ items: [people[1]] }));
    // Sunucunun yeni ilk sayfası (`router.refresh()`): aynı veri, yeni nesne.
    function Refreshing() {
      const [first, setFirst] = useState<MemberList>({ items: people });
      return (
        <>
          <button type="button" onClick={() => setFirst({ items: [...people] })}>
            yenile
          </button>
          <MemberListView orgId={ORG} kind="club" actor={CLUB_ADMIN} filter={{}} first={first} />
        </>
      );
    }
    renderWithProviders(<Refreshing />);
    const user = userEvent.setup();
    await user.type(screen.getByRole('searchbox', { name: 'Ada göre ara' }), 'deniz');
    await vi.waitFor(() => expect(bodies).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'yenile' }));
    await vi.waitFor(() => expect(bodies).toHaveLength(2));
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('satır tek satırlık özet; yetki değiştirme ve çıkarma seçilen üyenin işlemler açılırında', async () => {
    const { container } = renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{}}
        first={{ items: [people[1]!, pending] }}
      />,
    );
    const row = screen.getByRole('article', { name: 'Deniz Yılmaz' });
    // Rol ve katılım tarihi aynı satırda; üye için ayrıca durum rozeti yok.
    expect(
      within(row)
        .getByText(/Katılım tarihi:/)
        .closest('p')!.textContent,
    ).toMatch(/^Üye · Katılım tarihi: 1 Eyl 2026$/);
    // Üyeyi okumak için yetki işlemi gerekmez: üye kartı açılırın dışında.
    expect(within(row).getByRole('link', { name: 'Deniz Yılmaz: üye kartı' })).toBeTruthy();
    const details = row.querySelector('details')!;
    expect(details.open).toBe(false);
    const summary = within(row).getByText('Deniz Yılmaz: yetki ve üyelik işlemleri');
    expect(summary.tagName).toBe('SUMMARY');
    expect(
      details.contains(within(row).getByRole('button', { name: 'Kulüp yöneticisi yap' })),
    ).toBe(true);
    expect(details.contains(within(row).getByRole('button', { name: 'Üyelikten çıkar' }))).toBe(
      true,
    );
    await userEvent.setup().click(summary);
    expect(details.open).toBe(true);
    // Katılma talebinde onay/ret görünür kalır; durumu rozetle söylenir.
    const request = screen.getByRole('article', { name: 'Ece Kaya' });
    expect(request.querySelector('details')).toBeNull();
    expect(within(request).getByRole('button', { name: 'Onayla' })).toBeTruthy();
    expect(within(request).getByText('Onay bekliyor')).toBeTruthy();
    expect(container.querySelectorAll('details')).toHaveLength(1);
  });
});
