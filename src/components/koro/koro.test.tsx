// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { BosDurum } from './bos-durum';
import { DateChips } from './date-chips';
import { addDays, datePresetRange, dayKey, isDatePreset } from './dates';
import { EtkinlikKarti, type EtkinlikKartiVerisi, etkinlikRozeti } from './etkinlik-karti';
import { EtkinlikListesi, EtkinlikSatiri } from './etkinlik-satiri';
import { FilterBar } from './filter-bar';
import { withParam } from './filter-query';
import { InstagramGlifi } from './instagram-glifi';
import { KaynakSatiri, safeHttpUrl, toEtkinlikKaynagi } from './kaynak';
import { KIRPMA_KADRAJLARI, KirpmaKapak, kirpmaKadraji } from './kirpma-kapak';
import { KulupKarti, UniversiteKutusu } from './kulup-karti';
import { TakvimYapragi } from './takvim-yapragi';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const TZ = 'Europe/Istanbul';
const K = tr.koro;
const F = tr.public.filters;

const EVENT: EtkinlikKartiVerisi = {
  id: 'e1',
  kind: 'koro',
  href: '/etkinlikler/e1-robotik',
  title: 'Robotik Atölyesi',
  startsAt: '2026-12-04T19:00:00+03:00',
  timeZone: TZ,
  organizer: { name: 'Robotik Kulübü', university: 'YTÜ' },
  place: 'Davutpaşa, B-Blok',
};

