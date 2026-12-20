// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const { navigationMock } = await import('@/test/navigation-mock');
const router = navigationMock.router;

const { ARAMA_HASH, aramaGonderClass } = await import('./arama-alani');
const { AramaBaglantisi } = await import('./arama-odagi');
const { FilterAutoSubmit } = await import('./filter-auto-submit');
const { FilterBar } = await import('./filter-bar');

const T = tr.public.filters;

/** jsdom yerleşim yapmaz: görünür sayılsın diye girdiye kutu verilir. */
function visible(input: HTMLElement) {
  input.getClientRects = () => [new DOMRect(0, 0, 200, 48)] as unknown as DOMRectList;
}

function renderBar(search: Record<string, string> = {}) {
  return renderWithProviders(
    <FilterBar
      path="/etkinlikler"
      search={{ label: 'Etkinlik ara', value: search.ara, maxLength: 100, minLength: 2 }}
      fields={[
        {
          kind: 'select',
          name: 'kategori',
          label: 'Kategori',
          value: search.kategori,
          options: [{ value: 'workshop', label: 'Atölye' }],
        },
      ]}
      more={[
        { kind: 'text', name: 'sehir', label: 'Şehir', value: search.sehir, maxLength: 50 },
        { kind: 'date', name: 'baslangic', label: T.fromDate, value: search.baslangic },
        { kind: 'date', name: 'bitis', label: T.toDate, value: search.bitis },
      ]}
      dates={{ value: search.tarih as 'yarin' | undefined, all: true }}
    />,
  );
}

beforeEach(() => {
  router.push.mockReset();
  window.location.hash = '';
});
afterEach(() => {
  window.location.hash = '';
});

