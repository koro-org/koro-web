// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import { NoticeBody, safeNoticeUrl } from './notice-body';
import { NoticeText } from './notice-text';

afterEach(() => cleanup());

function show(body_md: string, headingStart?: 2 | 3) {
  return render(<NoticeBody notice={{ body_md, locale: 'tr-TR' }} headingStart={headingStart} />)
    .container;
}

/** Sunucu çıktısı (herkese açık sayfa RSC'de çizilir): HTML dizgisinde de aynı kurallar. */
function html(body_md: string) {
  return renderToStaticMarkup(<NoticeBody notice={{ body_md, locale: 'tr-TR' }} />);
}

describe('safeNoticeUrl', () => {
  it('yalnız mutlak http, https, mailto geçer', () => {
    expect(safeNoticeUrl('https://koro.app/kvkk')).toBe('https://koro.app/kvkk');
    expect(safeNoticeUrl('http://example.com')).toBe('http://example.com/');
    expect(safeNoticeUrl('mailto:kvkk@koro.app')).toBe('mailto:kvkk@koro.app');
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    '/aydinlatma-metni',
    '#bolum',
    '//evil.example/x',
    '',
  ])('reddedilir: %s', (value) => {
    expect(safeNoticeUrl(value)).toBe('');
  });
});

describe('NoticeBody: biçim', () => {
  it('paragraflar ve tek satır sonu korunur, dil metnin dili', () => {
    const root = show('Birinci paragraf.\nAlt satır.\n\nİkinci paragraf.');
    const paragraphs = root.querySelectorAll('p');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]?.textContent).toBe('Birinci paragraf.\nAlt satır.');
    expect(paragraphs[0]?.className).toContain('whitespace-pre-line');
    expect(root.firstElementChild?.getAttribute('lang')).toBe('tr-TR');
  });

  it('başlıklar sayfa başlığının altından başlar (h1 yok)', () => {
    const root = show('# Amaç\n\n## Kapsam\n\n###### Derin');
    expect(root.querySelector('h1')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Amaç' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Kapsam' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 6, name: 'Derin' })).toBeTruthy();
  });

  it('açılır kutuda (NoticeText) başlıklar h3’ten başlar', () => {
    render(
      <NoticeText
        notice={{
          notice_version_id: '0190a000-0000-7000-8000-0000000000e1',
          kind: 'privacy_notice',
          audience: 'all',
          locale: 'tr-TR',
          version: '1',
          title: 'Aydınlatma',
          body_md: '# Amaç\n\nMetin.',
          body_sha256: 'a'.repeat(64),
          status: 'published',
        }}
      />,
    );
    expect(screen.getByRole('heading', { level: 3, hidden: true }).textContent).toBe('Amaç');
    expect(screen.queryByRole('heading', { level: 2, hidden: true })).toBeNull();
  });

  it('GFM tablosu: başlık hücreleri, hizalama sınıfla (satır içi stil yok)', () => {
    const body = [
      '| Veri | Süre | Dayanak |',
      '|:-----|:----:|--------:|',
      '| Kimlik | 10 yıl | TBK m.146 |',
      '| İletişim | 2 yıl | Açık rıza |',
    ].join('\n');
    const root = show(body);
    const table = screen.getByRole('table');
    const headers = within(table).getAllByRole('columnheader');
    expect(headers.map((h) => h.textContent)).toEqual(['Veri', 'Süre', 'Dayanak']);
    expect(headers[0]?.getAttribute('scope')).toBe('col');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByRole('cell', { name: '10 yıl' }).className).toContain('text-center');
    expect(within(table).getByRole('cell', { name: 'Açık rıza' }).className).toContain(
      'text-right',
    );
    expect(root.querySelector('[style]')).toBeNull();
    expect(html(body)).not.toMatch(/style=/);
  });

  it('liste, kalın, eğik, satır içi kod, alıntı', () => {
    const root = show('- **bir**\n- *iki*\n\n1. `üç`\n\n> alıntı');
    expect(root.querySelectorAll('ul li')).toHaveLength(2);
    expect(root.querySelector('strong')?.textContent).toBe('bir');
    expect(root.querySelector('em')?.textContent).toBe('iki');
    expect(root.querySelector('ol code')?.textContent).toBe('üç');
    expect(root.querySelector('blockquote')?.textContent).toContain('alıntı');
  });

  it('dipnot yerinde üst simge olur: İngilizce bölüm, çapa bağlantısı, id yok', () => {
    const root = show(
      '6698 sayılı Kanun[^1] uyarınca.\n\n[^1]: Kişisel Verilerin Korunması Kanunu.',
    );
    const marks = root.querySelectorAll('sup');
    expect(marks).toHaveLength(2);
    expect([...marks].map((m) => m.textContent)).toEqual(['1', '1']);
    expect(root.textContent).toContain('Kişisel Verilerin Korunması Kanunu.');
    expect(root.textContent).not.toMatch(/Footnotes/);
    expect(root.querySelector('[id]')).toBeNull();
    expect(root.querySelector('a')).toBeNull();
    expect(root.querySelector('section')).toBeNull();
  });
});

