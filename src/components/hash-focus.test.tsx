// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { HashFocus } from './hash-focus';

function page(hash: string) {
  window.history.replaceState(null, '', `/ayarlar/gizlilik${hash}`);
  const scrolled: string[] = [];
  // jsdom'da kaydırma yok: çağrıyı kaydeden yer tutucu.
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.getAttribute('aria-labelledby') ?? this.id);
  };
  render(
    <main>
      <HashFocus ids={['izinler', 'sirket-erisimleri']} />
      <section aria-labelledby="gorunurluk">
        <h2 id="gorunurluk">Görünürlük</h2>
      </section>
      <section aria-labelledby="sirket-erisimleri">
        <h2 id="sirket-erisimleri">Şirket erişimleri</h2>
      </section>
    </main>,
  );
  return scrolled;
}

const original = Element.prototype.scrollIntoView;

afterEach(() => {
  cleanup();
  Element.prototype.scrollIntoView = original;
  window.history.replaceState(null, '', '/');
});

describe('HashFocus (WEB-178, UX ogrenci-sirket-erisimleri)', () => {
  it('"Profilimi görebilen şirketler" çapası: Şirket erişimleri bölümüne kayar, başlık odak alır', () => {
    const scrolled = page('#sirket-erisimleri');
    expect(scrolled).toEqual(['sirket-erisimleri']);
    const heading = document.getElementById('sirket-erisimleri')!;
    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('çapa yoksa ya da listede değilse hiçbir şey yapmaz', () => {
    expect(page('')).toEqual([]);
    cleanup();
    expect(page('#gorunurluk')).toEqual([]);
    expect(document.activeElement).toBe(document.body);
  });
});
