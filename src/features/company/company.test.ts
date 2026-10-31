import { describe, expect, it } from 'vitest';

import { isAnonId } from '@/features/discovery/anon-id';
import { orgNavItems } from '@/features/org/nav';
import { textParam } from '@/features/purchases/params';
import { COMPANY_CREATE_PATH, isProtectedPath, orgPanelPaths, safeNextPath } from '@/lib/routes';

import { companyAdminHint } from './roles';

const ORG = '0190a000-0000-7000-8000-00000000c001';
const ID = '0190a000-0000-7000-8000-0000000000d1';

describe('şirket paneli yolları', () => {
  it('alt sayfalar tek ağaçtan; teklif/fatura/yasal yolları ticaret ağacıyla ortak; kişisel veri yok', () => {
    const paths = orgPanelPaths('company', ORG);
    const p = paths.company;
    expect(paths.offering(ID)).toBe(`/sirket/${ORG}/teklifler/${ID}`);
    expect(paths.legalParty(ID)).toBe(`/sirket/${ORG}/yasal/${ID}`);
    expect(paths.invoice(ID)).toBe(`/sirket/${ORG}/faturalar/${ID}`);
    expect(p.cart).toBe(`/sirket/${ORG}/sepet`);
    expect(p.orderPayment(ID)).toBe(`/sirket/${ORG}/siparisler/${ID}/odeme`);
    expect(p.usages).toBe(`/sirket/${ORG}/haklar/kullanim`);
    expect(p.discoveryProfile('abcdefgh234567ab')).toBe(`/sirket/${ORG}/kesif/abcdefgh234567ab`);
    expect(p.student(ID)).toBe(`/sirket/${ORG}/ogrenciler/${ID}`);
    expect(p.contactRequest(ID)).toBe(`/sirket/${ORG}/iletisim-talepleri/${ID}`);
    // Konuşmalar (WEB-047).
    expect(p.conversations).toBe(`/sirket/${ORG}/konusmalar`);
    expect(p.conversation(ID)).toBe(`/sirket/${ORG}/konusmalar/${ID}`);
    // İade talepleri (WEB-024): siparişin talep sayfası, şirketin talepleri.
    expect(p.orderRefund(ID)).toBe(`/sirket/${ORG}/siparisler/${ID}/iade`);
    expect(p.refundRequests).toBe(`/sirket/${ORG}/iade-talepleri`);
    expect(p.refundRequest(ID)).toBe(`/sirket/${ORG}/iade-talepleri/${ID}`);
  });
});

describe('şirket gezinmesi ve ipuçları', () => {
  it('yönetim rolünde bütün bölümler; rolsüz üyeye yalnız genel bakış', () => {
    const paths = orgPanelPaths('company', ORG);
    expect(orgNavItems('company', 'recruiter', paths).map((i) => i.key)).toEqual([
      'overview',
      'profile',
      'members',
      'invitations',
      'offerings',
      'orders',
      'refundRequests',
      'entitlements',
      'invoices',
      'legalParties',
      'discovery',
      'students',
      'contactRequests',
      'conversations',
      'segments',
      'posts',
      'dispatches',
    ]);
    // Sepet (WEB-023) ve denetim kaydı yalnız şirket yöneticisi/sahibi ipucunda (işe alım satın alamaz, denetimi
    // göremez).
    expect(
      orgNavItems('company', 'company_admin', paths)
        .map((i) => i.key)
        .slice(4, 7),
    ).toEqual(['offerings', 'cart', 'orders']);
    expect(orgNavItems('company', undefined, paths).find((i) => i.key === 'cart')?.href).toBe(
      `/sirket/${ORG}/sepet`,
    );
    expect(orgNavItems('company', 'company_admin', paths).at(-1)).toEqual({
      key: 'audit',
      href: `/sirket/${ORG}/denetim`,
    });
    expect(orgNavItems('company', 'member', paths)).toEqual([
      { key: 'overview', href: paths.home },
    ]);
    expect(
      orgNavItems('company', 'company_owner', paths).find((i) => i.key === 'discovery')?.href,
    ).toBe(`/sirket/${ORG}/kesif`);
  });

  it('satın alma/fatura bilgisi düğmeleri yalnız şirket yöneticisi ipucunda (rol bilinmiyorsa Go karar verir)', () => {
    expect(companyAdminHint('company_owner')).toBe(true);
    expect(companyAdminHint('company_admin')).toBe(true);
    expect(companyAdminHint('recruiter')).toBe(false);
    expect(companyAdminHint(undefined)).toBe(true);
  });
});

describe('yol ve sorgu parametreleri', () => {
  it('takma ad biçimi Go ile aynı (16 karakter base32 küçük harf)', () => {
    expect(isAnonId('abcdefgh234567ab')).toBe(true);
    expect(isAnonId('ABCDEFGH234567AB')).toBe(false);
    expect(isAnonId('abcdefgh2345678a')).toBe(false);
    expect(isAnonId('abc')).toBe(false);
    expect(isAnonId('../../me/profile')).toBe(false);
  });

  it('arama metni kırpılır ve sözleşme sınırında kesilir; boşsa yok', () => {
    expect(textParam({ ara: '  stant ' }, 'ara', 100)).toBe('stant');
    expect(textParam({ ara: ['a', 'b'] }, 'ara', 100)).toBe('a');
    expect(textParam({ ara: '   ' }, 'ara', 100)).toBeUndefined();
    expect(textParam({ ara: 'x'.repeat(150) }, 'ara', 100)).toHaveLength(100);
  });
});

describe('şirket kaydı yolu (WEB-036)', () => {
  it('oturum ister; yeni şirketin paneli girişten sonra dönüş hedefi olabilir; org kimliğiyle çakışmaz', () => {
    expect(COMPANY_CREATE_PATH).toBe('/sirket/yeni');
    expect(isProtectedPath(COMPANY_CREATE_PATH)).toBe(true);
    const home = orgPanelPaths('company', ORG).home;
    expect(safeNextPath(home)).toBe(home);
    expect(home).not.toBe(COMPANY_CREATE_PATH);
  });
});