describe('tarih yardımcıları', () => {
  it('gün, verilen saat diliminde okunur (UTC gece yarısından önce İstanbul ertesi gün)', () => {
    expect(dayKey('2026-12-04T22:30:00Z', TZ)).toBe('2026-12-05');
    expect(dayKey('2026-12-04T20:30:00Z', TZ)).toBe('2026-12-04');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('tarih çipi aralıkları: hafta Pazartesi başlar, hafta sonunda bugünden Pazar’a', () => {
    const thursday = new Date('2026-12-03T10:00:00+03:00');
    expect(datePresetRange('bugun', thursday, TZ)).toEqual({
      from: '2026-12-03',
      to: '2026-12-03',
    });
    expect(datePresetRange('yarin', thursday, TZ)).toEqual({
      from: '2026-12-04',
      to: '2026-12-04',
    });
    expect(datePresetRange('hafta-sonu', thursday, TZ)).toEqual({
      from: '2026-12-05',
      to: '2026-12-06',
    });
    expect(datePresetRange('bu-hafta', thursday, TZ)).toEqual({
      from: '2026-12-03',
      to: '2026-12-06',
    });
    const saturday = new Date('2026-12-05T23:30:00+03:00');
    expect(datePresetRange('hafta-sonu', saturday, TZ)).toEqual({
      from: '2026-12-05',
      to: '2026-12-06',
    });
    const sunday = new Date('2026-12-06T12:00:00+03:00');
    expect(datePresetRange('bu-hafta', sunday, TZ)).toEqual({
      from: '2026-12-06',
      to: '2026-12-06',
    });
    expect(isDatePreset('bu-hafta')).toBe(true);
    expect(isDatePreset('gecen-hafta')).toBe(false);
  });
});

describe('etkinlikRozeti', () => {
  it('yalnız "İptal edildi"; "Son N yer", "Ücretsiz", "Bugün", "Yeni" yok (S1 metin kuralı)', () => {
    expect(etkinlikRozeti({ cancelled: true })).toEqual({ kind: 'cancelled' });
    expect(etkinlikRozeti({ cancelled: false })).toBeUndefined();
    expect(etkinlikRozeti(EVENT)).toBeUndefined();
  });
});

describe('kaynak', () => {
  it('Go alanlarından kaynak: tür yoksa alan adına bakılır, kullanıcı adı ve adres doğrulanır', () => {
    expect(
      toEtkinlikKaynagi({
        host: 'www.instagram.com',
        handle: '@sky.lab_ytu',
        url: 'https://www.instagram.com/p/abc/',
      }),
    ).toEqual({
      kind: 'instagram',
      handle: 'sky.lab_ytu',
      url: 'https://www.instagram.com/p/abc/',
    });
    expect(
      toEtkinlikKaynagi({ kind: 'instagram', handle: 'kötü ad', url: 'javascript:alert(1)' }),
    ).toEqual({
      kind: 'instagram',
    });
    expect(toEtkinlikKaynagi({ host: 'WWW.YTU.edu.tr', publishedAt: '2026-11-27' })).toEqual({
      kind: 'web',
      host: 'ytu.edu.tr',
      publishedAt: '2026-11-27',
    });
    expect(toEtkinlikKaynagi({})).toBeUndefined();
    expect(safeHttpUrl('data:text/html,x')).toBeUndefined();
  });

  it('kaynak satırı: "Kaynak: @kulüp · Instagram · tarih" + yeni sekmede gönderi bağlantısı', () => {
    renderWithProviders(
      <KaynakSatiri
        timeZone={TZ}
        source={{
          kind: 'instagram',
          handle: 'skylabytu',
          url: 'https://www.instagram.com/p/abc/',
          publishedAt: '2026-11-28T12:00:00+03:00',
        }}
      />,
    );
    expect(screen.getByText(`${K.source.label}: @skylabytu · Instagram · 28 Kas`)).toBeTruthy();
    const link = screen.getByRole('link', { name: new RegExp(`^${K.source.viewOnInstagram}`) });
    expect(link.getAttribute('href')).toBe('https://www.instagram.com/p/abc/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('nofollow');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('web kaynağı "Sayfayı aç"; adres yoksa bağlantı yok', () => {
    const { unmount } = renderWithProviders(
      <KaynakSatiri
        timeZone={TZ}
        source={{ kind: 'web', host: 'ytu.edu.tr', url: 'https://ytu.edu.tr/a' }}
      />,
    );
    expect(screen.getByRole('link', { name: new RegExp(`^${K.source.openPage}`) })).toBeTruthy();
    unmount();
    renderWithProviders(
      <KaynakSatiri timeZone={TZ} source={{ kind: 'web', host: 'ytu.edu.tr' }} />,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('Instagram glifi tek renk, en az 29 px; yanında metin varsa süs', () => {
    const { container } = renderWithProviders(
      <>
        <InstagramGlifi />
        <InstagramGlifi label={null} size="lg" />
      </>,
    );
    const [named, decorative] = container.querySelectorAll('svg');
    expect(named!.getAttribute('aria-label')).toBe('Instagram');
    expect(named!.getAttribute('class')).toContain('size-[29px]');
    expect(named!.getAttribute('class')).toContain('fill-current');
    expect(decorative!.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('TakvimYapragi', () => {
  it('gün ve kısa ay saat diliminde; ekran okuyucu tam tarihi okur', () => {
    const { container } = renderWithProviders(
      <TakvimYapragi date="2026-12-04T22:30:00Z" timeZone={TZ} framed />,
    );
    const time = container.querySelector('time')!;
    expect(time.getAttribute('datetime')).toBe('2026-12-05');
    expect(within(time).getByText('5 Aralık').className).toContain('sr-only');
    const hidden = [...time.querySelectorAll('[aria-hidden="true"]')].map((el) => el.textContent);
    expect(hidden).toEqual(['5', 'Ara']);
  });
});

describe('EtkinlikKarti', () => {
  it('kartın tek bağlantısı başlıktır; kartta düğme yok; tarih, düzenleyen, yer', () => {
    renderWithProviders(<EtkinlikKarti event={EVENT} />);
    const card = screen.getByRole('article');
    expect(within(card).getAllByRole('link')).toHaveLength(1);
    expect(within(card).getByRole('link', { name: EVENT.title }).getAttribute('href')).toBe(
      EVENT.href,
    );
    expect(within(card).getByRole('heading', { level: 3, name: EVENT.title })).toBeTruthy();
    expect(within(card).queryByRole('button')).toBeNull();
    expect(within(card).getByText('Robotik Kulübü · YTÜ')).toBeTruthy();
    expect(within(card).getByText(EVENT.place!)).toBeTruthy();
    expect(card.textContent).toContain('19:00');
  });

  it('afiş kare çerçevede kırpılmadan; afiş yoksa yedek kapakta kulüp adı yinelenmez', () => {
    const { container, unmount } = renderWithProviders(
      <EtkinlikKarti event={{ ...EVENT, imageUrl: 'https://media.example/a.webp' }} />,
    );
    const img = container.querySelector('img')!;
    expect(img.getAttribute('class')).toContain('object-contain');
    expect(img.getAttribute('alt')).toBe('');
    expect(container.querySelector('[data-slot="kirpma-kapak"]')).toBeNull();
    unmount();
    const fallback = renderWithProviders(
      <EtkinlikKarti event={{ ...EVENT, coverSeed: 'robotik' }} />,
    );
    const cover = fallback.container.querySelector('[data-slot="kirpma-kapak"]')!;
    expect(cover.getAttribute('aria-hidden')).toBe('true');
    expect(cover.getAttribute('data-kadraj')).toBe(kirpmaKadraji('robotik'));
    expect(cover.textContent).toBe('');
    expect(fallback.container.textContent?.match(/Robotik Kulübü/g)).toHaveLength(1);
  });

  it('toplanan etkinlik: sağ altta düz metin "Instagram", simge yok; Koro etkinliğinde kaynak yok', () => {
    const source = { kind: 'instagram' as const, handle: 'sky' };
    const { container, unmount } = renderWithProviders(
      <EtkinlikKarti event={{ ...EVENT, kind: 'imported', source }} />,
    );
    const badge = container.querySelector('[data-slot="kaynak-rozeti"]')!;
    expect(badge.textContent).toBe(`${K.source.label}: Instagram`);
    expect(badge.querySelector('svg')).toBeNull();
    expect(container.querySelector('[data-slot="instagram-glifi"]')).toBeNull();
    unmount();
    const koro = renderWithProviders(<EtkinlikKarti event={{ ...EVENT, source }} />);
    expect(koro.container.querySelector('[data-slot="kaynak-rozeti"]')).toBeNull();
  });

  it('iptal rozeti ve kaydet yuvası; çevrim içi; öneri gerekçesi', () => {
    renderWithProviders(
      <EtkinlikKarti
        event={{ ...EVENT, online: true, cancelled: true, spotsLeft: 3 }}
        reason="Takip ettiğin kulüp"
        save={<button type="button">kaydet</button>}
      />,
    );
    expect(screen.getByText(K.event.badges.cancelled)).toBeTruthy();
    expect(screen.queryByText('Son 3 yer')).toBeNull();
    expect(screen.getByText('Takip ettiğin kulüp')).toBeTruthy();
    expect(screen.getByText(K.event.online)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'kaydet' })).toBeTruthy();
  });
});

describe('EtkinlikSatiri, KulupKarti, UniversiteKutusu, BosDurum, KirpmaKapak', () => {
  it('satır: küçük yaprak, "kulüp · yer · saat", durum metni', () => {
    renderWithProviders(
      <EtkinlikListesi>
        <EtkinlikSatiri event={EVENT} status="registered" />
      </EtkinlikListesi>,
    );
    const row = screen.getByRole('listitem');
    expect(within(row).getByText('Robotik Kulübü · Davutpaşa, B-Blok · 19:00')).toBeTruthy();
    expect(within(row).getByText(K.event.status.registered)).toBeTruthy();
  });

  it('kulüp kartı: tek bağlantı, doğrulama tiki, eylem yuvası; üniversite kutusunda 0 yazılmaz', () => {
    renderWithProviders(
      <>
        <KulupKarti
          club={{
            id: 'c1',
            href: '/kulupler/robotik',
            name: 'Robotik Kulübü',
            verified: true,
            followers: 12,
          }}
          action={<button type="button">Takip et</button>}
        />
        <UniversiteKutusu
          university={{ id: 'u1', href: '/universiteler/u1', name: 'ODTÜ', upcomingEvents: 0 }}
        />
      </>,
    );
    const [club, university] = screen.getAllByRole('article');
    expect(within(club!).getAllByRole('link')).toHaveLength(1);
    expect(within(club!).getByRole('img', { name: K.club.verified })).toBeTruthy();
    expect(within(club!).getByText('12 takipçi')).toBeTruthy();
    expect(within(university!).getByRole('link', { name: 'ODTÜ' })).toBeTruthy();
    expect(within(university!).queryByText(/yaklaşan/)).toBeNull();
  });

  it('boş durumun iki hali', () => {
    const { container } = renderWithProviders(
      <>
        <BosDurum kind="start" title="Henüz etkinlik yok." />
        <BosDurum kind="no-results" title="Bu filtrelere uyan etkinlik yok." />
      </>,
    );
    const [start, none] = container.querySelectorAll('[data-slot="bos-durum"]');
    expect(start!.querySelector('[data-slot="uc-ses"]')).toBeTruthy();
    expect(none!.querySelector('[data-slot="uc-ses"]')).toBeNull();
    expect(none!.querySelector('svg')).toBeTruthy();
  });

  it('kadraj tohumdan kararlı; dört kadraj da dağıtılır', () => {
    expect(kirpmaKadraji('kulup-1')).toBe(kirpmaKadraji('kulup-1'));
    const seen = new Set(Array.from({ length: 40 }, (_, i) => kirpmaKadraji(`kulup-${i}`)));
    expect([...seen].sort()).toEqual([...KIRPMA_KADRAJLARI].sort());
    const ton = renderWithProviders(
      <>
        <KirpmaKapak kadraj="genis" tonZemin />
        <KirpmaKapak kadraj="genis" />
        <KirpmaKapak kadraj="oluk" tonZemin />
      </>,
    );
    // Ton zemin yalnız istenince ve yalnız beyaz kadrajda (WEB-141).
    expect(
      [...ton.container.querySelectorAll('[data-slot=kirpma-kapak]')].map((e) =>
        e.className.includes('bg-(--kirpma-zemin)'),
      ),
    ).toEqual([true, false, false]);
    // Beyaz kadrajlarda mor, gece temasında açılan logo renginden bağımsız.
    expect(ton.container.querySelectorAll('.fill-koro-mor')).toHaveLength(4);
    expect(ton.container.querySelector('.fill-koro-logo-mor')).toBeNull();
    ton.unmount();
    const { container } = renderWithProviders(<KirpmaKapak kadraj="oluk" label="Kariyer" />);
    expect(container.textContent).toBe('Kariyer');
    expect(container.firstElementChild!.getAttribute('class')).toContain('bg-koro-mor');
  });
});

describe('FilterBar ve DateChips', () => {
  it('GET formu; arama, satır içi seçici, tarih ve tek seçimli çipler adres sorgusunu korur', () => {
    renderWithProviders(
      <FilterBar
        path="/etkinlikler"
        search={{ label: 'Etkinlik ara', value: 'robotik', maxLength: 100, minLength: 2 }}
        fields={[
          {
            kind: 'select',
            name: 'universite',
            label: 'Üniversite',
            value: 'ytu',
            options: [{ value: 'ytu', label: 'YTÜ' }],
          },
        ]}
        more={[{ kind: 'text', name: 'sehir', label: 'Şehir' }]}
        dates={{ value: 'bugun' }}
        chips={[{ name: 'ucretsiz', label: 'Ücret', options: [{ value: '1', label: 'Ücretsiz' }] }]}
      />,
    );
    const form = screen.getByRole('search', { name: F.label });
    expect(form.getAttribute('method')).toBe('get');
    expect(form.querySelector('input[type="hidden"][name="tarih"]')?.getAttribute('value')).toBe(
      'bugun',
    );
    expect(screen.getByLabelText('Etkinlik ara')).toHaveProperty('value', 'robotik');
    expect((screen.getByLabelText('Üniversite') as HTMLSelectElement).value).toBe('ytu');
    expect(screen.getByRole('button', { name: F.submit })).toBeTruthy();

    const dates = screen.getByRole('group', { name: F.dates.label });
    const today = within(dates).getByRole('link', { name: F.dates.today });
    expect(today.getAttribute('aria-current')).toBe('true');
    // Seçili çip tekrar tıklanınca kalkar; ötekiler tarihi değiştirir, diğer filtreler kalır.
    expect(today.getAttribute('href')).toBe('/etkinlikler?ara=robotik&universite=ytu');
    expect(within(dates).getByRole('link', { name: F.dates.weekend }).getAttribute('href')).toBe(
      '/etkinlikler?ara=robotik&universite=ytu&tarih=hafta-sonu',
    );
    const free = within(screen.getByRole('group', { name: 'Ücret' })).getByRole('link', {
      name: 'Ücretsiz',
    });
    expect(free.getAttribute('aria-current')).toBeNull();
    expect(free.getAttribute('href')).toBe(
      '/etkinlikler?ara=robotik&universite=ytu&tarih=bugun&ucretsiz=1',
    );

    // Etkin filtre çipi ("YTÜ ×") ve temizle.
    expect(screen.getByRole('link', { name: 'YTÜ filtresini kaldır' }).getAttribute('href')).toBe(
      '/etkinlikler?ara=robotik&tarih=bugun',
    );
    expect(screen.getByRole('link', { name: F.clear }).getAttribute('href')).toBe('/etkinlikler');
    // S1: bütün alanlar "Filtre (n)" penceresinde; sayı değeri olan alanlardan.
    expect(screen.getByRole('button', { name: 'Filtre (1)' })).toBeTruthy();
  });

  it('filtre yokken temizle ve etkin çip yok; pencere alanının değeri ana formda JS\'siz "Filtreler" bölmesiyle taşınır', () => {
    const { unmount } = renderWithProviders(<FilterBar path="/kulupler" dates={{}} />);
    expect(screen.queryByRole('link', { name: F.clear })).toBeNull();
    unmount();
    renderWithProviders(
      <FilterBar
        path="/kulupler"
        more={[{ kind: 'text', name: 'sehir', label: 'Şehir', value: 'Van' }]}
      />,
    );
    const form = screen.getByRole<HTMLFormElement>('search');
    // Gizli alan değil, düzenlenebilir alan: aynı ad gönderimde iki kez gitmez (WEB-109 JS'siz yedek).
    expect(form.querySelector('input[type="hidden"][name="sehir"]')).toBeNull();
    expect(new FormData(form).getAll('sehir')).toEqual(['Van']);
    const fallback = form.querySelector('details[data-slot="filter-bar-fallback"]')!;
    expect(fallback.hasAttribute('open')).toBe(true);
    expect(within(fallback as HTMLElement).getByText(F.more)).toBeTruthy();
    expect(within(fallback as HTMLElement).getByLabelText('Şehir')).toHaveProperty('value', 'Van');
    expect(screen.getByRole('button', { name: 'Filtre (1)' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Van filtresini kaldır' })).toBeTruthy();
  });

  it('ana sayfa tarih çipleri liste sayfasına götürür', () => {
    renderWithProviders(<DateChips path="/etkinlikler" />);
    expect(
      screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      [F.dates.today, '/etkinlikler?tarih=bugun'],
      [F.dates.tomorrow, '/etkinlikler?tarih=yarin'],
      [F.dates.weekend, '/etkinlikler?tarih=hafta-sonu'],
      [F.dates.thisWeek, '/etkinlikler?tarih=bu-hafta'],
    ]);
    expect(withParam({ a: '1', tarih: 'x' }, 'tarih', undefined)).toEqual({ a: '1' });
  });
});
