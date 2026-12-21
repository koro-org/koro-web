import { describe, expect, it } from 'vitest';

import type { MyMembershipDTO } from '@/lib/api/generated/model';
import { isPanelKind, isProtectedPath, ORG_PANEL_PATHS, orgPanelPaths } from '@/lib/routes';

import { enumParam, filterQuery, idParam } from './list';
import { commerceOpen, orgNav, orgNavActions } from './nav';
import {
  ASSIGNABLE_ROLES,
  dangerActions,
  managedOrgs,
  memberActions,
  roleHint,
  showsManagement,
  soleOrg,
} from './roles';

const ORG = '0190a000-0000-7000-8000-00000000c001';
const EVENT = '0190a000-0000-7000-8000-00000000e001';

describe('org panel yolları', () => {
  it('kimlik yolda; etkinlik alt sayfaları tek ağaçtan', () => {
    const p = orgPanelPaths('club', ORG);
    expect(p.home).toBe(`/kulup/${ORG}`);
    expect(p.members).toBe(`/kulup/${ORG}/uyeler`);
    expect(p.member('m1')).toBe(`/kulup/${ORG}/uyeler/m1`);
    expect(p.newEvent).toBe(`/kulup/${ORG}/etkinlikler/yeni`);
    expect(p.event(EVENT).door).toBe(`/kulup/${ORG}/etkinlikler/${EVENT}/kapi`);
    expect(p.event(EVENT).registration('r1')).toBe(
      `/kulup/${ORG}/etkinlikler/${EVENT}/kayitlar/r1`,
    );
    expect(orgPanelPaths('company', ORG).home).toBe(`/sirket/${ORG}`);
    // Ticaret alt ağacı (WEB-012)
    expect(p.offering('o1')).toBe(`/kulup/${ORG}/teklifler/o1`);
    expect(p.sale('s1')).toBe(`/kulup/${ORG}/satislar/s1`);
    expect(p.payee('p1')).toBe(`/kulup/${ORG}/odemeler/alacaklilar/p1`);
    expect(p.payout('po1')).toBe(`/kulup/${ORG}/odemeler/hakedisler/po1`);
    expect(p.invoice('i1')).toBe(`/kulup/${ORG}/faturalar/i1`);
    expect(p.legalParty('l1')).toBe(`/kulup/${ORG}/yasal/l1`);
  });

  it('bütün panel kökleri korumalı önek (iyimser giriş yönlendirmesi)', () => {
    for (const base of Object.values(ORG_PANEL_PATHS)) {
      expect(isProtectedPath(base)).toBe(true);
      expect(isProtectedPath(`${base}/${ORG}/etkinlikler`)).toBe(true);
    }
  });

  it('paneli olan türler', () => {
    expect(isPanelKind('club')).toBe(true);
    expect(isPanelKind('university')).toBe(true);
    expect(isPanelKind('platform')).toBe(false);
    expect(isPanelKind('toString')).toBe(false);
  });
});

