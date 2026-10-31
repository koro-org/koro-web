// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import tr from '@/messages/tr.json';
import { useApiForm } from '@/lib/forms/use-api-form';

import { ApiForm } from './api-form';
import { ClientForm, ClientSubmitButton } from './client-form';
import { SubmitButton, TextField } from './fields';

/**
 * WEB-051: hidrasyondan önce gönderilen form alanları adrese düşmez. Sunucu HTML'i (`renderToString`) tarayıcının
 * JS'siz gördüğü hâldir: form `method="post"`, `action` yok, gönder düğmesi `disabled`; hidrasyondan sonra açılır.
 */
afterEach(() => cleanup());

function providers(ui: ReactElement) {
  const client = new QueryClient();
  return (
    <NextIntlClientProvider locale="tr" messages={tr} timeZone="Europe/Istanbul">
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>
  );
}

const schema = z.object({ email: z.string(), password: z.string() });

function LoginLike({ submit }: { submit: (values: z.infer<typeof schema>) => Promise<void> }) {
  const form = useApiForm(schema, { email: '', password: '' });
  return (
    <ApiForm
      id="login"
      form={form}
      labels={{ email: 'E-posta', password: 'Parola' }}
      submit={submit}
    >
      <TextField name="email" type="email" />
      <TextField name="password" type="password" />
      <SubmitButton>Giriş yap</SubmitButton>
    </ApiForm>
  );
}

/** Sunucu HTML'ini kapsayıcıya koyar, sonra React'e hidrasyon yaptırır. */
async function serverThenHydrate(ui: ReactElement) {
  const container = document.createElement('div');
  container.innerHTML = renderToString(providers(ui));
  document.body.appendChild(container);
  const before = container.cloneNode(true) as HTMLElement;
  await act(async () => {
    render(providers(ui), { container, hydrate: true });
  });
  return { before, container };
}

describe('ClientForm / ClientSubmitButton', () => {
  it('ApiForm sunucu HTML’i: POST, action yok, düğme kapalı, JS’siz not; hidrasyonla düğme açılır', async () => {
    const errors = vi.spyOn(console, 'error');
    const { before } = await serverThenHydrate(<LoginLike submit={async () => {}} />);

    const form = before.querySelector('form')!;
    expect(form.getAttribute('method')).toBe('post');
    expect(form.hasAttribute('action')).toBe(false);
    expect(before.querySelector('button[type="submit"]')!.hasAttribute('disabled')).toBe(true);
    expect(before.querySelector('noscript')!.textContent).toContain(tr.forms.scriptRequired);
    // Parola alanı adreste görünmez kalır: yerel gönderim olsa da gövdeye gider (POST).
    expect(form.querySelector('input[type="password"]')!.getAttribute('name')).toBe('password');

    const button = screen.getByRole('button', { name: 'Giriş yap' });
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Giriş yap' }).closest('form')!.method).toBe('post');
    // Hidrasyon uyuşmazlığı yok (noscript ve disabled sunucu ile ilk istemci çiziminde aynı).
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('istemcide sonradan kurulan formda düğme baştan açık; meşgulde aria-disabled', () => {
    render(
      providers(
        <ClientForm aria-label="ara">
          <ClientSubmitButton busy>Ara</ClientSubmitButton>
        </ClientForm>,
      ),
    );
    const button = screen.getByRole('button', { name: 'Ara' });
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('form', { name: 'ara' }).getAttribute('method')).toBe('post');
  });
});
