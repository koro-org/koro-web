// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { Basamak } from './basamak';
import { Bolumlu, BolumluCubuk } from './bolumlu';
import { CizgiGrafigi, eksenTavani } from './cizgi-grafigi';
import { CubukListesi } from './cubuk-listesi';
import { OlcerListesi } from './olcer';
import { ESIK_ALTI_ORANI, oranSinifi, oranYuzdesi } from './oran';
import {
  cubukDegeri,
  dagitimSayaci,
  kitleTahmini,
  metrikSayisi,
  type Sayi,
  tamSayi,
  ulasilanKitle,
} from './sayi';
import { SayiMetni, useSayiMetni } from './sayi-metni';

const G = tr.koro.grafik;

function DuzMetin({ sayilar }: { sayilar: Sayi[] }) {
  const metin = useSayiMetni();
  return (
    <ul>
      {sayilar.map((sayi, i) => (
        <li key={i}>{metin(sayi)}</li>
      ))}
    </ul>
  );
}

/** Çubuğun boyu `koro-oran-N` sınıfıyla verilir; satır içi stil yok. */
const oranOf = (el: Element) =>
  [...el.classList].find((c) => c.startsWith('koro-oran-'))?.replace('koro-oran-', '');

describe('oran (görsel yüzde)', () => {
  it('tam sayıya yuvarlar, 0–100 arasında tutar, sıfırdan büyüğü en az %1 çizer', () => {
    expect(oranYuzdesi(150, 3400)).toBe(4);
    expect(oranYuzdesi(1800, 2400)).toBe(75);
    expect(oranYuzdesi(5, 14)).toBe(36);
    expect(oranYuzdesi(1, 1000)).toBe(1);
    expect(oranYuzdesi(0, 10)).toBe(0);
    expect(oranYuzdesi(3, 0)).toBe(0);
    expect(oranYuzdesi(12, 10)).toBe(100);
    expect(oranSinifi(3, 4)).toBe('koro-oran-75');
    expect(ESIK_ALTI_ORANI).toBe('koro-oran-4');
  });
});

