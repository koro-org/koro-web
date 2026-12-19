// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Activity } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { ADMIN_PATHS } from '@/lib/routes';

import { ListMain, ListReturnLink, ListReturnProvider } from './list-return';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const list = ADMIN_PATHS.finance.orders;
const detail = ADMIN_PATHS.finance.order('0190a000-0000-7000-8000-00000000000a');
const listUrl = list + '?durum=awaiting_payment';

function Screen({ open }: { open: boolean }) {
  return (
    <ListReturnProvider>
      <Activity mode={open ? 'hidden' : 'visible'}>
        <ListMain source={{ path: list, query: { durum: 'awaiting_payment', kurulus: undefined } }}>
          <a href={detail} onClick={(e) => e.preventDefault()}>
            Listedeki sipariş
          </a>
          <input defaultValue="OZEL-KOD" />
          <a href={detail} onClick={(e) => e.preventDefault()}>
            <span>Bulunan sipariş</span>
          </a>
        </ListMain>
      </Activity>
      {open ? <ListReturnLink href={list} label="Siparişlere dön" className="" /> : null}
    </ListReturnProvider>
  );
}

it('doğrudan açılan ayrıntı, adresteki süzgeç ve dönüş hedefini dikkate almaz', () => {
  window.history.replaceState(null, '', detail + '?durum=paid&next=https://example.org');
  render(<Screen open />);
  expect(screen.getByRole('link').getAttribute('href')).toBe(list);
});

it('geri ve ileri gezinmede açılan satıra döner, sorgu ve form verilerini taşımaz', async () => {
  const source = { key: 'liste', index: 0 };
  const target = { key: 'sipariş', index: 1 };
  const nav = Object.assign(new EventTarget(), {
    currentEntry: source,
    entries: () => [source, target],
  });
  vi.stubGlobal('navigation', nav);
  vi.stubGlobal('scrollY', 752);
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});

  window.history.replaceState(null, '', listUrl + '&ek=atla');
  const { rerender } = render(<Screen open={false} />);
  const result = screen.getByRole('link', { name: 'Bulunan sipariş' });
  fireEvent.click(screen.getByText('Bulunan sipariş'));

  for (const step of [1, 2]) {
    nav.currentEntry = target;
    window.history.replaceState(null, '', detail);
    rerender(<Screen open />);
    const link = screen.getByRole('link', { name: 'Siparişlere dön' });
    expect(link.getAttribute('href')).toBe(listUrl);
    fireEvent.click(link);
    expect(back).toHaveBeenCalledTimes(step);

    nav.currentEntry = source;
    window.history.replaceState(null, '', listUrl);
    rerender(<Screen open={false} />);
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(step));
    expect(document.activeElement).toBe(result);
    expect(scroll).toHaveBeenCalledWith({ top: 752, behavior: 'instant' });
  }

  nav.currentEntry = target;
  nav.entries = () => [{ key: 'başka', index: 0 }, target];
  window.history.replaceState(null, '', detail);
  rerender(<Screen open />);
  expect(screen.getByRole('link').getAttribute('href')).toBe(list);
});

it('gezinme API’si yoksa tek adımlık dönüşte de bellekteki sonuç ve odak korunur', async () => {
  vi.stubGlobal('navigation', undefined);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
  window.history.replaceState(null, '', listUrl + '&ek=atla');
  const { rerender } = render(<Screen open={false} />);
  const row = screen.getByRole('link', { name: 'Bulunan sipariş' });
  fireEvent.click(row);
  window.history.pushState(null, '', detail);
  rerender(<Screen open />);
  const link = screen.getByRole('link');
  expect(link.getAttribute('href')).toBe(listUrl);
  fireEvent.click(link);
  expect(back).toHaveBeenCalledOnce();
  window.history.replaceState(null, '', listUrl);
  rerender(<Screen open={false} />);
  await waitFor(() => expect(document.activeElement).toBe(row));
  expect(screen.getByDisplayValue('OZEL-KOD')).toBeTruthy();
});
