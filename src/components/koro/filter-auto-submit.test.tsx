// @vitest-environment jsdom
import { act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FilterAutoSubmit } from './filter-auto-submit';

/**
 * WEB-192: yavaş cihazda hidrasyondan önce yapılan seçim. Sunucu HTML'i DOM'a yazılır, kullanıcı seçimi hidrasyondan
 * önce DOM'da yapılır, sonra `hydrateRoot` dinleyiciyi bağlar (React'in hidrasyonda değeri ezmediği de sınanır).
 */
function Form({ markers = 1, dropEmpty = false }: { markers?: number; dropEmpty?: boolean }) {
  return (
    <form method="get" action="/etkinlikler">
      {Array.from({ length: markers }, (_, i) => (
        <FilterAutoSubmit key={i} dropEmpty={dropEmpty} />
      ))}
      <input type="search" name="ara" defaultValue="robotik" aria-label="ara" />
      <select name="kategori" defaultValue="workshop" data-auto-submit="" aria-label="kategori">
        <option value="">Tümü</option>
        <option value="workshop">Atölye</option>
        <option value="talk">Söyleşi</option>
      </select>
      <select name="sirala" defaultValue="" aria-label="sırala">
        <option value="">Yeni</option>
        <option value="eski">Eski</option>
      </select>
      <input type="checkbox" name="takip" value="1" data-auto-submit="" aria-label="takip" />
    </form>
  );
}

let root: Root | undefined;
let container: HTMLDivElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Sunucu HTML'ini yazar; `before` hidrasyondan önceki kullanıcı eylemidir. Gönderimleri (FormData) toplar. */
function serverRender(before?: (form: HTMLFormElement) => void, props: { markers?: number } = {}) {
  container = document.createElement('div');
  container.innerHTML = renderToString(<Form {...props} />);
  document.body.append(container);
  const form = container.querySelector('form') as HTMLFormElement;
  const submits: FormData[] = [];
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submits.push(new FormData(form));
  });
  before?.(form);
  return { form, submits };
}

function hydrate(element = <Form />) {
  act(() => {
    root = hydrateRoot(container as HTMLDivElement, element);
  });
}

function select(form: HTMLFormElement, name: string) {
  return form.elements.namedItem(name) as HTMLSelectElement;
}

function stubNavigation(type: NavigationTimingType) {
  vi.stubGlobal('performance', {
    ...performance,
    getEntriesByType: (kind: string) => (kind === 'navigation' ? [{ type }] : []),
  });
}

describe('FilterAutoSubmit: hidrasyondan önceki seçim (WEB-192)', () => {
  it('hidrasyondan önce değiştirilen seçici dinleyici bağlanınca formu bir kez gönderir', () => {
    const { form, submits } = serverRender((f) => {
      select(f, 'kategori').value = 'talk';
    });
    hydrate();
    expect(submits).toHaveLength(1);
    expect(submits[0]?.get('kategori')).toBe('talk');
    expect(submits[0]?.get('ara')).toBe('robotik');
    expect(select(form, 'kategori').value).toBe('talk');
    expect(form.querySelector('span[data-hazir]')).not.toBeNull();
  });

  it('hidrasyondan önce işaretlenen onay kutusu da formu bir kez gönderir', () => {
    const { submits } = serverRender((f) => {
      (f.elements.namedItem('takip') as HTMLInputElement).checked = true;
    });
    hydrate();
    expect(submits).toHaveLength(1);
    expect(submits[0]?.get('takip')).toBe('1');
  });

  it('değişmemiş form, ya da `data-auto-submit`siz alandaki değişiklik gönderilmez', () => {
    const { submits } = serverRender((f) => {
      select(f, 'sirala').value = 'eski';
      (f.elements.namedItem('ara') as HTMLInputElement).value = 'yazılmış';
    });
    hydrate();
    expect(submits).toHaveLength(0);
  });

  it('seçim adresteki değere geri alındıysa gönderim yok', () => {
    const { submits } = serverRender((f) => {
      select(f, 'kategori').value = 'talk';
      select(f, 'kategori').value = 'workshop';
    });
    hydrate();
    expect(submits).toHaveLength(0);
  });

  it.each(['back_forward', 'reload'] as const)(
    '%s: tarayıcının geri yüklediği eski seçim gönderilmez, alan adresteki değere döner',
    (type) => {
      stubNavigation(type);
      const { form, submits } = serverRender((f) => {
        select(f, 'kategori').value = 'talk';
        (f.elements.namedItem('takip') as HTMLInputElement).checked = true;
      });
      hydrate();
      expect(submits).toHaveLength(0);
      expect(select(form, 'kategori').value).toBe('workshop');
      expect((form.elements.namedItem('takip') as HTMLInputElement).checked).toBe(false);
    },
  );

  it('bfcache dönüşünde (`pageshow` persisted) donmuş seçim adresteki değere döner, gönderilmez', () => {
    const { form, submits } = serverRender();
    hydrate();
    select(form, 'kategori').value = 'talk';
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
    expect(select(form, 'kategori').value).toBe('talk');
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    expect(select(form, 'kategori').value).toBe('workshop');
    expect(submits).toHaveLength(0);
  });

  it('aynı formda iki işaretçi çift gönderim yapmaz; yeniden çizim (bağımlılık değişimi) yeniden göndermez', () => {
    const { submits } = serverRender(
      (f) => {
        select(f, 'kategori').value = 'talk';
      },
      { markers: 2 },
    );
    hydrate(<Form markers={2} />);
    expect(submits).toHaveLength(1);
    act(() => root?.render(<Form markers={2} dropEmpty />));
    expect(submits).toHaveLength(1);
  });

  it('hidrasyondan sonraki seçim her değişimde bir kez gönderir (mevcut davranış)', () => {
    const { form, submits } = serverRender();
    hydrate();
    select(form, 'kategori').value = 'talk';
    select(form, 'kategori').dispatchEvent(new Event('change', { bubbles: true }));
    expect(submits).toHaveLength(1);
  });
});
