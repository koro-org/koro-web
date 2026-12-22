// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { KoroSheet, KoroSheetContent } from '@/components/koro/koro-sheet';
import { renderWithProviders } from '@/test/render';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from './alert-dialog';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './dialog';
import { Sheet, SheetContent, SheetTitle } from './sheet';

/** Ortak pencereler tetikleyicisiz açılınca da odağı geri verir (WEB-219); ekranlar `e2e/return-focus.spec.ts`'te. */
type WindowProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  children?: ReactNode;
};

const WINDOWS: readonly [string, (props: WindowProps) => ReactNode][] = [
  [
    'Dialog',
    ({ open, onOpenChange, children, ...content }) => (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent aria-describedby={undefined} {...content}>
          <DialogTitle>Pencere</DialogTitle>
          {children}
        </DialogContent>
      </Dialog>
    ),
  ],
  [
    'AlertDialog',
    ({ open, onOpenChange, children, ...content }) => (
      <AlertDialog open={open} onOpenChange={onOpenChange}>
        <AlertDialogContent {...content}>
          <AlertDialogTitle>Pencere</AlertDialogTitle>
          <AlertDialogDescription>Emin misin?</AlertDialogDescription>
          <AlertDialogCancel>Vazgeç</AlertDialogCancel>
          {children}
        </AlertDialogContent>
      </AlertDialog>
    ),
  ],
  [
    'Sheet',
    ({ open, onOpenChange, children, ...content }) => (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent aria-describedby={undefined} {...content}>
          <SheetTitle>Pencere</SheetTitle>
          {children}
        </SheetContent>
      </Sheet>
    ),
  ],
  [
    'KoroSheet',
    ({ open, onOpenChange, children, ...content }) => (
      <KoroSheet open={open} onOpenChange={onOpenChange}>
        <KoroSheetContent title="Pencere" {...content}>
          {children}
        </KoroSheetContent>
      </KoroSheet>
    ),
  ],
];
const ConfirmWindow = WINDOWS[1]![1];

const windows = () => [...screen.queryAllByRole('dialog'), ...screen.queryAllByRole('alertdialog')];
const closed = () => waitFor(() => expect(windows()).toEqual([]));
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

describe.each(WINDOWS)('%s, tetikleyicisiz', (_, Window) => {
  function Page({ onCloseAutoFocus }: { onCloseAutoFocus?: (event: Event) => void }) {
    const [open, setOpen] = useState(false);
    return (
      <main id="main">
        <button type="button" onClick={() => setOpen(true)}>
          Aç
        </button>
        <Window
          open={open}
          onOpenChange={setOpen}
          {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})}
        />
      </main>
    );
  }

  it('kapanınca odak açan düğmeye döner, her açılışta', async () => {
    renderWithProviders(<Page />);
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'Aç' });
    for (let round = 0; round < 2; round += 1) {
      await user.click(button);
      expect(document.activeElement).not.toBe(button);
      await user.keyboard('{Escape}');
      await closed();
      await waitFor(() => expect(document.activeElement).toBe(button));
    }
  });

  it('çağıranın kendi `onCloseAutoFocus`’u varsa karışılmaz', async () => {
    const own = vi.fn((event: Event) => event.preventDefault());
    renderWithProviders(<Page onCloseAutoFocus={own} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Aç' }));
    await user.keyboard('{Escape}');
    await closed();
    await waitFor(() => expect(own).toHaveBeenCalledTimes(1));
    await settled();
    expect(document.activeElement).toBe(document.body);
  });
});

/** Satırı silen onay penceresi: açan düğme satırıyla birlikte kalkar. */
function List({ names }: { names: readonly string[] }) {
  const [items, setItems] = useState(names);
  const [asked, setAsked] = useState<string>();
  return (
    <main id="main">
      <section aria-label="Kayıtlar">
        <ul>
          {items.map((name) => (
            <li key={name}>
              <button type="button" onClick={() => setAsked(name)}>
                {name} sil
              </button>
            </li>
          ))}
        </ul>
      </section>
      <ConfirmWindow
        open={asked !== undefined}
        onOpenChange={(open) => (open ? undefined : setAsked(undefined))}
      >
        <button
          type="button"
          onClick={() => {
            setItems((all) => all.filter((name) => name !== asked));
            setAsked(undefined);
          }}
        >
          Onayla
        </button>
      </ConfirmWindow>
    </main>
  );
}

it.each([
  ['aradaki satır → sonraki', ['a', 'b', 'c'], 'b', () => screen.getAllByRole('listitem')[1]],
  ['son satır → önceki', ['a', 'b', 'c'], 'c', () => screen.getAllByRole('listitem')[1]],
  ['tek satır → bölüm', ['a'], 'a', () => screen.getByRole('region', { name: 'Kayıtlar' })],
] as const)('satır silinince odak: %s', async (_, names, target, expected) => {
  renderWithProviders(<List names={names} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `${target} sil` }));
  await user.click(screen.getByRole('button', { name: 'Onayla' }));
  await closed();
  await waitFor(() => expect(document.activeElement).toBe(expected()));
});

it('satır yerinde kalıp düğmesi yeniden kurulursa odak yeni düğmede', async () => {
  function Row() {
    const [open, setOpen] = useState(false);
    return (
      <ul>
        <li>
          <button key={String(open)} type="button" onClick={() => setOpen(true)}>
            Aç
          </button>
          <button type="button">Başka</button>
          <ConfirmWindow open={open} onOpenChange={setOpen} />
        </li>
      </ul>
    );
  }
  renderWithProviders(<Row />);
  const user = userEvent.setup();
  const button = screen.getByRole('button', { name: 'Aç' });
  await user.click(button);
  await user.keyboard('{Escape}');
  await closed();
  expect(button.isConnected).toBe(false);
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Aç' })),
  );
});

it('tetikleyicili pencerede odağı Radix tetikleyiciye verir', async () => {
  renderWithProviders(
    <Dialog>
      <DialogTrigger>Aç</DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Pencere</DialogTitle>
      </DialogContent>
    </Dialog>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Aç' }));
  await user.keyboard('{Escape}');
  await closed();
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Aç'));
});
