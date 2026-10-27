// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Sepetin sekme deposu (Q-30, WEB-028): yazılan kaydın şeması sabit (tutar/kişisel alan yazılamaz), yenilemeden sonra
 * geri gelir, şirket değişince ve çıkışta silinir, depo yoksa bellekte çalışır. Her test modülü yeniden yükler (sayfa
 * yenilemesinin eşi: bellek boş, `sessionStorage` dolu). Kayıt kullanıcıya bağlı (WEB-030).
 */
const ORG = '0190a000-0000-7000-8000-00000000c001';
const OTHER = '0190a000-0000-7000-8000-00000000c002';
const OFFERING = '0190a000-0000-7000-8000-0000000000f1';
const USER = '0190a000-0000-7000-8000-0000000000a1';
const OTHER_USER = '0190a000-0000-7000-8000-0000000000a2';
const OWNER = { orgId: ORG, userId: USER };
const OTHER_ORG = { orgId: OTHER, userId: USER };
const KEY = `koro.cart.v1.${ORG}`;

async function freshStore() {
  vi.resetModules();
  return (await import('./store')).cartStore;
}

const stored = (key = KEY) => {
  const raw = window.sessionStorage.getItem(key);
  return raw === null ? null : (JSON.parse(raw) as Record<string, unknown>);
};

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe('cartStore sessionStorage', () => {
  it('kaydın şeması sabit: user_id + satırda yalnız offering_id, quantity, title; denemede yalnız key, body', async () => {
    const store = await freshStore();
    store.put(OWNER, { offeringId: OFFERING, quantity: '2', title: 'Kariyer günü standı' });
    const record = stored()!;
    expect(Object.keys(record).sort()).toEqual(['lines', 'user_id']);
    expect(record.user_id).toBe(USER);
    expect(record.lines).toEqual([
      { offering_id: OFFERING, quantity: '2', title: 'Kariyer günü standı' },
    ]);
    for (const line of record.lines as object[]) {
      expect(Object.keys(line).sort()).toEqual(['offering_id', 'quantity', 'title']);
    }

    store.idempotency(OWNER).save({ key: 'key-1-abcdef', body: '{"lines":[]}' });
    const withAttempt = stored()!;
    expect(Object.keys(withAttempt).sort()).toEqual(['attempt', 'lines', 'user_id']);
    expect(Object.keys(withAttempt.attempt as object).sort()).toEqual(['body', 'key']);
    expect(JSON.stringify(withAttempt)).not.toMatch(/amount|price|email|iban|name/i);
  });

  it('yenilemeden sonra sepet ve denemenin anahtarı geri gelir', async () => {
    const first = await freshStore();
    first.put(OWNER, { offeringId: OFFERING, quantity: '3', title: 'Stant' });
    first.idempotency(OWNER).save({ key: 'key-1-abcdef', body: '{"x":1}' });

    const second = await freshStore();
    expect(second.read(OWNER).lines).toEqual([
      { offeringId: OFFERING, quantity: '3', title: 'Stant' },
    ]);
    expect(second.idempotency(OWNER).load()).toEqual({ key: 'key-1-abcdef', body: '{"x":1}' });
  });

  it('boşalan sepet kaydı ve anahtarı siler; boş sepete anahtar yazılmaz', async () => {
    const store = await freshStore();
    store.put(OWNER, { offeringId: OFFERING, quantity: '1', title: 'Stant' });
    store.idempotency(OWNER).save({ key: 'key-1-abcdef', body: '{}' });
    store.clear(OWNER);
    expect(stored()).toBeNull();
    store.idempotency(OWNER).save({ key: 'key-2-abcdef', body: '{}' });
    expect(stored()).toBeNull();
    expect(store.idempotency(OWNER).load()).toBeUndefined();
  });

  it('şemaya uymayan kayıt (fazla alan, tutar) okunmaz ve silinir', async () => {
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({
        user_id: USER,
        lines: [{ offering_id: OFFERING, quantity: '1', title: 'Stant', unit_price_amount: 100 }],
      }),
    );
    let store = await freshStore();
    expect(store.read(OWNER).lines).toEqual([]);
    expect(stored()).toBeNull();

    // Kullanıcısız (WEB-030 öncesi) kayıt da geçersiz.
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({ lines: [{ offering_id: OFFERING, quantity: '1', title: 'Stant' }] }),
    );
    store = await freshStore();
    expect(store.read(OWNER).lines).toEqual([]);
    expect(stored()).toBeNull();

    window.sessionStorage.setItem(KEY, '{bozuk');
    store = await freshStore();
    expect(store.read(OWNER).lines).toEqual([]);
    expect(stored()).toBeNull();
  });

  it('aynı kullanıcı yeniden girince (yenileme ya da oturum yenilendi) sepet kalır', async () => {
    const first = await freshStore();
    first.put(OWNER, { offeringId: OFFERING, quantity: '2', title: 'Stant' });
    first.idempotency(OWNER).save({ key: 'key-1-abcdef', body: '{"x":1}' });
    // Aynı modülde aynı kullanıcı (oturum düştü, yeniden girdi; sayfa yenilenmedi).
    first.activate(OWNER);
    expect(first.read(OWNER).lines).toHaveLength(1);

    const second = await freshStore();
    second.activate(OWNER);
    expect(second.read(OWNER).lines).toEqual([
      { offeringId: OFFERING, quantity: '2', title: 'Stant' },
    ]);
    expect(second.idempotency(OWNER).load()).toEqual({ key: 'key-1-abcdef', body: '{"x":1}' });
  });

  it('başka kullanıcı aynı sekmede girince önceki kullanıcının sepeti (bellek + depo) silinir', async () => {
    const other = { orgId: ORG, userId: OTHER_USER };
    // Bellekte: oturum düştü, aynı sekmede başkası girdi (sayfa yenilenmedi).
    let store = await freshStore();
    store.put(OWNER, { offeringId: OFFERING, quantity: '1', title: 'Stant' });
    store.idempotency(OWNER).save({ key: 'key-1-abcdef', body: '{}' });
    expect(store.read(other).lines).toEqual([]);
    expect(store.idempotency(other).load()).toBeUndefined();
    expect(stored()).toBeNull();

    // Depoda: yenilemeden sonra başka kullanıcı.
    store.put(OWNER, { offeringId: OFFERING, quantity: '1', title: 'Stant' });
    expect(stored()).not.toBeNull();
    store = await freshStore();
    store.activate(other);
    expect(store.read(other).lines).toEqual([]);
    expect(stored()).toBeNull();

    // Yeni kullanıcının sepeti kendi kimliğiyle yazılır; eski kullanıcı onu görmez.
    store.put(other, { offeringId: OFFERING, quantity: '4', title: 'Stant' });
    expect(stored()!.user_id).toBe(OTHER_USER);
    expect(store.read(OWNER).lines).toEqual([]);
  });

  it('başka şirkete geçince öteki şirketlerin sepeti silinir', async () => {
    const store = await freshStore();
    store.put(OWNER, { offeringId: OFFERING, quantity: '1', title: 'Stant' });
    window.sessionStorage.setItem('baska.anahtar', 'kalir');
    store.activate(OTHER_ORG);
    expect(store.read(OWNER).lines).toEqual([]);
    expect(stored()).toBeNull();
    expect(window.sessionStorage.getItem('baska.anahtar')).toBe('kalir');

    // Aynı şirkette kalınca sepet korunur.
    store.put(OTHER_ORG, { offeringId: OFFERING, quantity: '1', title: 'Stant' });
    store.activate(OTHER_ORG);
    expect(store.read(OTHER_ORG).lines).toHaveLength(1);
  });

  it('çıkış (clearAll) bütün sepetleri siler, başka anahtarlara dokunmaz', async () => {
    const store = await freshStore();
    store.put(OWNER, { offeringId: OFFERING, quantity: '1', title: 'Stant' });
    window.sessionStorage.setItem(`koro.cart.v1.${OTHER}`, '{}');
    window.sessionStorage.setItem('baska.anahtar', 'kalir');
    store.clearAll();
    expect(store.read(OWNER).lines).toEqual([]);
    expect(stored()).toBeNull();
    expect(stored(`koro.cart.v1.${OTHER}`)).toBeNull();
    expect(window.sessionStorage.getItem('baska.anahtar')).toBe('kalir');
  });

  it('depo hata verirse sepet bellekte çalışır', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const store = await freshStore();
    expect(store.put(OWNER, { offeringId: OFFERING, quantity: '1', title: 'Stant' })).toBe(true);
    expect(store.read(OWNER).lines).toHaveLength(1);
    store.clearAll();
    expect(store.read(OWNER).lines).toEqual([]);
  });
});