describe('sayı biçimi (Go alanlarından)', () => {
  it('kitle tahmini: sayı → yaklaşık, eşik altı ya da null → 10’dan az, yok → veri yok', () => {
    expect(kitleTahmini({ count: 3400, below_threshold: false })).toEqual({
      tur: 'yaklasik',
      deger: 3400,
    });
    expect(kitleTahmini({ count: null, below_threshold: true })).toEqual({ tur: 'esikAlti' });
    expect(kitleTahmini({ count: 40, below_threshold: true })).toEqual({ tur: 'esikAlti' });
    expect(kitleTahmini(undefined)).toEqual({ tur: 'veriYok' });
  });

  it('ulaşılan kitle ve dağıtım sayacı "en az"; null yalnız koşmuş dağıtımda eşik altıdır', () => {
    expect(ulasilanKitle({ count: 1800, below_threshold: false })).toEqual({
      tur: 'enAz',
      deger: 1800,
    });
    expect(ulasilanKitle({ count: null, below_threshold: true })).toEqual({ tur: 'esikAlti' });
    expect(dagitimSayaci(850, true)).toEqual({ tur: 'enAz', deger: 850 });
    expect(dagitimSayaci(null, true)).toEqual({ tur: 'esikAlti' });
    expect(dagitimSayaci(null, false)).toEqual({ tur: 'veriYok' });
  });

  it('ana sayfa ölçüsü biçimini format alanından alır', () => {
    expect(metrikSayisi({ format: 'count', value: 6 })).toEqual({ tur: 'tam', deger: 6 });
    // Tahmin yalnız üniversitenin dönem katılımcısıdır: alt sınır, sayı yoksa 20'den az.
    expect(metrikSayisi({ format: 'estimate', value: 450 })).toEqual({ tur: 'enAz', deger: 450 });
    expect(metrikSayisi({ format: 'estimate', value: null })).toEqual({
      tur: 'esikAlti',
      esik: 20,
    });
    expect(metrikSayisi({ format: 'rate', value: 0.5 })).toEqual({ tur: 'oran', deger: 0.5 });
    expect(metrikSayisi({ format: 'rate', value: null })).toEqual({ tur: 'veriYok' });
    expect(cubukDegeri({ tur: 'oran', deger: 0.5 })).toBeUndefined();
    expect(cubukDegeri(tamSayi(3))).toBe(3);
  });

  it('metin: niteleyici ayrı öğede, sayı yerel biçimde ve değişmeden', () => {
    const { container } = renderWithProviders(
      <ul>
        <li>
          <SayiMetni sayi={{ tur: 'enAz', deger: 1800 }} niteleyiciClassName="nitel" />
        </li>
        <li>
          <SayiMetni sayi={{ tur: 'yaklasik', deger: 1250 }} birim="ogrenci" />
        </li>
        <li>
          <SayiMetni sayi={{ tur: 'esikAlti' }} />
        </li>
        <li>
          <SayiMetni sayi={{ tur: 'esikAlti', esik: 20 }} />
        </li>
        <li>
          <SayiMetni sayi={{ tur: 'oran', deger: 0.357 }} />
        </li>
        <li>
          <SayiMetni sayi={{ tur: 'veriYok' }} />
        </li>
        <li>
          <SayiMetni sayi={tamSayi(14)} />
        </li>
      </ul>,
    );
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual([
      'en az 1.800',
      'yaklaşık 1.250 öğrenci',
      G.sayi.esikAlti,
      '20’den az',
      '%35,7',
      G.sayi.veriYok,
      '14',
    ]);
    const nitel = container.querySelector('[data-niteleyici]');
    expect(nitel?.textContent).toBe('en az');
    expect(nitel?.classList.contains('nitel')).toBe(true);
  });

  it('düz metin karşılığı (aria-label) aynı; İngilizcede de niteleyici sayıdan önce', () => {
    renderWithProviders(
      <DuzMetin
        sayilar={[{ tur: 'enAz', deger: 2400 }, { tur: 'esikAlti' }, { tur: 'esikAlti', esik: 20 }]}
      />,
    );
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'en az 2.400',
      '10’dan az',
      '20’den az',
    ]);
    cleanup();
    renderWithProviders(<DuzMetin sayilar={[{ tur: 'yaklasik', deger: 3400 }]} />, {
      locale: 'en',
    });
    expect(screen.getByRole('listitem').textContent).toBe('about 3,400');
  });
});

describe('CubukListesi', () => {
  const satirlar = [
    {
      anahtar: 'a',
      ad: 'Kariyer kulübü',
      deger: kitleTahmini({ count: 3400, below_threshold: false }),
    },
    { anahtar: 'b', ad: 'ODTÜ', deger: kitleTahmini({ count: 150, below_threshold: false }) },
    { anahtar: 'c', ad: 'Sabancı', deger: kitleTahmini({ count: null, below_threshold: true }) },
  ];

  it('en büyüğe göre boy, eşik altı taralı sabit boy, değer yazılı, temsili notu ve tablo', () => {
    const { container } = renderWithProviders(
      <CubukListesi
        baslik="Kitle büyüklükleri"
        satirlar={satirlar}
        tablo={{ ad: 'Kitle', deger: 'Tahmin' }}
      />,
    );
    const figure = screen.getByRole('figure', { name: 'Kitle büyüklükleri' });
    const rows = within(figure).getAllByRole('listitem');
    expect(rows.map((li) => li.textContent)).toEqual([
      'Kariyer kulübüyaklaşık 3.400',
      'ODTÜyaklaşık 150',
      'Sabancı10’dan az',
    ]);
    const bars = rows.map((li) => li.querySelector('[aria-hidden] > span')!);
    expect(bars.map(oranOf)).toEqual(['100', '4', '4']);
    expect(bars[2]!.className).toContain('repeating-linear-gradient');
    expect(bars[0]!.className).not.toContain('repeating-linear-gradient');
    expect(within(figure).getByText(G.temsili)).toBeTruthy();

    const table = within(figure).getByRole('table', { name: 'Kitle büyüklükleri' });
    expect(within(figure).getByText(G.tabloOlarakGor).tagName).toBe('SUMMARY');
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((th) => th.textContent),
    ).toEqual(['Kariyer kulübü', 'ODTÜ', 'Sabancı']);
    expect(
      within(table)
        .getAllByRole('cell')
        .map((td) => td.textContent),
    ).toEqual(['yaklaşık 3.400', 'yaklaşık 150', '10’dan az']);
    expect(container.innerHTML).not.toMatch(/style=/);
  });

  it('kesin sayılarda not yok; sıfır değer sıfır boy; boş listede hiçbir şey çizilmez', () => {
    renderWithProviders(
      <CubukListesi
        baslik="Gönderim durumları"
        satirlar={[
          { anahtar: 'completed', ad: 'Tamamlandı', deger: tamSayi(2) },
          { anahtar: 'failed', ad: 'Gönderilemedi', deger: tamSayi(0) },
        ]}
        tablo={{ ad: 'Durum', deger: 'Sayı' }}
      />,
    );
    const figure = screen.getByRole('figure');
    expect(within(figure).queryByText(G.temsili)).toBeNull();
    const bars = within(figure)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('[aria-hidden] > span')!);
    expect(bars.map(oranOf)).toEqual(['100', '0']);

    const empty = renderWithProviders(
      <CubukListesi satirlar={[]} tablo={{ ad: 'Durum', deger: 'Sayı' }} />,
    );
    expect(empty.container.innerHTML).toBe('');
  });
});

