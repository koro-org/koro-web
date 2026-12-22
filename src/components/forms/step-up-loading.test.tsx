// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ActionButton } from '@/components/actions/action-button';
import { getVerifyMfaMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { ApiError } from '@/lib/api/http';
import tr from '@/messages/tr.json';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { StepUpProvider } from './step-up';
import { useMfaStepUp } from './step-up-guard';

/**
 * Doğrulama formu pencere açılınca iner (WEB-214). İnme her testte elle yürütülür: `load` modülün yerine geçer
 * (`import('./step-up-form').then((module) => module.StepUpForm)` dönen sözü bekler).
 */
const download = vi.hoisted(() => ({ load: vi.fn<(form: unknown) => unknown>() }));
vi.mock('./step-up-form', async (original) => {
  const { StepUpForm } = await original<typeof import('./step-up-form')>();
  return {
    get StepUpForm() {
      return download.load(StepUpForm);
    },
  };
});
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const S = tr.security.stepUp;
const RETRY = tr.appShell.actions.retry;
const mfaRequired = () => new ApiError(403, { code: 'authz.mfa_required', status: 403 });
const failed = () => Promise.reject(new Error('ChunkLoadError'));

/** Sonradan bitirilen indirme. */
function slowDownload() {
  const { promise, resolve } = Promise.withResolvers<void>();
  download.load.mockImplementation((form) => promise.then(() => form));
  return resolve;
}

/** "Sil" ilk istekte `authz.mfa_required` alır, doğrulanınca başarılı olur. */
async function openStepUp(mfaEnabled = true) {
  const verify = recorder();
  server.use(getVerifyMfaMockHandler((info) => verify.record(info)));
  const action = vi.fn().mockRejectedValueOnce(mfaRequired()).mockResolvedValue(undefined);
  const done = vi.fn();
  renderWithProviders(
    <StepUpProvider mfaEnabled={mfaEnabled}>
      <ActionButton run={action} onDone={done}>
        Sil
      </ActionButton>
    </StepUpProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Sil' }));
  const dialog = await screen.findByRole('dialog');
  return { user, action, done, verify, dialog, inside: within(dialog) };
}
type Opened = Awaited<ReturnType<typeof openStepUp>>;

async function verifyCode({ user, inside }: Opened) {
  await user.type(await inside.findByLabelText(S.code), '123456');
  await user.click(inside.getByRole('button', { name: S.submit }));
}

/** Vazgeçilmiş sayılır: ilk hata görünür, istek yinelenmez, düğme yeniden basılabilir (söz askıda değil). */
async function expectGivenUp({ action, done, verify }: Opened) {
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect((await screen.findByRole('alert')).textContent).toContain('iki adımlı doğrulamayla');
  expect(screen.getByRole('button', { name: 'Sil' }).getAttribute('aria-disabled')).toBeNull();
  expect(action).toHaveBeenCalledTimes(1);
  expect(done).not.toHaveBeenCalled();
  expect(verify.bodies).toEqual([]);
}

const CLOSE: readonly [string, (opened: Opened) => Promise<void>][] = [
  ['Vazgeç', ({ user, inside }) => user.click(inside.getByRole('button', { name: S.cancel }))],
  ['Kapat', ({ user, inside }) => user.click(inside.getByRole('button', { name: tr.ui.close }))],
  ['Escape', ({ user }) => user.keyboard('{Escape}')],
];

beforeEach(() => {
  download.load.mockReset();
  download.load.mockImplementation((form) => form);
});

describe('doğrulama formu pencere açılınca iner (WEB-214)', () => {
  it('pencere açılmadan indirilmez', async () => {
    renderWithProviders(
      <StepUpProvider>
        <p>Sayfa</p>
      </StepUpProvider>,
    );
    await screen.findByText('Sayfa');
    expect(download.load).not.toHaveBeenCalled();
  });

  it('inerken başlık odakta, alan yok; inince odak yerinde, kodla istek bir kez yinelenir', async () => {
    const arrive = slowDownload();
    const opened = await openStepUp();
    const { inside, action, done, verify } = opened;
    const title = inside.getByRole('heading', { name: S.title });
    expect(document.activeElement).toBe(title);
    expect(inside.getByRole('status').textContent).toBe(tr.ui.loading);
    expect(inside.queryByRole('textbox')).toBeNull();
    expect(inside.queryByRole('button', { name: S.submit })).toBeNull();

    arrive();
    expect(await inside.findByLabelText(S.code)).toBeTruthy();
    expect(inside.queryByRole('status')).toBeNull();
    expect(document.activeElement).toBe(title);
    expect(action).toHaveBeenCalledTimes(1);

    await verifyCode(opened);
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(action).toHaveBeenCalledTimes(2);
    expect(verify.bodies).toEqual([{ code: '123456' }]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('inemezse hata ve "Tekrar dene"; yeniden inince akış aynı, istek doğrulanmadan yinelenmez', async () => {
    download.load.mockImplementationOnce(failed);
    const opened = await openStepUp();
    const { user, inside, action, done } = opened;
    expect((await inside.findByRole('alert')).textContent).toContain(tr.errors.network);
    expect(inside.queryByRole('textbox')).toBeNull();

    // Yine inemedi.
    download.load.mockImplementationOnce(failed);
    await user.click(inside.getByRole('button', { name: RETRY }));
    await waitFor(() => expect(download.load).toHaveBeenCalledTimes(2));
    await user.click(await inside.findByRole('button', { name: RETRY }));
    await inside.findByLabelText(S.code);
    expect(inside.queryByRole('alert')).toBeNull();
    expect(opened.dialog.contains(document.activeElement)).toBe(true);
    expect(action).toHaveBeenCalledTimes(1);

    await verifyCode(opened);
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(action).toHaveBeenCalledTimes(2);
  });

  it.each(CLOSE)('inemeyince %s vazgeçmedir', async (_, close) => {
    download.load.mockImplementation(failed);
    const opened = await openStepUp();
    await opened.inside.findByRole('alert');
    await close(opened);
    await expectGivenUp(opened);
  });

  it.each(CLOSE)(
    'inerken %s vazgeçmedir; form sonra inse de istek yinelenmez',
    async (_, close) => {
      const arrive = slowDownload();
      const opened = await openStepUp();
      await close(opened);
      await expectGivenUp(opened);
      arrive();
      await waitFor(() => expect(download.load).toHaveBeenCalledTimes(1));
      await expectGivenUp(opened);
    },
  );

  it('inemeyip kapatılan pencere yeniden açılınca yine indirmeyi dener ve yine kod ister', async () => {
    download.load.mockImplementationOnce(failed);
    const opened = await openStepUp();
    await opened.inside.findByRole('alert');
    await opened.user.keyboard('{Escape}');
    await expectGivenUp(opened);

    opened.action.mockRejectedValueOnce(mfaRequired());
    await opened.user.click(screen.getByRole('button', { name: 'Sil' }));
    const again = { ...opened, inside: within(await screen.findByRole('dialog')) };
    await verifyCode(again);
    await waitFor(() => expect(opened.done).toHaveBeenCalledTimes(1));
    expect(download.load).toHaveBeenCalledTimes(2);
    // İlk deneme + ikinci deneme + doğrulamadan sonraki tek yineleme.
    expect(opened.action).toHaveBeenCalledTimes(3);
  });

  it('uygulaması kurulu olmayan hesapta kurulum bağlantısı indirme beklemez', async () => {
    download.load.mockImplementation(failed);
    const opened = await openStepUp(false);
    const { inside, user } = opened;
    expect(inside.getByRole('link', { name: S.setup }).getAttribute('href')).toBe(
      '/ayarlar/guvenlik',
    );
    expect(download.load).not.toHaveBeenCalled();
    await user.click(inside.getByRole('button', { name: S.cancel }));
    await expectGivenUp(opened);
  });

  it('pencere açıkken sayfadan ayrılınca bekleyen istek askıda kalmaz, yinelenmez', async () => {
    slowDownload();
    const failure = mfaRequired();
    const run = vi.fn().mockRejectedValue(failure);
    const result = vi.fn();
    function Probe() {
      const stepUp = useMfaStepUp();
      return (
        <button type="button" onClick={() => void stepUp(run).catch(result)}>
          Gönder
        </button>
      );
    }
    const { unmount } = renderWithProviders(
      <StepUpProvider>
        <Probe />
      </StepUpProvider>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Gönder' }));
    await screen.findByRole('dialog');
    expect(result).not.toHaveBeenCalled();
    unmount();
    await waitFor(() => expect(result).toHaveBeenCalledWith(failure));
    expect(run).toHaveBeenCalledTimes(1);
  });
});
