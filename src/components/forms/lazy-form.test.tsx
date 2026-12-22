// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { lazyForm } from './lazy-form';

const Form = ({ label }: { label: string }) => <input aria-label={label} />;

it('inerken durum metni, inince form; ikinci açılış beklemez ve yeniden indirmez', async () => {
  const load = vi.fn(async () => Form);
  const Lazy = lazyForm({ name: 'deneme-1', load });
  const { client, unmount } = renderWithProviders(<Lazy label="Ad" />);
  expect(screen.getByRole('status').textContent).toBe(tr.ui.loading);
  expect(await screen.findByLabelText('Ad')).toBeTruthy();
  expect(document.activeElement).toBe(document.body); // odak taşınmaz
  unmount();
  expect(client.getQueryData(['lazy-form', 'deneme-1'])).toEqual({ Form });
  expect(load).toHaveBeenCalledTimes(1);
});

it('inemezse hata ve "Tekrar dene"; yeniden denemede odak formun kabında kalır', async () => {
  const load = vi.fn(async () => Form);
  load.mockRejectedValueOnce(new Error('ChunkLoadError'));
  const Lazy = lazyForm({
    name: 'deneme-2',
    load,
    fallback: (status) => (
      <>
        {status}
        <button type="button">Vazgeç</button>
      </>
    ),
  });
  const user = userEvent.setup();
  const { container } = renderWithProviders(<Lazy label="Ad" />);
  expect((await screen.findByRole('alert')).textContent).toContain(tr.errors.network);
  expect(screen.getByRole('button', { name: 'Vazgeç' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: tr.appShell.actions.retry }));
  expect(await screen.findByLabelText('Ad')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Vazgeç' })).toBeNull();
  expect(document.activeElement).toBe(container.querySelector('[tabindex="-1"]'));
  expect(load).toHaveBeenCalledTimes(2);
});
