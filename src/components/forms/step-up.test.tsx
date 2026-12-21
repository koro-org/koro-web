// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getVerifyMfaMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { ApiError } from '@/lib/api/http';
import { recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { ActionButton } from '@/components/actions/action-button';

import { StepUpProvider, useStepUpGuard } from './step-up';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const mfaRequired = () => new ApiError(403, { code: 'authz.mfa_required', status: 403 });

beforeEach(() => navigationMock.router.refresh.mockReset());

describe('StepUpProvider + useStepUpGuard', () => {
  it('Go authz.mfa_required → oturum doğrulanır (verifyMfa) → eylem bir kez yinelenir', async () => {
    const verify = recorder();
    server.use(getVerifyMfaMockHandler((info) => verify.record(info)));
    const action = vi.fn().mockRejectedValueOnce(mfaRequired()).mockResolvedValueOnce(undefined);
    const done = vi.fn();
    renderWithProviders(
      <StepUpProvider>
        <ActionButton run={action} onDone={done}>
          Sil
        </ActionButton>
      </StepUpProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sil' }));

    const title = await screen.findByRole('heading', { name: 'Doğrulama kodunu gir' });
    expect(document.activeElement).toBe(title);
    await user.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await user.click(screen.getByRole('button', { name: 'Doğrula' }));

    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(action).toHaveBeenCalledTimes(2);
    expect(verify.bodies).toEqual([{ code: '123456' }]);
    expect(screen.queryByRole('heading', { name: 'Doğrulama kodunu gir' })).toBeNull();
  });

  it('hesapta doğrulama uygulaması yoksa kod istenmez, kuruluma bağlantı verilir (WEB-193)', async () => {
    const action = vi.fn().mockRejectedValue(mfaRequired());
    renderWithProviders(
      <StepUpProvider mfaEnabled={false}>
        {/* İç sağlayıcı (çekmece) bilgiyi üsttekinden alır. */}
        <StepUpProvider>
          <ActionButton run={action}>Sil</ActionButton>
        </StepUpProvider>
      </StepUpProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sil' }));
    const dialog = await screen.findByRole('dialog', { name: 'İki adımlı doğrulama gerekiyor' });
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(within(dialog).getByRole('link', { name: 'Doğrulamayı kur' }).getAttribute('href')).toBe(
      '/ayarlar/guvenlik',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Vazgeç' }));
    expect(action).toHaveBeenCalledTimes(1);
    expect((await screen.findByRole('alert')).textContent).toContain('iki adımlı doğrulamayla');
  });

  it('vazgeçilirse ilk hata gösterilir, eylem yinelenmez', async () => {
    const action = vi.fn().mockRejectedValue(mfaRequired());
    renderWithProviders(
      <StepUpProvider>
        <ActionButton run={action}>Sil</ActionButton>
      </StepUpProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sil' }));
    await user.click(await screen.findByRole('button', { name: 'Vazgeç' }));
    expect((await screen.findByRole('alert')).textContent).toContain('iki adımlı doğrulamayla');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('form koruyucusu: identity.reauth_required → sayfa verisi yenilenir (kanıt türü değişmiş olabilir), hata fırlar', async () => {
    const failure = new ApiError(403, { code: 'identity.reauth_required', status: 403 });
    const seen: unknown[] = [];
    function Probe() {
      const guard = useStepUpGuard();
      return (
        <button
          type="button"
          onClick={() => void guard(() => Promise.reject(failure)).catch((e) => seen.push(e))}
        >
          Gönder
        </button>
      );
    }
    renderWithProviders(<Probe />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Gönder' }));
    await waitFor(() => expect(seen).toEqual([failure]));
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
  });

  it('formsuz eylem (useApiAction) reauth_required’da sayfayı yenilemez, yalnız iletiyi gösterir', async () => {
    const action = vi
      .fn()
      .mockRejectedValue(new ApiError(403, { code: 'identity.reauth_required', status: 403 }));
    renderWithProviders(<ActionButton run={action}>Sil</ActionButton>);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sil' }));
    expect((await screen.findByRole('alert')).textContent).toContain('yeniden doğrulaman');
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('sağlayıcı yoksa mfa_required yalnız hata olarak gösterilir', async () => {
    const action = vi.fn().mockRejectedValue(mfaRequired());
    renderWithProviders(<ActionButton run={action}>Sil</ActionButton>);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sil' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(action).toHaveBeenCalledTimes(1);
  });
});

describe('ActionButton (ortak, components/actions)', () => {
  it('onay ister; vazgeçince istek gitmez, onaylayınca bir kez gider', async () => {
    const action = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <ActionButton run={action} confirm="Silinsin mi?">
        Sil
      </ActionButton>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sil' }));
    expect(screen.getByText('Silinsin mi?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(action).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Sil' }));
    await user.click(screen.getByRole('button', { name: 'Sil' }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
  });

  it('istek sürerken ikinci tıklama yok sayılır', async () => {
    let resolve: () => void = () => undefined;
    const action = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    renderWithProviders(<ActionButton run={action}>Sil</ActionButton>);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sil' }));
    const busy = screen.getByRole('button', { name: 'İşleniyor…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    await user.click(busy);
    resolve();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sil' })).toBeTruthy());
    expect(action).toHaveBeenCalledTimes(1);
  });
});
