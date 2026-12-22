// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { getGetNoticeVersionMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import {
  getAcceptTermsMockHandler,
  getGetMeMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import type { MeDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { idempotencyKeeper, IDEMPOTENCY_HEADER } from '@/lib/idempotency';
import { termsNotice } from '@/test/fixtures/notices';
import { recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { TermsPromptProvider } from './terms-prompt';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ID = termsNotice.notice_version_id;
const BOX = 'Kullanım koşullarını okudum, kabul ediyorum';
const PROMPT = 'Kullanım koşullarını kabul et';
const termsRequired = () =>
  new ApiError(403, { code: 'consent.terms_acceptance_required', status: 403 });
const meWith = (terms: MeDTO['terms']) => ({ terms }) as MeDTO;
const required = meWith({ acceptance_required: true, current_notice_version_id: ID });

function useTermsBackend(me: MeDTO = required) {
  const accepts = recorder();
  server.use(
    getGetMeMockHandler(me),
    getGetNoticeVersionMockHandler(termsNotice),
    getAcceptTermsMockHandler(async (info) => {
      await accepts.record(info);
      return { acceptance_required: false, current_notice_version_id: ID };
    }),
  );
  return accepts;
}

/** İlk çağrısı (ve `times` kadar) 403 alan eylem; her çağrıda gövdeye bağlı Idempotency-Key'i kaydeder. */
function gatedAction(times = 1) {
  const keeper = idempotencyKeeper();
  const keys: string[] = [];
  const run = vi.fn(async () => {
    keys.push(keeper.headers({ event_id: 'e1' })[IDEMPOTENCY_HEADER]!);
    if (run.mock.calls.length <= times) throw termsRequired();
    return 'ok';
  });
  return { run, keys };
}

async function accept(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('checkbox', { name: BOX }));
  await user.click(screen.getByRole('button', { name: 'Kabul et ve devam et' }));
}

beforeEach(() => navigationMock.router.refresh.mockReset());

describe('TermsPromptProvider + useApiAction (formsuz eylem)', () => {
  it('403 consent.terms_acceptance_required → kabul diyaloğu → acceptTerms → eylem bir kez, aynı Idempotency-Key ile yinelenir', async () => {
    const accepts = useTermsBackend();
    const { run, keys } = gatedAction();
    const done = vi.fn();
    renderWithProviders(
      <TermsPromptProvider>
        <ActionButton run={run} onDone={done}>
          Kaydol
        </ActionButton>
      </TermsPromptProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kaydol' }));

    const title = await screen.findByRole('heading', { level: 2, name: PROMPT });
    expect(document.activeElement).toBe(title);
    expect(await screen.findByText('Sürüm: 2026.10.01')).toBeTruthy();
    await accept(user);

    await waitFor(() => expect(done).toHaveBeenCalledWith('ok'));
    expect(run).toHaveBeenCalledTimes(2);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    expect(accepts.bodies).toEqual([{ notice_version_id: ID }]);
    expect(screen.queryByRole('heading', { name: PROMPT })).toBeNull();
  });

  it('vazgeçilirse ilk hata gösterilir, eylem yinelenmez', async () => {
    const accepts = useTermsBackend();
    const { run } = gatedAction(Infinity);
    renderWithProviders(
      <TermsPromptProvider>
        <ActionButton run={run}>Kaydol</ActionButton>
      </TermsPromptProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kaydol' }));
    await screen.findByRole('heading', { name: PROMPT });
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Devam etmek için güncel kullanım koşullarını kabul etmelisin.',
    );
    expect(run).toHaveBeenCalledTimes(1);
    expect(accepts.bodies).toEqual([]);
    expect(screen.queryByRole('heading', { name: PROMPT })).toBeNull();
  });

  it('yineleme de 403 alırsa diyalog yeniden açılmaz, hata gösterilir (sonsuz döngü yok)', async () => {
    const accepts = useTermsBackend();
    const { run } = gatedAction(Infinity);
    renderWithProviders(
      <TermsPromptProvider>
        <ActionButton run={run}>Kaydol</ActionButton>
      </TermsPromptProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kaydol' }));
    await accept(user);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Devam etmek için güncel kullanım koşullarını kabul etmelisin.',
    );
    expect(run).toHaveBeenCalledTimes(2);
    expect(accepts.bodies).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: PROMPT })).toBeNull();
  });

  it('Go artık kabul istemiyorsa (başka sekmede kabul edildi) diyalog açılmadan bir kez yinelenir', async () => {
    useTermsBackend(meWith({ acceptance_required: false, current_notice_version_id: ID }));
    const { run } = gatedAction();
    const done = vi.fn();
    renderWithProviders(
      <TermsPromptProvider>
        <ActionButton run={run} onDone={done}>
          Kaydol
        </ActionButton>
      </TermsPromptProvider>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kaydol' }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(run).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('heading', { name: PROMPT })).toBeNull();
  });

  it('yayımlı sürüm yoksa diyalog açılmaz, hata gösterilir', async () => {
    useTermsBackend(meWith({ acceptance_required: true }));
    const { run } = gatedAction(Infinity);
    renderWithProviders(
      <TermsPromptProvider>
        <ActionButton run={run}>Kaydol</ActionButton>
      </TermsPromptProvider>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kaydol' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('form indirilemezse diyalog açılmaz, ilk hata gösterilir (WEB-211)', async () => {
    useTermsBackend();
    const { run } = gatedAction(Infinity);
    vi.doMock('./terms-acceptance', () => {
      throw new Error('parça indirilemedi');
    });
    try {
      renderWithProviders(
        <TermsPromptProvider>
          <ActionButton run={run}>Kaydol</ActionButton>
        </TermsPromptProvider>,
      );
      await userEvent.setup().click(screen.getByRole('button', { name: 'Kaydol' }));
      expect((await screen.findByRole('alert')).textContent).toContain(
        'Devam etmek için güncel kullanım koşullarını kabul etmelisin.',
      );
      expect(run).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('heading', { name: PROMPT })).toBeNull();
    } finally {
      vi.doUnmock('./terms-acceptance');
    }
  });

  it('sağlayıcı yoksa hata olduğu gibi gösterilir (en)', async () => {
    const { run } = gatedAction(Infinity);
    renderWithProviders(<ActionButton run={run}>Join</ActionButton>, { locale: 'en' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Join' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Accept the current terms of use to continue.',
    );
    expect(run).toHaveBeenCalledTimes(1);
  });
});

const formSchema = z.object({});

function GatedForm({
  submit,
  onSuccess,
}: {
  submit: () => Promise<string>;
  onSuccess: (r: string) => void;
}) {
  const form = useApiForm(formSchema, {});
  return (
    <ApiForm id="gated" form={form} labels={{}} submit={submit} onSuccess={onSuccess}>
      <SubmitButton>Kaydet</SubmitButton>
    </ApiForm>
  );
}

describe('TermsPromptProvider + ApiForm (form gönderimi)', () => {
  it('gönderim 403 alırsa kabulden sonra bir kez yinelenir (en)', async () => {
    useTermsBackend();
    const { run } = gatedAction();
    const onSuccess = vi.fn();
    renderWithProviders(
      <TermsPromptProvider>
        <GatedForm submit={run} onSuccess={onSuccess} />
      </TermsPromptProvider>,
      { locale: 'en' },
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Accept the terms of use' }),
    ).toBeTruthy();
    await user.click(
      await screen.findByRole('checkbox', { name: 'I have read and accept the terms of use' }),
    );
    await user.click(screen.getByRole('button', { name: 'Accept and continue' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('ok', {}));
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('vazgeçilirse hata özeti Go iletisini gösterir, gönderim yinelenmez', async () => {
    useTermsBackend();
    const { run } = gatedAction(Infinity);
    const onSuccess = vi.fn();
    renderWithProviders(
      <TermsPromptProvider>
        <GatedForm submit={run} onSuccess={onSuccess} />
      </TermsPromptProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await user.click(await screen.findByRole('button', { name: 'Vazgeç' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Devam etmek için güncel kullanım koşullarını kabul etmelisin.',
    );
    expect(run).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
