'use client';

import { useTranslations } from 'next-intl';
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { z } from 'zod';

import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Link, useRouter } from '@/i18n/navigation';
import { verifyMfa } from '@/lib/api/generated/endpoints/identity/identity';
import { VerifyMfaBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { SECURITY_PATH } from '@/lib/routes';

import { ApiForm } from './api-form';
import { SubmitButton, TextField } from './fields';
import { focusOnMount } from './focus';

/**
 * Go'nun cevabına göre ek doğrulama (03 §6.2; gerçek karar her istekte Go'da):
 *
 * - `authz.mfa_required` (403): MFA isteyen bir rol oturum açıldıktan sonra geldi; oturum `verifyMfa` ile
 *   doğrulanır (kurtarma kodu kabul edilmez), ardından istek **bir kez** yeniden gönderilir. Doğrulama
 *   `StepUpProvider`'ın açtığı penceredir (form içinde form yok, sayfa yerinden oynamaz; WEB-193); vazgeçilirse ilk
 *   hata gösterilir. Hesapta doğrulama uygulaması kurulu değilse (`mfaEnabled`) kod istenmez, kuruluma bağlantı verilir.
 * - `identity.reauth_required` (403): istenen kanıt türü değişti (ör. başka oturumda MFA açıldı); sayfa verisi
 *   yenilenir (`router.refresh()`), form doğru kanıt alanını gösterir, hata iletisi kalır. Kanıt (parola/TOTP)
 *   formda baştan istenir: Go'nun `reauth` hız sınıfı (5 istek / 15 dk) kanıtsız deneme isteğini de sayar.
 *
 * Kullanım: formda `const guard = useStepUpGuard();` → `submit={(values) => guard(async () => …)}` (istek fonksiyonu
 * yinelenebilsin diye argümansız); formsuz eylemde (`ActionButton`, `MeActionButton`, `ToggleAction`) `useApiAction`
 * bunu kendisi yapar (`useMfaStepUp`). Sağlayıcı yoksa (testler, oturumsuz sayfalar) adım atlanır.
 */
type RequestStepUp = () => Promise<boolean>;

const StepUpContext = createContext<RequestStepUp | null>(null);
const MfaEnabledContext = createContext(true);

/** `mfaEnabled` = `getMe.mfa_enabled`; verilmezse üstteki sağlayıcınınki (çekmece içindeki ikinci sağlayıcı). */
export function StepUpProvider({
  mfaEnabled,
  children,
}: {
  mfaEnabled?: boolean;
  children: ReactNode;
}) {
  const inherited = useContext(MfaEnabledContext);
  const enabled = mfaEnabled ?? inherited;
  const [open, setOpen] = useState(false);
  const pending = useRef<((verified: boolean) => void) | null>(null);

  const request = useCallback<RequestStepUp>(
    () =>
      new Promise<boolean>((resolve) => {
        pending.current?.(false);
        pending.current = resolve;
        setOpen(true);
      }),
    [],
  );
  const finish = (verified: boolean) => {
    pending.current?.(verified);
    pending.current = null;
    setOpen(false);
  };

  return (
    <StepUpContext.Provider value={request}>
      <MfaEnabledContext.Provider value={enabled}>
        <Dialog open={open} onOpenChange={(next) => (next ? undefined : finish(false))}>
          <DialogContent className="max-w-md" onOpenAutoFocus={(event) => event.preventDefault()}>
            {enabled ? <StepUpForm onDone={finish} /> : <StepUpSetup />}
          </DialogContent>
        </Dialog>
        {children}
      </MfaEnabledContext.Provider>
    </StepUpContext.Provider>
  );
}

/**
 * Doğrulama penceresini doğrudan açar (`true` = oturum doğrulandı): istek dışında MFA isteyen ekran (ör. sunucu okuması
 * `authz.mfa_required` döndü; org paneli, WEB-010) sonrasında sayfayı yeniler. Sağlayıcı yoksa `null`.
 */
export function useRequestStepUp(): RequestStepUp | null {
  return useContext(StepUpContext);
}

/**
 * Yalnız `authz.mfa_required` adımı (yönlendirici gerekmez): formsuz eylemler (`useApiAction`) bunu kullanır.
 * Sağlayıcı yoksa çağrı olduğu gibi geçer.
 */
export function useMfaStepUp() {
  const requestStepUp = useContext(StepUpContext);
  return useCallback(
    async <R,>(run: () => Promise<R>): Promise<R> => {
      try {
        return await run();
      } catch (error) {
        const code = error instanceof ApiError ? error.code : undefined;
        if (code === 'authz.mfa_required' && requestStepUp && (await requestStepUp())) {
          return run();
        }
        throw error;
      }
    },
    [requestStepUp],
  );
}

/** Formlar için: `useMfaStepUp` + `identity.reauth_required` → sayfa verisi yenilenir. */
export function useStepUpGuard() {
  const stepUp = useMfaStepUp();
  const router = useRouter();
  return useCallback(
    async <R,>(run: () => Promise<R>): Promise<R> => {
      try {
        return await stepUp(run);
      } catch (error) {
        if (error instanceof ApiError && error.code === 'identity.reauth_required')
          router.refresh();
        throw error;
      }
    },
    [stepUp, router],
  );
}

const stepUpSchema = z.object({ code: filled(VerifyMfaBody.shape.code) });

function StepUpForm({ onDone }: { onDone: (verified: boolean) => void }) {
  const t = useTranslations('security.stepUp');
  const form = useApiForm(stepUpSchema, { code: '' });
  return (
    <>
      <DialogHeader>
        <DialogTitle tabIndex={-1} ref={focusOnMount}>
          {t('title')}
        </DialogTitle>
        <DialogDescription>{t('intro')}</DialogDescription>
      </DialogHeader>
      <ApiForm
        id="step-up"
        form={form}
        labels={{ code: t('code') }}
        // Ham fonksiyon (mutation önbelleği yok); kod yalnız bu isteğin gövdesinde.
        submit={async (data) => okData(await verifyMfa(data))}
        onSuccess={() => onDone(true)}
      >
        <TextField
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          spellCheck={false}
          autoCapitalize="off"
          required
        />
        <DialogFooter className="mt-4">
          <Button variant="secondary" onClick={() => onDone(false)}>
            {t('cancel')}
          </Button>
          <SubmitButton>{t('submit')}</SubmitButton>
        </DialogFooter>
      </ApiForm>
    </>
  );
}

/** Doğrulama uygulaması kurulu değil: kod sorulmaz (Go `verifyMfa` kabul etmez), sonraki adım kurulum. */
function StepUpSetup() {
  const t = useTranslations('security.stepUp');
  return (
    <>
      <DialogHeader>
        <DialogTitle tabIndex={-1} ref={focusOnMount}>
          {t('setupTitle')}
        </DialogTitle>
        <DialogDescription>{t('setupIntro')}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">{t('cancel')}</Button>
        </DialogClose>
        <Link href={SECURITY_PATH} className={buttonVariants()}>
          {t('setup')}
        </Link>
      </DialogFooter>
    </>
  );
}
