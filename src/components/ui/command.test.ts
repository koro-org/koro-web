import { describe, expect, it } from 'vitest';

import { commandFilter, normalizeSearch } from './command';
import { compareTableValues } from './data-table';
import { initials } from './avatar';

describe('komut araması (WEB-093)', () => {
  it('Türkçe büyük/küçük harf ve aksan duyarsız', () => {
    expect(normalizeSearch('İSTANBUL')).toBe('istanbul');
    expect(normalizeSearch('Işık')).toBe('isik');
    expect(normalizeSearch('Söğütlüçeşme')).toBe('sogutlucesme');
    expect(commandFilter('İşletme Kulübü', 'isletme')).toBe(1);
    expect(commandFilter('Etkinlik kaynakları', 'kaynak')).toBe(0.5);
    expect(commandFilter('Kullanıcılar', 'kulup')).toBe(0);
    expect(commandFilter('Kullanıcılar', '')).toBe(1);
  });

  it('anahtar sözcükler ve çok sözcüklü arama', () => {
    expect(commandFilter('Genel bakış', 'pano', ['pano', 'dashboard'])).toBe(0.5);
    expect(commandFilter('Kaynağı şimdi çek', 'kaynag cek')).toBe(1);
    expect(commandFilter('Kaynağı şimdi çek', 'kaynak sil')).toBe(0);
  });
});

describe('tablo sıralaması', () => {
  it('Türkçe harf sırası, sayı, tarih; boş değer sonda', () => {
    const names = ['Şehir', 'Çevre', 'İşletme', 'Ağaç', 'Ostim', 'Cam', 'Zeytin', 'Ilgaz'];
    expect([...names].sort(compareTableValues)).toEqual([
      'Ağaç',
      'Cam',
      'Çevre',
      'Ilgaz',
      'İşletme',
      'Ostim',
      'Şehir',
      'Zeytin',
    ]);
    expect([10, 9, 100].sort(compareTableValues)).toEqual([9, 10, 100]);
    expect(['Kulüp 10', 'Kulüp 9'].sort(compareTableValues)).toEqual(['Kulüp 9', 'Kulüp 10']);
    expect(['b', null, 'a', ''].sort(compareTableValues)).toEqual(['a', 'b', null, '']);
  });
});

describe('avatar baş harfleri', () => {
  it('ilk iki sözcük, Türkçe büyük harf', () => {
    expect(initials('ılgaz işık')).toBe('Iİ');
    expect(initials('  Robotik   Kulübü Ankara ')).toBe('RK');
    expect(initials('Koro')).toBe('K');
  });
});
