import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

// cmdk liste yüksekliği için ResizeObserver ve scrollIntoView kullanır; jsdom'da yok.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= () => {};

/** Aramalı seçiciden (`Combobox`) seçim: aç, yaz, satırı tıkla. */
export async function pickOption(user: UserEvent, label: string, search: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }));
  const popup = await screen.findByRole('dialog');
  await user.type(within(popup).getByRole('combobox'), search);
  await user.click(within(popup).getByRole('option', { name: option }));
}