describe('Basamak', () => {
  it('sıra numarası süs, adım rengi sıralı, eşik altı adım taralı ve "10’dan az"', () => {
    renderWithProviders(
      <Basamak
        baslik="Staj günleri hatırlatması"
        adimlar={[
          {
            anahtar: 'eligible',
            ad: 'Hedeflenen',
            deger: ulasilanKitle({ count: 120, below_threshold: false }),
          },
          {
            anahtar: 'consented',
            ad: 'İzin veren',
            deger: ulasilanKitle({ count: 60, below_threshold: false }),
          },
          {
            anahtar: 'sent',
            ad: 'Ulaşan',
            deger: ulasilanKitle({ count: null, below_threshold: true }),
          },
        ]}
        tablo={{ ad: 'Adım', deger: 'Kişi' }}
      />,
    );
    const figure = screen.getByRole('figure', { name: 'Staj günleri hatırlatması' });
    const steps = within(figure).getAllByRole('listitem');
    expect(steps.map((li) => li.textContent)).toEqual([
      '1Hedeflenenen az 120',
      '2İzin verenen az 60',
      '3Ulaşan10’dan az',
    ]);
    expect(steps[0]!.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    const bars = steps.map((li) => li.querySelector('span[aria-hidden] > span')!);
    expect(bars.map(oranOf)).toEqual(['100', '50', '4']);
    expect(bars[0]!.className).toContain('bg-(--sirali-1)');
    expect(bars[1]!.className).toContain('bg-(--sirali-2)');
    expect(bars[2]!.className).toContain('repeating-linear-gradient');
    expect(within(figure).getByText(G.temsili)).toBeTruthy();
    expect(
      within(within(figure).getByRole('table'))
        .getAllByRole('cell')
        .map((td) => td.textContent),
    ).toEqual(['en az 120', 'en az 60', '10’dan az']);
  });
});

describe('Bolumlu', () => {
  const parcalar = [
    { anahtar: 'pending', ad: 'Teslim bekliyor', deger: 1 },
    { anahtar: 'marked', ad: 'Onayını bekliyor', deger: 3 },
    { anahtar: 'fulfilled', ad: 'Teslim edildi', deger: 1 },
    { anahtar: 'disputed', ad: 'İtirazlı', deger: 0 },
    { anahtar: 'cancelled', ad: 'İptal edildi', deger: 0 },
  ];

  it('çubuk role=img + bütün parçaları sayan ad; sıfır parça çizilmez; gösterge ad + sayı', () => {
    const { container } = renderWithProviders(
      <Bolumlu
        etiket="Teslim durumları"
        parcalar={parcalar}
        palet="teslim"
        tablo={{ ad: 'Teslim durumu', deger: 'Sayı' }}
      />,
    );
    const label =
      'Teslim durumları: Teslim bekliyor 1, Onayını bekliyor 3, Teslim edildi 1, İtirazlı 0, İptal edildi 0';
    const bar = screen.getByRole('img', { name: label });
    expect([...bar.children].map(oranOf)).toEqual(['20', '60', '20']);
    expect(bar.children[1]!.className).toContain('bg-(--sirali-3)');

    const legend = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(legend).toEqual([
      'Teslim bekliyor 1',
      'Onayını bekliyor 3',
      'Teslim edildi 1',
      'İtirazlı 0',
      'İptal edildi 0',
    ]);
    expect(screen.getByRole('table', { name: label })).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/style=/);
  });

  it('ince çubuk tek başına; toplam sıfırsa boş iz', () => {
    renderWithProviders(
      <BolumluCubuk
        etiket="Teslim"
        parcalar={[{ anahtar: 'pending', ad: 'Teslim bekliyor', deger: 0 }]}
        olcu="ince"
      />,
    );
    const bar = screen.getByRole('img', { name: 'Teslim: Teslim bekliyor 0' });
    expect(bar.children).toHaveLength(0);
    expect(bar.className).toContain('h-1.5');
  });
});

