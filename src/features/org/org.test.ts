import { describe, expect, it } from 'vitest';

import type { MyMembershipDTO } from '@/lib/api/generated/model';
import { isPanelKind, isProtectedPath, ORG_PANEL_PATHS, orgPanelPaths } from '@/lib/routes';

import { enumParam, filterQuery, idParam } from './list';
import { orgNavItems } from './nav';
import {
  ASSIGNABLE_ROLES,
  dangerActions,
  managedOrgs,
  memberActions,
  roleHint,
  showsManagement,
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

  it('gezinme türe göre; yönetici olmayan üyeye yalnız genel bakış', () => {
    const paths = orgPanelPaths('club', ORG);
    expect(orgNavItems('club', 'club_admin', paths).map((i) => i.key)).toEqual([
      'overview',
      'profile',
      'members',
      'invitations',
      'events',
      'importedEvents',
      'posts',
      'dispatches',
      'segments',
      'offerings',
      'sales',
      'payments',
      'invoices',
      'legalParties',
      'audit',
    ]);
    expect(orgNavItems('club', 'member', paths)).toEqual([{ key: 'overview', href: paths.home }]);
    // Şirket gezinmesi (WEB-013) `features/company/company.test.ts`'te.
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