describe('NoticeBody: bağlantılar', () => {
  it('web bağlantısı yeni sekmede, opener ve referrer yok', () => {
    show('Ayrıntı: [KVKK Kurumu](https://www.kvkk.gov.tr/).');
    const link = screen.getByRole('link', { name: 'KVKK Kurumu' });
    expect(link.getAttribute('href')).toBe('https://www.kvkk.gov.tr/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('class')).toBeNull(); // temel katmanın bağlantı görünümü
  });

  it('mailto aynı sekmede, otomatik bağlantı da çalışır', () => {
    show('Başvuru: <kvkk@koro.app> ya da https://koro.app/basvuru');
    const mail = screen.getByRole('link', { name: 'kvkk@koro.app' });
    expect(mail.getAttribute('href')).toBe('mailto:kvkk@koro.app');
    expect(mail.getAttribute('target')).toBeNull();
    expect(screen.getByRole('link', { name: 'https://koro.app/basvuru' })).toBeTruthy();
  });

  it.each([
    ['javascript:', '[tıkla](javascript:alert(1))'],
    ['büyük harf + kodlama', '[tıkla](JAVASCRIPT:alert&#40;1&#41;)'],
    ['data:', '[tıkla](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)'],
    ['göreli yol', '[tıkla](/giris)'],
    ['çapa', '[tıkla](#x)'],
    ['tanımlı başvuru', '[tıkla][x]\n\n[x]: javascript:alert(1)'],
  ])('güvensiz adres (%s) bağlantısız metin olur', (_, body) => {
    const root = show(body);
    expect(root.querySelector('a')).toBeNull();
    expect(root.textContent).toContain('tıkla');
    expect(html(body)).not.toMatch(/javascript:|data:|href=/i);
  });
});

describe('NoticeBody: ham HTML ve görsel kapalı', () => {
  it('script etiketi çalıştırılmaz, düz metin görünür', () => {
    const body = '<script>alert(1)</script>\n\nMetin <b onclick="alert(1)">kalın</b>.';
    const root = show(body);
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelector('b')).toBeNull();
    expect(root.querySelector('[onclick]')).toBeNull();
    expect(root.textContent).toContain('<script>alert(1)</script>');
    const out = html(body);
    expect(out).not.toMatch(/<script|<b[ >]|onclick="/i); // kaçışlı metin `onclick=&quot;` olarak kalır
    expect(out).toContain('&lt;script&gt;');
  });

  it.each([
    '<iframe src="https://evil.example"></iframe>',
    '<img src=x onerror="alert(1)">',
    '<a href="javascript:alert(1)">x</a>',
    '<style>body{display:none}</style>',
    '<svg onload="alert(1)"></svg>',
  ])('HTML öğesi oluşmaz: %s', (body) => {
    const root = show(body);
    expect(root.querySelector('iframe, img, a, style, svg, script')).toBeNull();
    expect(root.querySelector('[onerror], [onload], [src]')).toBeNull();
  });

  it('Markdown görseli çizilmez, istek atılmaz', () => {
    const body = 'Önce ![logo](https://evil.example/pixel.png) sonra.';
    const root = show(body);
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('Önce');
    expect(root.textContent).toContain('sonra.');
    expect(html(body)).not.toMatch(/<img|evil\.example/);
  });

  it('görev listesi kutusu çizilmez (etkileşimli öğe yok)', () => {
    const root = show('- [x] okundu');
    expect(root.querySelector('input')).toBeNull();
    expect(root.textContent).toContain('okundu');
  });
});
