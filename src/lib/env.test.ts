import { NextURL } from 'next/dist/server/web/next-url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  applyProcessSecretFiles,
  errorTrackingStartupWarning,
  DEFAULT_SHUTDOWN_DELAY_SECONDS,
  FILE_SECRETS,
  listenHostnameError,
  parseSecurityContact,
  resetServerEnvForTests,
  resolveSecretFiles,
  serverEnv,
  shutdownDelaySeconds,
  startupWarnings,
  webKeyStartupWarning,
} from './env';

const SECRET = 'file-secret-0123456789abcdefghijklmnop';

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

describe('resolveSecretFiles (X_FILE → X)', () => {
  const read = (files: Record<string, string>) => (path: string) => {
    const v = files[path];
    if (v === undefined) throw new Error('ENOENT');
    return v;
  };

  it('dosya içeriğini alır, sondaki satır sonlarını kırpar (Go resolveFiles gibi)', () => {
    const out = resolveSecretFiles(
      { KORO_REVALIDATE_SECRET_FILE: '/run/secrets/rv' },
      ['KORO_REVALIDATE_SECRET'],
      read({ '/run/secrets/rv': `${SECRET}\r\n` }),
    );
    expect(out.KORO_REVALIDATE_SECRET).toBe(SECRET);
  });

  it('_FILE yoksa değere dokunmaz', () => {
    const out = resolveSecretFiles(
      { KORO_REVALIDATE_SECRET: 'x' },
      ['KORO_REVALIDATE_SECRET'],
      read({}),
    );
    expect(out.KORO_REVALIDATE_SECRET).toBe('x');
  });

  it('ikisi birden verilirse hata (değer ve yol mesaja girmez)', () => {
    const run = () =>
      resolveSecretFiles(
        { KORO_REVALIDATE_SECRET: 'gizli-deger', KORO_REVALIDATE_SECRET_FILE: '/run/secrets/rv' },
        ['KORO_REVALIDATE_SECRET'],
        read({ '/run/secrets/rv': SECRET }),
      );
    expect(run).toThrow('KORO_REVALIDATE_SECRET ve KORO_REVALIDATE_SECRET_FILE birlikte verilemez');
    expect(run).not.toThrow(/gizli-deger|run\/secrets/);
  });

  it('okunamayan dosya hata verir, yolu sızdırmaz', () => {
    const run = () =>
      resolveSecretFiles(
        { KORO_REVALIDATE_SECRET_FILE: '/run/secrets/yok' },
        ['KORO_REVALIDATE_SECRET'],
        read({}),
      );
    expect(run).toThrow('KORO_REVALIDATE_SECRET_FILE okunamadı');
    expect(run).not.toThrow(/yok/);
  });
});

