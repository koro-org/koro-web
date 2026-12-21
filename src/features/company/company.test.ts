import { describe, expect, it } from 'vitest';

import { isAnonId } from '@/features/discovery/anon-id';
import { orgNav, orgNavActions } from '@/features/org/nav';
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
    expect(p.student(ID)).toBe(`/sirket/${ORG}/kesif/erisim-verenler/${ID}`);
    expect(p.contactRequest(ID)).toBe(`/sirket/${ORG}/kesif/iletisim-talepleri/${ID}`);
    // Konuşmalar (WEB-047).
    expect(p.conversations).toBe(`/sirket/${ORG}/konusmalar`);
    expect(p.conversation(ID)).toBe(`/sirket/${ORG}/konusmalar/${ID}`);
    // İade talepleri (WEB-024): siparişin talep sayfası, şirketin talepleri.
    expect(p.orderRefund(ID)).toBe(`/sirket/${ORG}/iade-talepleri?siparis=${ID}`);
    expect(p.refundRequests).toBe(`/sirket/${ORG}/iade-talepleri`);
    expect(p.refundRequest(ID)).toBe(`/sirket/${ORG}/iade-talepleri/${ID}`);
  });
});

describe('şirket gezinmesi ve ipuçları', () => {
  it('şirket menüsü (Q-99, prototip P2; WEB-186 Etkinlikler): 8 öğe + Ayarlar; işe alım Sponsorluk, Finans, davetler ve denetim kaydını görmez; rolsüz üyeye yalnız Ana sayfa', () => {
    const paths = orgPanelPaths('company', ORG);
    const p = paths.company;
    // Alıcı şirkette ticaret ipucu kullanılmaz (Sponsorluk ve Finans her zaman).
    const nav = orgNav('company', 'company_admin', paths, { commerce: false });
    expect(nav.items.map((i) => i.key)).toEqual([
      'home',
      'events',
      'results',
      'sponsorship',
      'posts',
      'discovery',
      'messages',
      'finance',
    ]);
    const item = (key: string) => nav.items.find((i) => i.key === key);
    expect(item('sponsorship')?.tabs.map((t) => t.href)).toEqual([
      paths.offerings,
      p.orders,
      p.entitlements,
      p.refundRequests,
    ]);
    expect(item('results')).toEqual({
      key: 'results',
      icon: 'chartColumn',
      href: paths.results,
      tabs: [],
    });
    // koro-design v1.2 (WEB-166): Duyurular yalnız Gönderiler · Kitleler ("Duyuru yaz" başlık düğmesi ve ⌘K eylemi,
    // Gönderimler sayfası kalktı); şirkete özel sekme anahtarı, kulübün "posts" sekmesi değişmez.
    expect(item('posts')?.tabs.map((t) => [t.key, t.href])).toEqual([
      ['companyPosts', paths.posts],
      ['segments', paths.segments],
    ]);
    // Keşif: Profiller · İletişim talepleri · Erişim verenler.
    expect(item('discovery')?.tabs.map((t) => [t.key, t.href])).toEqual([
      ['discovery', p.discovery],
      ['contactRequests', p.contactRequests],
      ['students', p.students],
    ]);
    expect(orgNavActions('company', 'company_admin', paths)).toEqual([
      { key: 'newPost', href: paths.newPost },
    ]);
    // Sekme sayfaları öğenin yolunun altında (WEB-113 rota haritası); gönderim ayrıntısı listenin çekmecesi (WEB-196).
    expect(paths.dispatch('d')).toBe(`/sirket/${ORG}/duyurular?gonderim=d`);
    expect(paths.segments).toBe(`/sirket/${ORG}/duyurular/kitleler`);
    expect(paths.results).toBe(`/sirket/${ORG}/sonuclar`);
    // Tek sekmeli öğe: şerit yok, adres sayfanın kendisi.
    expect(item('messages')).toEqual({
      key: 'messages',
      icon: 'messages',
      href: p.conversations,
      tabs: [],
    });
    expect(item('finance')?.tabs.map((t) => t.href)).toEqual([paths.invoices, paths.legalParties]);
    // Sepet menü öğesi ya da sekme değil (üst çubukta simge); Sponsorluk'un sayfası olarak konumda görünür (WEB-142).
    expect(nav.items.flatMap((i) => [i.href, ...i.tabs.map((t) => t.href)])).not.toContain(p.cart);
    expect(item('sponsorship')?.pages).toEqual([{ key: 'cart', href: p.cart }]);
    expect(nav.footer[0]?.tabs.map((t) => t.key)).toEqual([
      'companyProfile',
      'team',
      'invitations',
      'audit',
    ]);
    const recruiter = orgNav('company', 'recruiter', paths, { commerce: true });
    // Davetler yalnız yöneticide (koro-design `ayarlar.html`, WEB-114).
    expect(recruiter.footer[0]?.tabs.map((t) => t.key)).toEqual(['companyProfile', 'team']);
    expect(recruiter.items.map((i) => i.key)).toEqual([
      'home',
      'events',
      'results',
      'posts',
      'discovery',
      'messages',
    ]);
    expect(orgNav('company', 'member', paths, { commerce: true }).items.map((i) => i.key)).toEqual([
      'home',
    ]);
  });

  it('askıda yalnız öğrenci verisi olan bölümler işaretlenir, rolün bağlantıları değişmez', () => {
    const paths = orgPanelPaths('company', ORG);
    for (const role of ['company_owner', 'company_admin', 'recruiter']) {
      const active = orgNav('company', role, paths, { commerce: true });
      const suspended = orgNav('company', role, paths, { commerce: true, suspended: true });
      expect(active.items.some((item) => item.suspended)).toBe(false);
      expect(suspended.items.filter((item) => item.suspended).map((item) => item.key)).toEqual([
        'discovery',
        'messages',
      ]);
      expect(suspended.items.map((item) => item.href)).toEqual(
        active.items.map((item) => item.href),
      );
      expect(suspended.footer).toEqual(active.footer);
    }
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