describe('mobil-ara (WEB-181)', () => {
  it('"Ara" düğmesi alana metin yazılınca görünür; boşken yalnız klavye odağında', () => {
    renderBar();
    const input = screen.getByRole('searchbox', { name: 'Etkinlik ara' });
    const submit = within(input.parentElement!).getByRole('button', { name: T.submit });
    // Görünürlük CSS'te: girdi `peer`, düğme girdiden sonra ve yer tutucu boşken gizli.
    expect(input.className).toContain('peer');
    expect(input.getAttribute('placeholder')).toBeTruthy();
    expect(input.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(aramaGonderClass).toContain('opacity-0');
    expect(submit.className).toContain('peer-[:not(:placeholder-shown)]:opacity-100');
    expect(submit.className).toContain('peer-[:not(:placeholder-shown)]:pointer-events-auto');
    expect(submit.className).toContain('focus-visible:opacity-100');
    expect(submit.getAttribute('type')).toBe('submit');
  });

  it('görünen düğme Enter ile aynı gönderimi yapar: yazılan sözcük ve süzgeçler', async () => {
    renderBar({ kategori: 'workshop' });
    const form = screen.getByRole<HTMLFormElement>('search');
    await userEvent.type(screen.getByRole('searchbox'), 'Sokak');
    const data = new FormData(form, within(form).getByRole('button', { name: T.submit }));
    expect(data.get('ara')).toBe('Sokak');
    expect(data.get('kategori')).toBe('workshop');
  });

  it('büyüteç sayfadaki arama alanını odaklar, sayfadan ayrılmaz', async () => {
    renderWithProviders(
      <>
        <AramaBaglantisi href={`/etkinlikler#${ARAMA_HASH}`} aria-label="Ara">
          ara
        </AramaBaglantisi>
      </>,
    );
    renderBar({ ara: 'robotik', kategori: 'workshop' });
    const input = screen.getByRole<HTMLInputElement>('searchbox');
    visible(input);
    const link = screen.getByRole('link', { name: 'Ara' });
    // İstemcide çizildi: dinleyici bağlı, uçtan uca testlerin beklediği işaret var.
    expect(link.hasAttribute('data-arama-hazir')).toBe(true);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe('robotik'.length);
  });

  it('sayfada görünür arama alanı yoksa büyüteç etkinlik listesini #ara ile açar', () => {
    renderWithProviders(
      <AramaBaglantisi href={`/etkinlikler#${ARAMA_HASH}`} aria-label="Ara">
        ara
      </AramaBaglantisi>,
    );
    const link = screen.getByRole('link', { name: 'Ara' });
    expect(link.getAttribute('href')).toBe('/etkinlikler#ara');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    // jsdom gezinmeyi uygulamaz; varsayılan davranış engellenmemeli.
    link.addEventListener('click', (e) => e.preventDefault(), { once: true });
    const spy = vi.fn();
    link.addEventListener('click', (e) => spy(e.defaultPrevented), { once: true, capture: true });
    link.dispatchEvent(event);
    expect(spy).toHaveBeenCalledWith(false);
  });

  it('#ara ile açılan sayfada arama alanı odaklanır', () => {
    window.location.hash = ARAMA_HASH;
    renderBar();
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  });
});

describe('E7: yazılmış ama gönderilmemiş sözcük (WEB-181)', () => {
  it('tarih çipi taslak sözcükle açılır; öteki süzgeçler korunur', async () => {
    renderBar({ ara: 'eski', kategori: 'workshop' });
    const input = screen.getByRole('searchbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'Robotik');
    fireEvent.click(screen.getByRole('link', { name: T.dates.tomorrow }));
    expect(router.push).toHaveBeenCalledTimes(1);
    const url = new URL(router.push.mock.calls[0]![0] as string, 'http://x');
    expect(url.pathname).toBe('/etkinlikler');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      ara: 'Robotik',
      kategori: 'workshop',
      tarih: 'yarin',
    });
  });

  it('seçili filtre çipini kaldırmak da taslağı taşır; silinen sözcük aramayı kaldırır', async () => {
    renderBar({ ara: 'eski', kategori: 'workshop' });
    await userEvent.clear(screen.getByRole('searchbox'));
    fireEvent.click(screen.getByRole('link', { name: T.remove.replace('{label}', 'Atölye') }));
    const url = new URL(router.push.mock.calls[0]![0] as string, 'http://x');
    expect(Object.fromEntries(url.searchParams)).toEqual({});
  });

  it('taslak yoksa bağlantı kendi adresiyle çalışır; "Filtreleri temizle" taslağı taşımaz', async () => {
    renderBar({ ara: 'eski', kategori: 'workshop' });
    const tomorrow = screen.getByRole('link', { name: T.dates.tomorrow });
    tomorrow.addEventListener('click', (e) => e.preventDefault(), { once: true });
    fireEvent.click(tomorrow);
    expect(router.push).not.toHaveBeenCalled();

    await userEvent.type(screen.getByRole('searchbox'), 'x');
    const clear = screen.getByRole('link', { name: T.clear });
    clear.addEventListener('click', (e) => e.preventDefault(), { once: true });
    fireEvent.click(clear);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('filtre penceresinin gönderimi ana kutudaki taslağı alır (gizli eski aramanın yerine)', () => {
    renderWithProviders(
      <>
        <input id="ana-ara" type="search" defaultValue="eski" />
        <form id="pencere">
          <FilterAutoSubmit dateParam="tarih" draft={{ name: 'ara', inputId: 'ana-ara' }} />
          <input type="hidden" name="ara" value="eski" />
        </form>
      </>,
    );
    const input = document.getElementById('ana-ara') as HTMLInputElement;
    const form = document.getElementById('pencere') as HTMLFormElement;
    const submit = () => {
      const data = new FormData(form);
      form.dispatchEvent(Object.assign(new Event('formdata'), { formData: data }));
      return data;
    };
    expect(submit().get('ara')).toBe('eski');
    input.value = ' Robotik ';
    expect(submit().getAll('ara')).toEqual(['Robotik']);
    input.value = '';
    expect(submit().has('ara')).toBe(false);
  });
});

describe('E6: hazır gün ile özel tarih (WEB-181)', () => {
  it('pencerede girilen gün (form özniteliğiyle bağlı) gizli hazır günü gönderimden çıkarır', () => {
    renderWithProviders(
      <>
        <form id="pencere">
          <FilterAutoSubmit dateParam="tarih" />
          <input type="hidden" name="tarih" value="yarin" />
        </form>
        <input type="date" form="pencere" name="baslangic" defaultValue="" aria-label="gün" />
      </>,
    );
    const form = document.getElementById('pencere') as HTMLFormElement;
    const submit = () => {
      const data = new FormData(form);
      form.dispatchEvent(Object.assign(new Event('formdata'), { formData: data }));
      return data;
    };
    expect(submit().get('tarih')).toBe('yarin');
    (screen.getByLabelText('gün') as HTMLInputElement).value = '2026-12-14';
    const data = submit();
    expect(data.has('tarih')).toBe(false);
    expect(data.get('baslangic')).toBe('2026-12-14');
  });

  it('elle seçilen aralıkta "Tümü" seçili değil; Tümü ve hazır gün aralığı da hazır günü de kaldırır', () => {
    renderBar({ baslangic: '2026-12-14', bitis: '2026-12-20', kategori: 'workshop' });
    const dates = screen.getByRole('group', { name: T.dates.label });
    const all = within(dates).getByRole('link', { name: T.dates.all });
    expect(all.getAttribute('aria-current')).toBeNull();
    expect(all.getAttribute('href')).toBe('/etkinlikler?kategori=workshop');
    expect(within(dates).getByRole('link', { name: T.dates.tomorrow }).getAttribute('href')).toBe(
      '/etkinlikler?kategori=workshop&tarih=yarin',
    );
  });

  it('hazır gün seçiliyken öteki hazır gün eskisinin yerine geçer, Tümü onu kaldırır', () => {
    renderBar({ tarih: 'yarin' });
    const dates = screen.getByRole('group', { name: T.dates.label });
    expect(within(dates).getByRole('link', { name: T.dates.today }).getAttribute('href')).toBe(
      '/etkinlikler?tarih=bugun',
    );
    expect(within(dates).getByRole('link', { name: T.dates.all }).getAttribute('href')).toBe(
      '/etkinlikler',
    );
  });
});

describe('FilterAutoSubmit hazır işareti', () => {
  it('dinleyiciler bağlanınca işaretçide `data-hazir` olur, sökülünce kalkar', () => {
    const { container, unmount } = renderWithProviders(
      <form>
        <FilterAutoSubmit />
      </form>,
    );
    const marker = container.querySelector('form > span') as HTMLSpanElement;
    expect(marker.hasAttribute('data-hazir')).toBe(true);
    unmount();
    expect(marker.hasAttribute('data-hazir')).toBe(false);
  });
});
