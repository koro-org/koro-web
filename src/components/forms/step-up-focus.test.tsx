// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { expect, it, vi } from 'vitest';

import { ActionButton } from '@/components/actions/action-button';
import { getVerifyMfaMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { ApiError } from '@/lib/api/http';
import tr from '@/messages/tr.json';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { StepUpProvider } from './step-up';

/**
 * Doğrulama penceresi kapanınca odak (WEB-217). Kapanma yolları gerçek tarayıcıda (`e2e/step-up.spec.ts`); burada
 * düğmenin yerinde olmadığı durumlar.
 */
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const S = tr.security.stepUp;
const mfaRequired = () => new ApiError(403, { code: 'authz.mfa_required', status: 403 });

function Section({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(true);
  return (
    <main id="main">
      <section aria-label="Oturumlar">{shown ? children : null}</section>
      <p onClick={() => setShown(false)}>Boşalt</p>
    </main>
  );
}

async function openStepUp(run: () => Promise<unknown>, mfaEnabled = true) {
  renderWithProviders(
    <StepUpProvider mfaEnabled={mfaEnabled}>
      <Section>
        <ActionButton run={run}>Sil</ActionButton>
        <input aria-label="Ad" />
      </Section>
    </StepUpProvider>,
  );
  const user = userEvent.setup();
  const button = screen.getByRole('button', { name: 'Sil' });
  await user.click(button);
  return { user, button, inside: within(await screen.findByRole('dialog')) };
}

/** Sayfa yeniden okunmuş gibi: bölüm kalır, içindeki düğme gider (odağa dokunmadan). */
const emptySection = () => fireEvent.click(screen.getByText('Boşalt'));
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const region = () => screen.getByRole('region', { name: 'Oturumlar' });
/** Radix odağı pencere söküldükten sonraki görevde verir. */
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

it('düğme pencere açıkken DOM’dan gittiyse odak bulunduğu bölüme gider', async () => {
  const { user } = await openStepUp(() => Promise.reject(mfaRequired()));
  emptySection();
  await user.keyboard('{Escape}');
  await closed();
  await waitFor(() => expect(document.activeElement).toBe(region()));
});

it('düğme yinelenen istek bitince kalkarsa odak bölümüne geçer', async () => {
  server.use(getVerifyMfaMockHandler());
  const again = Promise.withResolvers<void>();
  const run = vi.fn().mockRejectedValueOnce(mfaRequired()).mockReturnValueOnce(again.promise);
  const { user, button, inside } = await openStepUp(run);
  await user.type(await inside.findByLabelText(S.code), '123456');
  await user.click(inside.getByRole('button', { name: S.submit }));
  await closed();
  await waitFor(() => expect(document.activeElement).toBe(button));

  await act(async () => again.resolve());
  emptySection();
  await waitFor(() => expect(document.activeElement).toBe(region()));
});

it('okur odağı taşıdıktan sonra düğme kalkarsa odağa dokunulmaz', async () => {
  const { user, button } = await openStepUp(() => Promise.reject(mfaRequired()));
  await user.keyboard('{Escape}');
  await waitFor(() => expect(document.activeElement).toBe(button));
  const field = screen.getByLabelText('Ad');
  act(() => field.focus());
  act(() => button.remove());
  await settled();
  expect(document.activeElement).toBe(field);
});

it('kurulum bağlantısı pencereyi kapatır, bekleyen istek doğrulanmadı sayılır, odak düğmeye dönmez', async () => {
  const run = vi.fn().mockRejectedValue(mfaRequired());
  const { user, inside } = await openStepUp(run, false);
  await user.click(inside.getByRole('link', { name: S.setup }));
  await closed();
  expect((await screen.findByRole('alert')).textContent).toContain('iki adımlı doğrulamayla');
  await settled();
  expect(document.activeElement).toBe(document.body);
  expect(run).toHaveBeenCalledTimes(1);
});
