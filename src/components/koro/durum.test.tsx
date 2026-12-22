// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { BosDurum } from './bos-durum';
import { DoluIkon } from './dolu-ikon';
import { DurumKarti } from './durum-karti';
import { HataKimligi, HataSayfasi } from './hata-sayfasi';
import { IskeletKart, IskeletListesi } from './iskelet';
import { KoroSheet, KoroSheetContent, KoroSheetTrigger } from './koro-sheet';
import { oranSinifi } from './oran';

// jsdom ortamında `import.meta.url` dosya adresi değil: yol depo kökünden (vitest kökü).
const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');

/** WEB-107 ortak durum parçaları (koro-design S1 teslim paketi). */
describe('oran sınıfları', () => {
  it('globals.css 0–100 arası 101 sabit sınıf taşır; yalnız --oran atanır', () => {
    for (const n of [0, 1, 37, 99, 100]) {
      expect(css).toMatch(new RegExp(`\\.koro-oran-${n} \\{\\n  --oran: ${n}%;\\n\\}`));
    }
    expect(css.match(/^\.koro-oran-\d+ \{$/gm)).toHaveLength(101);
  });

  it('oranSinifi yuvarlar ve 0–100 aralığına sıkıştırır', () => {
    expect(oranSinifi(42.4)).toBe('koro-oran-42');
    expect(oranSinifi(42.5)).toBe('koro-oran-43');
    expect(oranSinifi(-3)).toBe('koro-oran-0');
    expect(oranSinifi(140)).toBe('koro-oran-100');
    expect(oranSinifi(Number.NaN)).toBe('koro-oran-0');
  });

  it('grafik paleti ve logo moru iki koyu tema seçicisinde de tanımlı', () => {
    const block = (selector: string) => {
      const start = css.indexOf(`${selector} {`);
      return css.slice(start, css.indexOf('}', start));
    };
    for (const selector of [':root:not([data-theme])', "[data-theme='gece']"]) {
      const body = block(selector);
      expect(body, selector).toContain('--logo-mor: #a88cf9');
      for (const name of ['--veri-1', '--veri-5', '--veri-iz', '--veri-esik', '--sirali-4']) {
        expect(body, `${selector} ${name}`).toContain(`${name}:`);
      }
    }
    expect(css).toContain('--color-koro-logo-mor: var(--logo-mor);');
  });
});

describe('DoluIkon', () => {
  it('beş dolu çeşit, currentColor dolgu, süs', () => {
    const { container } = renderWithProviders(
      <>
        {(['ev', 'pusula', 'bilet', 'zil', 'kullanici'] as const).map((ad) => (
          <DoluIkon key={ad} ad={ad} />
        ))}
      </>,
    );
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(5);
    for (const svg of svgs) {
      expect(svg.getAttribute('fill')).toBe('currentColor');
      expect(svg.getAttribute('aria-hidden')).toBe('true');
    }
  });
});

describe('HataSayfasi', () => {
  it('404: kırpma görseli, tek h1, çocuklar', () => {
    const { container } = renderWithProviders(
      <HataSayfasi kind="bulunamadi" title="Bu sayfa yok." body="Adres yanlış olabilir.">
        <button type="button">Ana sayfaya dön</button>
      </HataSayfasi>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Bu sayfa yok.' })).toBeTruthy();
    expect(container.querySelector('[data-slot="kirpma-kapak"]')?.getAttribute('data-kadraj')).toBe(
      'sag-ses',
    );
    expect(screen.getByRole('button', { name: 'Ana sayfaya dön' })).toBeTruthy();
  });

  it('hata: ikon, istek kimliği satırı', () => {
    const { container } = renderWithProviders(
      <HataSayfasi kind="hata" title="Bir şeyler ters gitti.">
        <HataKimligi label="İstek kimliği" value="abc123" />
      </HataSayfasi>,
    );
    expect(container.querySelector('[data-slot="kirpma-kapak"]')).toBeNull();
    expect(container.querySelector('svg.lucide')).toBeTruthy();
    expect(screen.getByText('abc123').tagName).toBe('CODE');
  });
});

describe('BosDurum ve DurumKarti', () => {
  it('hata hâli role="alert" ve tek eylem', () => {
    renderWithProviders(
      <BosDurum
        kind="error"
        title="Yüklenemedi."
        action={<button type="button">Tekrar dene</button>}
      />,
    );
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('Yüklenemedi.')).toBeTruthy();
    expect(within(alert).getByRole('button', { name: 'Tekrar dene' })).toBeTruthy();
  });

  it('durum kartı: ton, başlık, metin; rol çağırandan', () => {
    const { container } = renderWithProviders(
      <DurumKarti tone="uyari" title="Onay bekliyor" role="status">
        <p>Kulüp kaydını onaylayınca bilet açılır.</p>
      </DurumKarti>,
    );
    const card = screen.getByRole('status');
    expect(card.getAttribute('data-tone')).toBe('uyari');
    expect(within(card).getByText('Onay bekliyor')).toBeTruthy();
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('İskelet', () => {
  it('yalnız ilk kart canlı (üç ses adlı), çizgiler oran sınıfıyla', () => {
    const { container } = renderWithProviders(
      <IskeletListesi count={3} liveLabel="Yükleniyor" label="Etkinlikler yükleniyor…" />,
    );
    const list = screen.getByRole('list', { name: 'Yükleniyor' });
    const cards = list.querySelectorAll('[data-slot="iskelet"]');
    expect(cards).toHaveLength(3);
    expect(cards[0]!.getAttribute('aria-hidden')).toBeNull();
    expect(cards[1]!.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('img', { name: 'Yükleniyor' })).toBeTruthy();
    expect(screen.getByText('Etkinlikler yükleniyor…')).toBeTruthy();
    expect(container.querySelectorAll('.koro-oran-80')).toHaveLength(3);
    expect(container.querySelector('[style]')).toBeNull();
  });

  it('kapaksız kart (WEB-211): çizgiler kapaksız; canlı kart yalnız üç ses ve metin; yükseklik çağıranın', () => {
    const { container } = renderWithProviders(
      <IskeletListesi
        count={2}
        liveLabel="Yükleniyor"
        label="Kulüpler yükleniyor…"
        kart={{ kapaksiz: true, className: 'h-27' }}
      />,
    );
    const [live, plain] = container.querySelectorAll('[data-slot="iskelet"]');
    expect(screen.getByText('Kulüpler yükleniyor…')).toBeTruthy();
    expect(live!.querySelector('.koro-oran-80')).toBeNull();
    expect(plain!.querySelectorAll('.koro-oran-80')).toHaveLength(1);
    expect(plain!.children).toHaveLength(1);
    expect(live!.className).toContain('h-27');
    expect(plain!.className).toContain('h-27');
  });

  it('tek kart varsayılanda süs', () => {
    const { container } = renderWithProviders(<IskeletKart />);
    expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('KoroSheet', () => {
  it('adlı pencere; Kapat ve yapışkan eylem satırı; Esc kapatır, odak açana döner', async () => {
    renderWithProviders(
      <KoroSheet>
        <KoroSheetTrigger>Filtrele</KoroSheetTrigger>
        <KoroSheetContent title="Filtreler" actions={<button type="button">Uygula</button>}>
          <p>Gövde</p>
        </KoroSheetContent>
      </KoroSheet>,
    );
    const trigger = screen.getByRole('button', { name: 'Filtrele' });
    await userEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Filtreler' });
    expect(within(dialog).getByRole('button', { name: 'Kapat' })).toBeTruthy();
    expect(dialog.querySelector('[data-slot="koro-sheet-actions"]')?.textContent).toBe('Uygula');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
