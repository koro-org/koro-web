import { describe, expect, it } from 'vitest';

import { buildSecurityTxt, SECURITY_TXT_TTL_DAYS } from './security-txt';

const NOW = new Date('2026-10-31T18:42:10Z');
const base = {
  KORO_PUBLIC_SITE_URL: 'https://koro.example',
  KORO_SECURITY_CONTACT: 'mailto:guvenlik@koro.example',
  KORO_SECURITY_POLICY_URL: undefined,
};

describe('buildSecurityTxt (RFC 9116)', () => {
  it('iletişim yoksa dosya üretilmez', () => {
    expect(buildSecurityTxt({ ...base, KORO_SECURITY_CONTACT: undefined }, NOW)).toBeUndefined();
  });

  it('zorunlu alanlar + dil + kanonik adres; politika ayarı yoksa Policy site içi /guvenlik', () => {
    expect(buildSecurityTxt(base, NOW)).toBe(
      [
        'Contact: mailto:guvenlik@koro.example',
        'Expires: 2027-04-29T00:00:00.000Z',
        'Preferred-Languages: tr, en',
        'Canonical: https://koro.example/.well-known/security.txt',
        'Policy: https://koro.example/guvenlik',
        '',
      ].join('\n'),
    );
  });

  it('Expires bir yıldan kısa ve gün başına yuvarlı', () => {
    const body = buildSecurityTxt(base, NOW) ?? '';
    const expires = new Date(/^Expires: (.+)$/m.exec(body)?.[1] ?? '');
    expect(SECURITY_TXT_TTL_DAYS).toBeLessThan(365);
    expect(expires.getTime()).toBeGreaterThan(NOW.getTime());
    expect(expires.toISOString().endsWith('T00:00:00.000Z')).toBe(true);
  });

  it('dış politika adresi verilince Policy o adres (tek satır)', () => {
    const body =
      buildSecurityTxt({ ...base, KORO_SECURITY_POLICY_URL: 'https://policy.example/koro' }, NOW) ??
      '';
    expect(body).toContain('Policy: https://policy.example/koro\n');
    expect(body.match(/^Policy:/gm)).toHaveLength(1);
  });
});
