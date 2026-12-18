// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { Checkbox } from './checkbox';
import { Combobox } from './combobox';
import { createDataTableColumnHelper, DataTable } from './data-table';
import { fieldClasses } from './field';
import { Spinner } from './spinner';
import { Switch } from './switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';
import { toast, Toaster } from './toast';
import { UcSes } from './uc-ses';

type Row = { id: string; name: string; count: number };
const col = createDataTableColumnHelper<Row>();
const columns = [
  col.accessor('name', { header: 'Ad', meta: { rowHeader: true } }),
  col.accessor('count', { header: 'Sayı', meta: { align: 'end' } }),
];
const ROWS: Row[] = [
  { id: '1', name: 'Şehir', count: 3 },
  { id: '2', name: 'Çevre', count: 10 },
  { id: '3', name: 'Ağaç', count: 1 },
];

const rowNames = () => screen.getAllByRole('rowheader').map((cell) => cell.textContent);

describe('DataTable (WEB-093)', () => {
  it('başlığa tıklayınca sıralar, aria-sort günceller', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DataTable
        caption="Kaynaklar"
        columns={columns}
        data={ROWS}
        getRowId={(r) => r.id}
        rowLabel={(r) => r.name}
      />,
    );
    expect(screen.getByRole('table', { name: 'Kaynaklar' })).toBeTruthy();
    expect(rowNames()).toEqual(['Şehir', 'Çevre', 'Ağaç']);
    await user.click(screen.getByRole('button', { name: 'Ad' }));
    expect(rowNames()).toEqual(['Ağaç', 'Çevre', 'Şehir']);
    expect(screen.getByRole('columnheader', { name: 'Ad' }).getAttribute('aria-sort')).toBe(
      'ascending',
    );
    await user.click(screen.getByRole('button', { name: 'Sayı' }));
    // Sayı sütunu: değerce (10 > 3 > 1); ilk tıklama sayılarda azalan başlar.
    const order = rowNames();
    expect([order[0], order[2]].sort()).toEqual(['Ağaç', 'Çevre'].sort());
  });

  it('satır seçimi toplu eylem çubuğunu açar, temizle kapatır', async () => {
    const user = userEvent.setup();
    const seen: string[][] = [];
    renderWithProviders(
      <DataTable
        caption="Kaynaklar"
        columns={columns}
        data={ROWS}
        getRowId={(r) => r.id}
        rowLabel={(r) => r.name}
        bulkActions={(rows) => (
          <button type="button" onClick={() => seen.push(rows.map((r) => r.name))}>
            Onayla
          </button>
        )}
      />,
    );
    expect(screen.queryByText('1 seçili')).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'Çevre satırını seç' }));
    expect(screen.getByText('1 seçili')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Onayla' }));
    expect(seen).toEqual([['Çevre']]);
    await user.click(screen.getByRole('checkbox', { name: tr.ui.selectAll }));
    expect(screen.getByText('3 seçili')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: tr.ui.clearSelection }));
    expect(screen.queryByText(/seçili$/)).toBeNull();
  });

  it('boş ve yükleniyor hâlleri', () => {
    const first = renderWithProviders(
      <DataTable
        caption="K"
        columns={columns}
        data={[]}
        getRowId={(r) => r.id}
        rowLabel={(r) => r.name}
        empty="Henüz kaynak yok."
      />,
    );
    expect(screen.getByText('Henüz kaynak yok.')).toBeTruthy();
    first.unmount();
    renderWithProviders(
      <DataTable
        caption="K"
        columns={columns}
        data={[]}
        getRowId={(r) => r.id}
        rowLabel={(r) => r.name}
        loading
      />,
    );
    expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe(tr.ui.loading);
  });
});