describe('OlcerListesi', () => {
  it('kalan / toplam, süreli hakta bitiş, bitmiş hakta boş çubuk ve kullanım tablosu', () => {
    renderWithProviders(
      <OlcerListesi
        baslik="Paket kullanımı"
        olcerler={[
          { anahtar: 'targeted_post', ad: 'Hedefli gönderi', kullanilan: 1, toplam: 5, kalan: 4 },
          {
            anahtar: 'discovery_access',
            ad: 'Keşif erişimi',
            kullanilan: 1,
            toplam: 1,
            kalan: 0,
            bitis: '2027-02-28T20:59:59Z',
          },
        ]}
        tablo={{ ad: 'Hak' }}
      />,
    );
    const figure = screen.getByRole('figure', { name: 'Paket kullanımı' });
    const items = within(figure).getAllByRole('listitem');
    expect(items[0]!.textContent).toBe('Hedefli gönderiKalan 4 / 5');
    expect(items[1]!.textContent).toContain('Kalan 0 / 1');
    expect(items[1]!.textContent).toContain('28 Şubat 2027 tarihine kadar');
    expect(oranOf(items[0]!.querySelector('[aria-hidden] > span')!)).toBe('80');
    expect(oranOf(items[1]!.querySelector('[aria-hidden] > span')!)).toBe('0');

    const table = within(figure).getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Hak', G.olcer.kullanilan, G.olcer.toplam, G.olcer.kalanBaslik]);
    expect(
      within(table)
        .getAllByRole('cell')
        .map((td) => td.textContent),
    ).toEqual(['1', '5', '4', '1', '1', '0']);
  });
});

describe('CizgiGrafigi', () => {
  it('eksen tavanı en büyük değerin üstündeki yuvarlak sayı', () => {
    expect([0, 1, 6, 42, 80, 100, 860, 1118].map(eksenTavani)).toEqual([
      1, 2, 8, 50, 100, 150, 1000, 1500,
    ]);
  });

  it('parçalar ayrı çizgi, tek ölçüm nokta, gizli yer taralı kutu; satır içi stil yok', () => {
    const { container } = renderWithProviders(
      <CizgiGrafigi
        baslik="Haftalar"
        etiket="Çizgi grafik."
        enSag={4}
        sayi={String}
        uclar={['ilk', 'son']}
        seriler={[
          {
            anahtar: 'a',
            ad: 'Aktif',
            parcalar: [
              [
                { x: 0, y: 10 },
                { x: 1, y: 20 },
              ],
              [{ x: 4, y: 40 }],
            ],
          },
        ]}
        esikAlti={{ ad: G.sayi.esikAlti, yerler: [2] }}
        tablo={null}
      />,
    );
    const paths = [...screen.getByRole('img').querySelectorAll('[data-seri] path')].map((path) =>
      path.getAttribute('d'),
    );
    // Tavan 50: 10 → %80, 20 → %60, 40 → %20 (yukarıdan).
    expect(paths).toEqual(['M0 80L25 60', 'M100 20h0.01', 'M100 20h0.01']);
    const hidden = container.querySelectorAll('[data-esik-alti]');
    expect([...hidden].map(oranOf)).toEqual(['50']);
    expect(screen.getByRole('listitem').textContent).toBe(G.sayi.esikAlti);
    expect(container.innerHTML).not.toContain('style=');
  });
});
