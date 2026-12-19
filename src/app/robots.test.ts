import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));

const { default: robots } = await import('./robots');
const { resetServerEnvForTests } = await import('@/lib/env');

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

type Rule = { allow: boolean; pattern: string };

/** RFC 9309 eşlemesi: `*` joker, `$` son; en uzun eşleşen kural kazanır, eşitlikte allow (§2.2.2). */
function allowed(rules: Rule[], path: string): boolean {
  let best: Rule | undefined;
  for (const rule of rules) {
    const anchored = rule.pattern.endsWith('$');
    const body = anchored ? rule.pattern.slice(0, -1) : rule.pattern;
    const source = body.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    if (!new RegExp(`^${source}${anchored ? '$' : ''}`).test(path)) continue;
    if (
      !best ||
      rule.pattern.length > best.pattern.length ||
      (rule.pattern.length === best.pattern.length && rule.allow)
    ) {
      best = rule;
    }
  }
  return best?.allow ?? true;
}

async function productionRules(): Promise<Rule[]> {
  vi.stubEnv('KORO_NOINDEX', 'false');
  const result = await robots();
  const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;
  if (!rule) throw new Error('robots kuralı yok');
  const list = (value: string | string[] | undefined) =>
    value === undefined ? [] : Array.isArray(value) ? value : [value];
  return [
    ...list(rule.allow).map((pattern) => ({ allow: true, pattern })),
    ...list(rule.disallow).map((pattern) => ({ allow: false, pattern })),
  ];
}

describe('robots.txt', () => {
  it('public sayfalar, adı korumalı yolla başlasa da taranır (WEB-082: /kulup ≠ /kulupler)', async () => {
    const rules = await productionRules();
    for (const prefix of ['', '/en']) {
      for (const path of [
        '/',
        '/kulupler',
        '/kulupler/e2e-kulup',
        '/kulupler/e2e-kulup/duyurular',
        '/sirketler',
        '/sirketler/acme',
        '/universiteler',
        '/universiteler/odtu',
        '/etkinlikler',
        '/etkinlikler/0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c04-bahar-kariyer-gunu',
        '/etkinlikler/toplanan/0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c04',
        '/gonderiler/0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c04',
      ]) {
        expect(allowed(rules, `${prefix}${path}`), `${prefix}${path}`).toBe(true);
      }
    }
  });

  it('korumalı gruplar, kimlik sayfaları ve abonelikten çıkma kapalı (yolun kendisi ve alt ağacı)', async () => {
    const rules = await productionRules();
    for (const prefix of ['', '/en']) {
      for (const path of [
        '/kulup',
        '/kulup/0190a000-0000-7000-8000-000000000001/uyeler',
        '/sirket',
        '/sirket/0190a000-0000-7000-8000-000000000001',
        '/universite/0190a000-0000-7000-8000-000000000001',
        '/admin',
        '/admin/kullanicilar',
        '/panel',
        '/ayarlar/guvenlik',
        '/etkinliklerim',
        '/biletler',
        '/giris',
        '/auth/verify-email',
        '/abonelikten-cik/abc',
        '/instagram-baglantisi',
        '/instagram-veri-silme',
      ]) {
        expect(allowed(rules, `${prefix}${path}`), `${prefix}${path}`).toBe(false);
      }
    }
  });

  it('KORO_NOINDEX=true → bütün site kapalı', async () => {
    vi.stubEnv('KORO_NOINDEX', 'true');
    expect(await robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });
});