describe('rol ipuçları (yetki kararı değil)', () => {
  it('roleHint yalnız o org’un etkin üyeliğinden', () => {
    const ms = [
      { org_id: 'other', role: 'club_admin' },
      { org_id: ORG, role: 'member' },
    ];
    expect(roleHint(ms, ORG)).toBe('member');
    expect(roleHint(ms, 'none')).toBeUndefined();
  });

  it('yönetim menüsü: üye değilse göster (karar Go’nun), yönetici değilse gizle', () => {
    expect(showsManagement('club', undefined)).toBe(true);
    expect(showsManagement('club', 'club_admin')).toBe(true);
    expect(showsManagement('club', 'member')).toBe(false);
    expect(showsManagement('company', 'recruiter')).toBe(true);
  });

  it('kulüp menüsü (07 §3.3): 7 öğe + Ayarlar, sekmeler eski rotalar; yönetici olmayan üyeye yalnız Ana sayfa', () => {
    const paths = orgPanelPaths('club', ORG);
    const nav = orgNav('club', 'club_admin', paths, { commerce: true });
    expect(nav.items.map((i) => i.key)).toEqual([
      'home',
      'events',
      'results',
      'members',
      'posts',
      'sponsorship',
      'finance',
    ]);
    expect(nav.footer.map((i) => i.key)).toEqual(['settings']);
    expect(nav.items[0]).toEqual({
      key: 'home',
      icon: 'house',
      href: paths.home,
      exact: true,
      tabs: [],
    });
    // Sonuçlar tek sayfalık öğe (WEB-197).
    expect(nav.items.find((i) => i.key === 'results')).toEqual({
      key: 'results',
      icon: 'chartColumn',
      href: `/kulup/${ORG}/sonuclar`,
      tabs: [],
    });
    const tabs = (key: string) => nav.items.find((i) => i.key === key)?.tabs.map((t) => t.key);
    expect(tabs('events')).toEqual(['events', 'importedEvents']);
    expect(tabs('members')).toEqual(['members', 'pendingMembers', 'invitations']);
    expect(tabs('posts')).toEqual(['posts', 'segments']);
    expect(tabs('sponsorship')).toEqual(['packages', 'sales', 'salesRefunds']);
    expect(tabs('finance')).toEqual(['payments', 'payouts', 'invoices', 'legalParties']);
    expect(nav.footer[0]?.tabs.map((t) => t.key)).toEqual(['clubProfile', 'audit']);
    // Sekme = var olan rota (rota değişmez); öğenin adresi ilk sekmesi.
    const members = nav.items.find((i) => i.key === 'members');
    expect(members?.href).toBe(paths.members);
    expect(members?.tabs.map((t) => t.href)).toEqual([
      paths.members,
      `${paths.members}?durum=pending`,
      paths.invitations,
    ]);
    expect(nav.items.find((i) => i.key === 'events')?.tabs[1]?.href).toBe(
      `/kulup/${ORG}/etkinlik-onerileri`,
    );
    expect(nav.items.find((i) => i.key === 'sponsorship')?.tabs.map((t) => t.href)).toEqual([
      paths.offerings,
      paths.sales,
      paths.salesRefundRequests,
    ]);

    expect(orgNav('club', 'member', paths, { commerce: true })).toEqual({
      items: [{ key: 'home', icon: 'house', href: paths.home, exact: true, tabs: [] }],
      footer: [],
    });
  });

  it('ticaret kapalı kulüpte menü 5 öğe + Ayarlar (Q-91); paket oluşturma ⌘K eyleminde kalır', () => {
    const paths = orgPanelPaths('club', ORG);
    const nav = orgNav('club', 'club_admin', paths, { commerce: false });
    expect(nav.items.map((i) => i.key)).toEqual(['home', 'events', 'results', 'members', 'posts']);
    expect(nav.footer.map((i) => i.key)).toEqual(['settings']);
    expect(orgNavActions('club', 'club_admin', paths)).toEqual([
      { key: 'newEvent', href: paths.newEvent },
      { key: 'newPost', href: paths.newPost },
      { key: 'newOffering', href: paths.newOffering },
    ]);
    expect(orgNavActions('club', 'member', paths)).toEqual([]);
  });

  it('kurumlar arası yazışma (WEB-189): açıkken Talepler (ticaretten bağımsız) ve Mesajlar › Kulüpler; kapalıyken ikisi de yok', () => {
    const nav = (kind: 'club' | 'university' | 'company', role: string, inquiries?: boolean) =>
      orgNav(kind, role, orgPanelPaths(kind, ORG), {
        commerce: false,
        ...(inquiries === undefined ? {} : { inquiries }),
      }).items;
    for (const [kind, role] of [
      ['club', 'club_admin'],
      ['university', 'university_rep'],
      ['university', 'career_staff'],
    ] as const) {
      expect(nav(kind, role, true).find((i) => i.key === 'inquiries')).toEqual({
        key: 'inquiries',
        icon: 'inbox',
        href: `${orgPanelPaths(kind, ORG).home}/talepler`,
        tabs: [],
      });
      expect(nav(kind, role, false).some((i) => i.key === 'inquiries')).toBe(false);
      expect(nav(kind, role)).toEqual(nav(kind, role, false));
    }
    expect(nav('club', 'member', true).map((i) => i.key)).toEqual(['home']);

    const home = `/sirket/${ORG}/konusmalar`;
    const messages = (inquiries?: boolean) =>
      nav('company', 'recruiter', inquiries).find((i) => i.key === 'messages');
    expect(messages(true)).toEqual({
      key: 'messages',
      icon: 'messages',
      href: home,
      tabs: [
        { key: 'conversations', href: home, split: true },
        { key: 'clubInquiries', href: `${home}/kulupler`, split: true },
      ],
    });
    expect(messages(false)).toEqual({ key: 'messages', icon: 'messages', href: home, tabs: [] });
  });

  it('şirket menüsü: Etkinlikler Ana sayfa’nın altında, Takvim ve İzlenenler sekmeleri; işe alım da görür (WEB-186, WEB-187)', () => {
    const paths = orgPanelPaths('company', ORG);
    for (const role of ['company_admin', 'recruiter']) {
      const items = orgNav('company', role, paths, { commerce: true }).items;
      expect(items.map((i) => i.key).slice(0, 2)).toEqual(['home', 'events']);
      expect(items[1]).toEqual({
        key: 'events',
        icon: 'calendar',
        href: `/sirket/${ORG}/etkinlikler`,
        tabs: [
          { key: 'companyCalendar', href: `/sirket/${ORG}/etkinlikler` },
          { key: 'pipeline', href: `/sirket/${ORG}/etkinlikler/takip` },
        ],
      });
    }
  });

  it('şirket sepeti menüde ve sekmelerde yok, Sponsorluk öğesinin sayfasıdır (WEB-142)', () => {
    const paths = orgPanelPaths('company', ORG);
    const items = orgNav('company', 'company_admin', paths, { commerce: true }).items;
    const sponsorship = items.find((i) => i.key === 'sponsorship');
    expect(sponsorship?.pages).toEqual([{ key: 'cart', href: paths.company.cart }]);
    expect(sponsorship?.tabs.map((t) => t.key)).not.toContain('cart');
    // İşe alım rolü Sponsorluk'u görmez; sepet de onunla gider.
    expect(
      orgNav('company', 'recruiter', paths, { commerce: true }).items.some((i) => i.pages),
    ).toBe(false);
  });

  it('ticaret açık mı: paket ya da alacaklı varsa açık; okunamayan liste kapatmaz', () => {
    expect(commerceOpen([], [])).toBe(false);
    expect(commerceOpen([{}], [])).toBe(true);
    expect(commerceOpen([], [{}])).toBe(true);
    expect(commerceOpen(undefined, [])).toBe(true);
    expect(commerceOpen([], undefined)).toBe(true);
  });

  it('seçici: tek kurumda (ve liste tamsa) doğrudan panele', () => {
    expect(soleOrg([{ orgId: 'a' }], false)).toEqual({ orgId: 'a' });
    expect(soleOrg([{ orgId: 'a' }], true)).toBeUndefined();
    expect(soleOrg([{ orgId: 'a' }, { orgId: 'b' }], false)).toBeUndefined();
    expect(soleOrg([], false)).toBeUndefined();
  });

  it('tehlikeli bölge: devir yalnız şirkette; kulüpte kapatma yalnız platform yöneticisine', () => {
    expect(dangerActions('club', 'club_admin', false)).toEqual({ transfer: false, close: false });
    expect(dangerActions('club', undefined, true)).toEqual({ transfer: false, close: true });
    expect(dangerActions('company', 'company_owner', false)).toEqual({
      transfer: true,
      close: true,
    });
    expect(dangerActions('company', 'company_admin', false)).toEqual({
      transfer: false,
      close: false,
    });
  });

  it('üye satırı eylemleri: kart yalnız kulüpte; rol/çıkarma 03 §5.2 rollerine', () => {
    const as = (role: string | undefined, platformAdmin = false) => ({ role, platformAdmin });
    expect(memberActions('club', as('club_admin'), 'member')).toEqual({
      card: true,
      roles: ['club_admin'],
      remove: true,
    });
    expect(memberActions('club', as('member'), 'member')).toEqual({
      card: true,
      roles: [],
      remove: false,
    });
    // Üniversitede rol değişikliği yalnız platform yöneticisi (k5); çıkarma temsilci (k-cs).
    expect(memberActions('university', as('university_rep'), 'career_staff')).toEqual({
      card: false,
      roles: [],
      remove: true,
    });
    expect(memberActions('university', as('career_staff'), 'career_staff').remove).toBe(false);
    expect(memberActions('university', as(undefined, true), 'career_staff').roles).toEqual([
      'university_rep',
    ]);
    // Şirkette işe alımcı yönetmez; sahip satırı bu listeden değişmez/çıkarılmaz (k5, k6).
    expect(memberActions('company', as('recruiter'), 'recruiter')).toEqual({
      card: false,
      roles: [],
      remove: false,
    });
    expect(memberActions('company', as('company_owner'), 'recruiter').roles).toEqual([
      'company_admin',
    ]);
    expect(memberActions('company', as('company_admin'), 'company_owner')).toEqual({
      card: false,
      roles: [],
      remove: false,
    });
    // Rol bilinmiyorsa (üye değil) her şey gösterilir; karar Go'nun.
    expect(memberActions('university', as(undefined), 'university_rep')).toEqual({
      card: false,
      roles: ['career_staff'],
      remove: true,
    });
  });

  it('kulüpte atanabilen roller: üye ve kulüp yöneticisi', () => {
    expect(ASSIGNABLE_ROLES.club).toEqual(['member', 'club_admin']);
  });

  it('org seçici: türdeki etkin yönetim üyelikleri, ada göre', () => {
    const m = (name: string, kind: string, role: string, status = 'active'): MyMembershipDTO =>
      ({
        membership_id: name,
        org: { org_id: `id-${name}`, kind, name },
        role,
        status,
      }) as MyMembershipDTO;
    expect(
      managedOrgs(
        [
          m('Zeta', 'club', 'club_admin'),
          m('Alfa', 'club', 'club_admin'),
          m('Üye', 'club', 'member'),
          m('Bekleyen', 'club', 'club_admin', 'pending'),
          m('Şirket', 'company', 'company_admin'),
        ],
        'club',
      ).map((o) => o.name),
    ).toEqual(['Alfa', 'Zeta']);
  });

  it('managedOrgs: kulüpte üniversitenin kısa adı (yoksa adı) ayırıcı; aynı adlar üniversiteye göre (WEB-178 K12)', () => {
    const club = (id: string, university?: { name: string; short_name?: string }) =>
      ({
        membership_id: id,
        org: {
          org_id: id,
          kind: 'club',
          name: 'Robotik Kulübü',
          ...(university ? { university: { university_id: `u-${id}`, ...university } } : {}),
        },
        role: 'club_admin',
        status: 'active',
      }) as MyMembershipDTO;
    expect(
      managedOrgs(
        [
          club('a', { name: 'Orta Doğu Teknik Üniversitesi', short_name: 'ODTÜ' }),
          club('b', { name: 'Ege Üniversitesi' }),
          club('c'),
        ],
        'club',
      ),
    ).toEqual([
      { orgId: 'c', name: 'Robotik Kulübü', role: 'club_admin' },
      { orgId: 'b', name: 'Robotik Kulübü', role: 'club_admin', university: 'Ege Üniversitesi' },
      { orgId: 'a', name: 'Robotik Kulübü', role: 'club_admin', university: 'ODTÜ' },
    ]);
  });
});

