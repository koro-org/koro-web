// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ApiError } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { renderWithProviders } from '@/test/render';

import { ApiForm } from './api-form';
import { CheckboxField, SubmitButton, TextField } from './fields';

const schema = z.object({ title: z.string().min(1), agree: z.boolean() });

/** Yanıtı testin verdiği form: `done[i]` i. isteği bitirir. */
function setup() {
  const sent: unknown[] = [];
  const done: ((error?: unknown) => void)[] = [];
  function Form() {
    const form = useApiForm(schema, { title: 'Yaz stajı', agree: false });
    return (
      <ApiForm
        id="f"
        form={form}
        labels={{ title: 'Başlık', agree: 'Onay' }}
        submit={(values) => {
          sent.push(values);
          return new Promise<void>((resolve, reject) =>
            done.push((error) => (error ? reject(error) : resolve())),
          );
        }}
      >
        <TextField name="title" />
        <CheckboxField name="agree" />
        <div>
          <button type="button">Geri</button>
          <SubmitButton>Yayımla</SubmitButton>
        </div>
      </ApiForm>
    );
  }
  renderWithProviders(<Form />);
  return { sent, done, user: userEvent.setup() };
}

const locked = (el: Element) => el.closest('[inert]') !== null;
const title = () => screen.getByLabelText<HTMLInputElement>('Başlık');

describe('gönderim sürerken form kilidi (WEB-139)', () => {
  it('düğmeyle: alanlar ve öteki düğmeler kilitli, gönderen düğme odakta; hata gelince açılır ve özet odaklanır', async () => {
    const { done, user } = setup();
    const back = screen.getByRole('button', { name: 'Geri' });
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    await waitFor(() => expect(done).toHaveLength(1));
    expect([title(), screen.getByLabelText('Onay'), back].map(locked)).toEqual([true, true, true]);
    const submit = screen.getByRole('button', { name: 'Gönderiliyor…' });
    expect(locked(submit)).toBe(false);
    expect(document.activeElement).toBe(submit);

    done[0]!(new ApiError(503, null));
    const summary = await screen.findByRole('alert');
    expect(document.querySelector('[inert]')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(summary));
  });

  it('metin alanında Enter ile: odak alanda kalır, alan salt okunur; başarıda açılır', async () => {
    const { sent, done, user } = setup();
    await user.click(title());
    await user.keyboard(' 2{Enter}');
    await waitFor(() => expect(done).toHaveLength(1));
    expect(document.activeElement).toBe(title());
    expect(title().readOnly).toBe(true);
    expect(locked(title())).toBe(false);
    expect(locked(screen.getByLabelText('Onay'))).toBe(true);
    // Yanıt beklenirken yazılan alana girmez: ekrandaki değer gönderilenle aynı kalır.
    await user.keyboard(' 3');
    expect(title().value).toBe('Yaz stajı 2');
    expect(sent).toEqual([{ title: 'Yaz stajı 2', agree: false }]);

    done[0]!();
    await waitFor(() => expect(title().readOnly).toBe(false));
    expect(document.querySelector('[inert]')).toBeNull();
  });

  it('istemci denetiminden dönen gönderim formu kilitli bırakmaz', async () => {
    const { sent, user } = setup();
    await user.clear(title());
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    const summary = await screen.findByRole('alert');
    expect(document.querySelector('[inert]')).toBeNull();
    expect(document.activeElement).toBe(summary);
    expect(sent).toEqual([]);
  });
});
