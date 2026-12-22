import { describe, expect, it } from 'vitest';

import { eduBirthDate, withBirthDate } from './birth-date';
import { isBirthDateExemptPath } from './birth-date-exempt';

describe('doğum tarihi istemi (BE-202, WEB-088)', () => {
  it('yalnız kişisel veri başvuruları ve izinler istemden muaf', () => {
    for (const path of [
      '/ayarlar/kvkk',
      '/ayarlar/kvkk/0192f0a4-0000-7000-8000-0000000000d1',
      '/ayarlar/gizlilik',
    ]) {
      expect(isBirthDateExemptPath(path), path).toBe(true);
    }
    for (const path of [
      '/panel',
      '/profil',
      '/profil/ogrenci-dogrulama',
      '/ayarlar',
      '/ayarlar/hesap',
      '/ayarlar/kvkkx',
      '/ayarlar/gizlilikx',
      '/ayarlar/izinler',
      '/mesajlar',
      '/kulup/0192f0a4-0000-7000-8000-0000000000a1',
      '/admin',
    ]) {
      expect(isBirthDateExemptPath(path), path).toBe(false);
    }
  });

  it('doğrulama formu: tarih yokken zorunlu, varken boş değer gönderilmez', () => {
    expect(eduBirthDate(true).safeParse('').success).toBe(false);
    expect(eduBirthDate(true).safeParse('2004-05-17').success).toBe(true);
    expect(eduBirthDate(true).safeParse('17.05.2004').success).toBe(false);
    expect(eduBirthDate(false).parse('')).toBeUndefined();
    expect(withBirthDate({ edu_email: 'a@ogr.x.edu.tr' }, undefined)).toEqual({
      edu_email: 'a@ogr.x.edu.tr',
    });
    expect(withBirthDate({ edu_email: 'a@ogr.x.edu.tr' }, '2004-05-17')).toEqual({
      edu_email: 'a@ogr.x.edu.tr',
      birth_date: '2004-05-17',
    });
  });
});