describe('liste süzgeçleri', () => {
  it('yalnız izinli değer; dizi ilk değer', () => {
    expect(enumParam({ durum: 'pending' }, 'durum', ['pending', 'active'])).toBe('pending');
    expect(enumParam({ durum: ['active', 'x'] }, 'durum', ['pending', 'active'])).toBe('active');
    expect(enumParam({ durum: 'drop table' }, 'durum', ['pending'])).toBeUndefined();
    expect(enumParam({}, 'durum', ['pending'])).toBeUndefined();
  });

  it('kimlik süzgeci (BE-199 etkinlik): yalnız UUID; biçimsiz değer Go’ya gitmez', () => {
    const id = '0192f0a4-1111-7000-8000-000000000001';
    expect(idParam({ etkinlik: id }, 'etkinlik')).toBe(id);
    expect(idParam({ etkinlik: [id, 'x'] }, 'etkinlik')).toBe(id);
    expect(idParam({ etkinlik: 'robot-yarismasi' }, 'etkinlik')).toBeUndefined();
    expect(idParam({ etkinlik: id.toUpperCase() }, 'etkinlik')).toBeUndefined();
    expect(idParam({}, 'etkinlik')).toBeUndefined();
  });

  it('süzgeç bağlantısı diğerlerini korur, boş değeri düşürür', () => {
    expect(filterQuery({ durum: 'pending', rol: 'member' }, 'durum', undefined)).toEqual({
      rol: 'member',
    });
    expect(filterQuery({ durum: undefined }, 'rol', 'club_admin')).toEqual({ rol: 'club_admin' });
  });
});
