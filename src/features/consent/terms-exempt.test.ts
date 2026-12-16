import { describe, expect, it } from 'vitest';

import { isTermsExemptPath, termsExemptHref, termsExemptSection } from './terms-exempt';

const ORG = '0192f0a4-0000-7000-8000-0000000000a1';
const C = '0192f0a4-0000-7000-8000-0000000000c1';

describe('koşul kapısı muafiyeti (T-404, BE-162b)', () => {
  it('yalnız konuşma listesi ve konuşma ekranları muaf (öğrenci + şirket)', () => {
    for (const path of [
      '/mesajlar/konusmalar',
      `/mesajlar/konusmalar/${C}`,
      `/sirket/${ORG}/konusmalar`,
      `/sirket/${ORG}/konusmalar/${C}`,
    ]) {
      expect(isTermsExemptPath(path), path).toBe(true);
    }
    for (const path of [
      '/mesajlar',
      `/mesajlar/${C}`,
      '/mesajlar/konusmalar/x',
      `/mesajlar/konusmalar/${C}/ek`,
      `/sirket/${ORG}`,
      `/sirket/${ORG}/kesif/iletisim-talepleri`,
      `/sirket/yeni/konusmalar`,
      `/kulup/${ORG}/konusmalar`,
      '/panel',
      '/admin',
    ]) {
      expect(isTermsExemptPath(path), path).toBe(false);
    }
  });

  it('kabul ekranındaki bağlantı alana göre: şirket paneli o şirketin konuşmaları, yönetimde yok', () => {
    expect(termsExemptHref(`/sirket/${ORG}/siparisler`)).toBe(`/sirket/${ORG}/konusmalar`);
    expect(termsExemptHref('/panel')).toBe('/mesajlar/konusmalar');
    expect(termsExemptHref(`/kulup/${ORG}`)).toBe('/mesajlar/konusmalar');
    expect(termsExemptHref('/admin/moderasyon')).toBeUndefined();
    expect(termsExemptHref('/sirket/yeni')).toBeUndefined();
  });

  it('kabul ekranının altında açık bölüm yalnız güvenlik ayarlarında: telefon/SMS (WEB-067, BE-178)', () => {
    expect(termsExemptSection('/ayarlar/guvenlik')).toBe('securityPhone');
    for (const path of [
      '/ayarlar',
      '/ayarlar/guvenlik/x',
      '/ayarlar/hesap',
      '/panel',
      `/sirket/${ORG}`,
    ]) {
      expect(termsExemptSection(path), path).toBeUndefined();
    }
    // Sayfanın kendisi muaf değil: MFA, oturumlar, güvenlik olayları kabul ekranının arkasında kalır.
    expect(isTermsExemptPath('/ayarlar/guvenlik')).toBe(false);
  });
});