describe('Tabs', () => {
  it('ok tuşlarıyla gezinir, yalnız seçili panel görünür', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Tabs defaultValue="a">
        <TabsList aria-label="Bölümler">
          <TabsTrigger value="a">Genel</TabsTrigger>
          <TabsTrigger value="b">Üyeler</TabsTrigger>
          <TabsTrigger value="c" disabled>
            Kapalı
          </TabsTrigger>
        </TabsList>
        <TabsContent value="a">A paneli</TabsContent>
        <TabsContent value="b">B paneli</TabsContent>
      </Tabs>,
    );
    const general = screen.getByRole('tab', { name: 'Genel' });
    expect(general.getAttribute('aria-selected')).toBe('true');
    expect(general.tabIndex).toBe(0);
    expect(screen.getByRole('tab', { name: 'Üyeler' }).tabIndex).toBe(-1);
    expect(screen.getByRole('tabpanel', { name: 'Genel' }).textContent).toBe('A paneli');
    await user.tab();
    expect(document.activeElement).toBe(general);
    await user.keyboard('{ArrowRight}');
    const members = screen.getByRole('tab', { name: 'Üyeler' });
    expect(document.activeElement).toBe(members);
    expect(members.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('B paneli');
    // Kapalı sekme atlanır: sondan başa döner.
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(general);
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(members);
  });
});

describe('Switch ve Checkbox', () => {
  it('anahtar aria-checked ile durum söyler', async () => {
    const user = userEvent.setup();
    const changes: boolean[] = [];
    renderWithProviders(<Switch aria-label="E-posta" onCheckedChange={(v) => changes.push(v)} />);
    const control = screen.getByRole('switch', { name: 'E-posta' });
    expect(control.getAttribute('aria-checked')).toBe('false');
    await user.click(control);
    expect(control.getAttribute('aria-checked')).toBe('true');
    expect(changes).toEqual([true]);
  });

  it('onay kutusu kısmi hâli DOM özelliğiyle', () => {
    renderWithProviders(<Checkbox aria-label="Tümü" indeterminate onChange={() => {}} />);
    expect((screen.getByRole('checkbox', { name: 'Tümü' }) as HTMLInputElement).indeterminate).toBe(
      true,
    );
  });
});

describe('Combobox düğmesi (WEB-141)', () => {
  const props = { options: [], value: '', onChange: () => {}, label: 'Sektör', id: 'sektor' };

  it('alan sınıfının `block`u düğmenin `flex`ini ezmez: ok yazının yanında', () => {
    renderWithProviders(
      <Combobox
        {...props}
        placeholder="Seç"
        className={fieldClasses.control}
        aria-label="Sektör"
      />,
    );
    const classes = screen.getByRole('combobox', { name: 'Sektör' }).className.split(' ');
    expect(classes).toContain('flex');
    expect(classes).not.toContain('block');
  });

  it('seçim yokken ipucu soluk; `empty` seçeneği bir seçimdir, soluk değil', () => {
    renderWithProviders(
      <>
        <Combobox {...props} placeholder="Seç" />
        <Combobox {...props} placeholder="Tüm sektörler" empty="Tüm sektörler" />
      </>,
    );
    expect(screen.getByText('Seç').className).toContain('text-muted-foreground');
    expect(screen.getByText('Tüm sektörler').className).not.toContain('text-muted-foreground');
  });
});

describe('toast', () => {
  it('Toaster yalnız istemcide çizilir; başarı ve hata bildirimi, kapatma', () => {
    renderWithProviders(<Toaster />);
    act(() => {
      toast.success('Kaynak eklendi');
      toast.error('Kaydedilemedi', { description: 'Yeniden dene.' });
    });
    const region = screen.getByRole('region');
    expect(within(region).getByText('Kaynak eklendi')).toBeTruthy();
    expect(within(region).getByText('Kaydedilemedi')).toBeTruthy();
    const close = within(region).getAllByRole('button', { name: tr.ui.toastClose });
    fireEvent.click(close[0]!);
    expect(within(region).queryByText('Kaynak eklendi')).toBeNull();
    act(() => toast.dismiss());
    expect(within(region).queryByText('Kaydedilemedi')).toBeNull();
  });
});

describe('UcSes ve Spinner', () => {
  it('adı varsa görsel, yoksa süs; Spinner metni durum olarak söyler', () => {
    renderWithProviders(
      <>
        <UcSes animated label="Yükleniyor" />
        <Spinner label="Kaydediliyor" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Yükleniyor' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Kaydediliyor');
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });
});