describe('serverEnv', () => {
  it('KORO_REVALIDATE_SECRET_FILE ile sırrı okur, process.env’e yazmaz', async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'koro-web-env-'));
    try {
      const file = join(dir, 'rv');
      writeFileSync(file, `${SECRET}\n`);
      vi.stubEnv('KORO_REVALIDATE_SECRET', '');
      vi.stubEnv('KORO_REVALIDATE_SECRET_FILE', file);
      resetServerEnvForTests();
      expect(serverEnv().KORO_REVALIDATE_SECRET).toBe(SECRET);
      expect(process.env.KORO_REVALIDATE_SECRET).toBe('');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('KORO_API_WEB_KEY (BE-119)', () => {
  const KEY = 'web-key-0123456789abcdefghijklmnopqrstuv';

  it('isteğe bağlı: boş ya da tanımsız → undefined', () => {
    vi.stubEnv('KORO_API_WEB_KEY', '');
    expect(serverEnv().KORO_API_WEB_KEY).toBeUndefined();
  });

  it('_FILE ile okunur, process.env’e yazılmaz', () => {
    const out = resolveSecretFiles(
      { KORO_API_WEB_KEY_FILE: '/run/secrets/api_web_key' },
      FILE_SECRETS,
      (p) => (p === '/run/secrets/api_web_key' ? `${KEY}\n` : ''),
    );
    expect(out.KORO_API_WEB_KEY).toBe(KEY);
    expect(process.env.KORO_API_WEB_KEY).toBeUndefined();
  });

  it('geçerli değer kabul edilir', () => {
    vi.stubEnv('KORO_API_WEB_KEY', KEY);
    expect(serverEnv().KORO_API_WEB_KEY).toBe(KEY);
  });

  it.each([
    'kisa-anahtar',
    `${'a'.repeat(31)}`,
    `${'a'.repeat(257)}`,
    `bosluklu anahtar ${'a'.repeat(32)}`,
  ])('biçim dışı değer reddedilir, hata değeri taşımaz', (bad) => {
    vi.stubEnv('KORO_API_WEB_KEY', bad);
    const run = () => serverEnv();
    expect(run).toThrow('KORO_API_WEB_KEY');
    try {
      run();
    } catch (e) {
      expect(String(e)).not.toContain(bad);
      expect(JSON.stringify(e)).not.toContain(bad);
    }
  });

  it('açılış uyarısı yalnız üretimde ve anahtar yokken; değer basılmaz', () => {
    expect(webKeyStartupWarning({}, false)).toBeUndefined();
    expect(webKeyStartupWarning({}, true)).toContain('KORO_API_WEB_KEY');
    expect(webKeyStartupWarning({ KORO_API_WEB_KEY: KEY }, true)).toBeUndefined();
    expect(
      webKeyStartupWarning({ KORO_API_WEB_KEY_FILE: '/run/secrets/api_web_key' }, true),
    ).toBeUndefined();
  });
});

describe('KORO_PUBLIC_MEDIA_ORIGIN (BE-120)', () => {
  const KEY = 'web-key-0123456789abcdefghijklmnopqrstuv';

  it('isteğe bağlı: boş ya da tanımsız → undefined', () => {
    vi.stubEnv('KORO_PUBLIC_MEDIA_ORIGIN', '');
    expect(serverEnv().KORO_PUBLIC_MEDIA_ORIGIN).toBeUndefined();
  });

  it('origin olarak okunur (sondaki / atılır)', () => {
    vi.stubEnv('KORO_PUBLIC_MEDIA_ORIGIN', 'https://media.koro.example/');
    expect(serverEnv().KORO_PUBLIC_MEDIA_ORIGIN).toBe('https://media.koro.example');
  });

  it.each(['https://media.koro.example/koro-public', 'ftp://media.koro.example', 'nope'])(
    'yol taşıyan ya da biçim dışı değer reddedilir: %s',
    (bad) => {
      vi.stubEnv('KORO_PUBLIC_MEDIA_ORIGIN', bad);
      expect(() => serverEnv()).toThrow('KORO_PUBLIC_MEDIA_ORIGIN');
    },
  );

  it('açılış uyarısı yalnız üretimde ve değer yokken; uyarılar birlikte toplanır', () => {
    expect(startupWarnings({}, false)).toEqual([]);
    const warnings = startupWarnings(
      { KORO_API_WEB_KEY: KEY, KORO_SENTRY_DSN_FILE: '/run/secrets/x' },
      true,
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('KORO_PUBLIC_MEDIA_ORIGIN');
    expect(
      startupWarnings(
        {
          KORO_API_WEB_KEY: KEY,
          KORO_PUBLIC_MEDIA_ORIGIN: 'https://media.koro.example',
          KORO_SENTRY_DSN: 'https://k@glitchtip.koro.example/1',
        },
        true,
      ),
    ).toEqual([]);
  });
});

describe('Ürünlerimiz ve security.txt ayarları (WEB-045)', () => {
  it('boşken tanımsız', () => {
    for (const k of [
      'KORO_KOALA_URL',
      'KORO_PARENT_COMPANY_NAME',
      'KORO_SECURITY_CONTACT',
      'KORO_SECURITY_POLICY_URL',
      'KORO_UNIVERSITY_CONTACT',
    ]) {
      vi.stubEnv(k, '');
    }
    const env = serverEnv();
    expect(env.KORO_KOALA_URL).toBeUndefined();
    expect(env.KORO_PARENT_COMPANY_NAME).toBeUndefined();
    expect(env.KORO_SECURITY_CONTACT).toBeUndefined();
    expect(env.KORO_SECURITY_POLICY_URL).toBeUndefined();
    expect(env.KORO_UNIVERSITY_CONTACT).toBeUndefined();
  });

  it('Koala adresi http(s) olmalı', () => {
    vi.stubEnv('KORO_KOALA_URL', 'ftp://koala.example');
    expect(() => serverEnv()).toThrow();
  });

  it('unvan kırpılır, 200 karakteri geçemez', () => {
    vi.stubEnv('KORO_PARENT_COMPANY_NAME', '  Örnek A.Ş.  ');
    expect(serverEnv().KORO_PARENT_COMPANY_NAME).toBe('Örnek A.Ş.');
    resetServerEnvForTests();
    vi.stubEnv('KORO_PARENT_COMPANY_NAME', 'x'.repeat(201));
    expect(() => serverEnv()).toThrow();
  });

  it('güvenlik iletişimi: e-posta → mailto:, mailto: ve https: kalır, başka şema reddedilir', () => {
    expect(parseSecurityContact('guvenlik@koro.example')).toBe('mailto:guvenlik@koro.example');
    expect(parseSecurityContact('mailto:guvenlik@koro.example')).toBe(
      'mailto:guvenlik@koro.example',
    );
    expect(parseSecurityContact('https://koro.example/guvenlik')).toBe(
      'https://koro.example/guvenlik',
    );
    expect(parseSecurityContact('http://koro.example/guvenlik')).toBeUndefined();
    expect(parseSecurityContact('javascript:alert(1)')).toBeUndefined();
    vi.stubEnv('KORO_SECURITY_CONTACT', 'yanlis');
    expect(() => serverEnv()).toThrow('KORO_SECURITY_CONTACT');
    resetServerEnvForTests();
    vi.stubEnv('KORO_SECURITY_CONTACT', '');
    vi.stubEnv('KORO_UNIVERSITY_CONTACT', 'javascript:alert(1)');
    expect(() => serverEnv()).toThrow('KORO_UNIVERSITY_CONTACT');
  });
});

describe('applyProcessSecretFiles', () => {
  it('NEXT_SERVER_ACTIONS_ENCRYPTION_KEY_FILE → process.env (Next kendisi okur)', () => {
    vi.stubEnv('NEXT_SERVER_ACTIONS_ENCRYPTION_KEY', '');
    vi.stubEnv('NEXT_SERVER_ACTIONS_ENCRYPTION_KEY_FILE', '/run/secrets/sa');
    applyProcessSecretFiles((p) => (p === '/run/secrets/sa' ? 'a2V5\n' : ''));
    expect(process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY).toBe('a2V5');
  });

  it('_FILE yoksa hiçbir şey yapmaz', () => {
    vi.stubEnv('NEXT_SERVER_ACTIONS_ENCRYPTION_KEY', 'mevcut');
    vi.stubEnv('NEXT_SERVER_ACTIONS_ENCRYPTION_KEY_FILE', '');
    applyProcessSecretFiles(() => {
      throw new Error('okunmamalı');
    });
    expect(process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY).toBe('mevcut');
  });
});

describe('shutdownDelaySeconds', () => {
  it('boşsa varsayılan (testte 0)', () => {
    expect(shutdownDelaySeconds({})).toBe(DEFAULT_SHUTDOWN_DELAY_SECONDS);
    expect(DEFAULT_SHUTDOWN_DELAY_SECONDS).toBe(0);
  });
  it.each([
    ['15', 15],
    ['0', 0],
    ['60', 60],
  ])('%s → %d', (raw, n) =>
    expect(shutdownDelaySeconds({ KORO_SHUTDOWN_DELAY_SECONDS: raw })).toBe(n),
  );
  it.each(['-1', '61', '1.5', 'on'])('%s reddedilir', (raw) =>
    expect(() => shutdownDelaySeconds({ KORO_SHUTDOWN_DELAY_SECONDS: raw })).toThrow(
      'KORO_SHUTDOWN_DELAY_SECONDS',
    ),
  );
});

describe('KORO_SENTRY_DSN / KORO_SENTRY_ENVIRONMENT (OPS-014)', () => {
  it('isteğe bağlı: boşsa hata takibi kapalı, ortam geliştirmede development', () => {
    vi.stubEnv('KORO_SENTRY_DSN', '');
    vi.stubEnv('KORO_SENTRY_ENVIRONMENT', '');
    expect(serverEnv().KORO_SENTRY_DSN).toBeUndefined();
    expect(serverEnv().KORO_SENTRY_ENVIRONMENT).toBe('development');
  });

  it('DSN zarf adresine ve anahtara çözülür; _FILE destekli', () => {
    expect(FILE_SECRETS).toContain('KORO_SENTRY_DSN');
    vi.stubEnv('KORO_SENTRY_DSN', 'https://pubkey@glitchtip.koro.example/3');
    vi.stubEnv('KORO_SENTRY_ENVIRONMENT', 'staging');
    expect(serverEnv().KORO_SENTRY_DSN).toEqual({
      envelopeUrl: 'https://glitchtip.koro.example/api/3/envelope/',
      publicKey: 'pubkey',
    });
    expect(serverEnv().KORO_SENTRY_ENVIRONMENT).toBe('staging');
  });

  it.each([
    'glitchtip.koro.example/3',
    'https://glitchtip.koro.example/3',
    'https://k@glitchtip.koro.example/x',
  ])('biçim dışı DSN reddedilir, ileti değeri taşımaz: %s', (bad) => {
    vi.stubEnv('KORO_SENTRY_DSN', bad);
    let message = '';
    try {
      serverEnv();
    } catch (e) {
      message = String(e);
    }
    expect(message).toContain('KORO_SENTRY_DSN');
    expect(message).not.toContain('glitchtip.koro.example');
  });

  it('ortam adı biçimi', () => {
    vi.stubEnv('KORO_SENTRY_ENVIRONMENT', 'Prod Ortamı');
    expect(() => serverEnv()).toThrow('KORO_SENTRY_ENVIRONMENT');
  });

  it('açılış uyarısı yalnız üretimde ve DSN yokken', () => {
    expect(errorTrackingStartupWarning({}, false)).toBeUndefined();
    expect(errorTrackingStartupWarning({}, true)).toContain('KORO_SENTRY_DSN');
    expect(
      errorTrackingStartupWarning({ KORO_SENTRY_DSN_FILE: '/run/secrets/sentry_dsn' }, true),
    ).toBeUndefined();
  });
});

describe("HOSTNAME geri döngü IP'si (OPS-015)", () => {
  it.each(['127.0.0.1', '127.1.2.3', '::1', '[::1]', ' 127.0.0.1 '])(
    'üretimde reddedilir: %s',
    (hostname) => {
      expect(listenHostnameError({ HOSTNAME: hostname }, true)).toContain('HOSTNAME=');
    },
  );

  it.each([undefined, '', '0.0.0.0', 'localhost', '::', 'koro-web', '127.0.0.1.example'])(
    'üretimde kabul edilir: %s',
    (hostname) => {
      expect(listenHostnameError({ HOSTNAME: hostname }, true)).toBeUndefined();
    },
  );

  it('geliştirmede/testte denetlenmez', () => {
    expect(listenHostnameError({ HOSTNAME: '127.0.0.1' }, false)).toBeUndefined();
  });

  // Kök neden Next'te: proxy'nin gördüğü adres geri döngü IP'sini localhost'a çevirir, yönlendiricininki çevirmez.
  // Next bunu değiştirirse bu test kırılır: denetim gevşetilebilir mi diye yeniden bakın.
  it("Next NextURL geri döngü IP'sini localhost yapar, 0.0.0.0'a dokunmaz", () => {
    expect(new NextURL('http://127.0.0.1:3000/').host).toBe('localhost:3000');
    expect(new NextURL('https://[::1]:3000/').host).toBe('localhost:3000');
    expect(new NextURL('http://0.0.0.0:3000/').host).toBe('0.0.0.0:3000');
  });
});
