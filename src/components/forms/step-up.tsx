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
import { Link } from '@/i18n/navigation';
import { verifyMfa } from '@/lib/api/generated/endpoints/identity/identity';
import { VerifyMfaBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { SECURITY_PATH } from '@/lib/routes';

import { ApiForm } from './api-form';
import { SubmitButton, TextField } from './fields';
import { focusOnMount } from './focus';
import { type RequestStepUp, StepUpContext } from './step-up-guard';

export { useMfaStepUp, useRequestStepUp, useStepUpGuard } from './step-up-guard';

const MfaEnabledContext = createContext(true);

/**
 * Doğrulama penceresi (kurallar ve kancalar `step-up-guard.ts`). `mfaEnabled` = `getMe.mfa_enabled`; verilmezse üstteki
 * sağlayıcınınki (çekmece içindeki ikinci sağlayıcı).
 */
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
