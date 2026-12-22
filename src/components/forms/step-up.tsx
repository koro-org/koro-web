'use client';

import { useTranslations } from 'next-intl';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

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
import { fieldClasses } from '@/components/ui/field';
import { Link } from '@/i18n/navigation';
import { SECURITY_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { focusOnMount } from './focus';
import { lazyForm } from './lazy-form';
import type { StepUpFormProps } from './step-up-form';
import { type RequestStepUp, StepUpContext } from './step-up-guard';

export { useMfaStepUp, useRequestStepUp, useStepUpGuard } from './step-up-guard';

const MfaEnabledContext = createContext(true);

/**
 * Doğrulama penceresi (kurallar ve kancalar `step-up-guard.ts`). `mfaEnabled` = `getMe.mfa_enabled`; verilmezse üstteki
 * sağlayıcınınki (çekmece içindeki ikinci sağlayıcı).
 *
 * Oturumlu her sayfanın kabuğundadır; kod formu (zod, react-hook-form) bu yüzden pencere açılınca iner (WEB-214).
 * İnerken ve inemezse pencere kapatılabilir. Kapanmanın her yolu (Vazgeç, Kapat, Escape, sayfadan ayrılma) bekleyen
 * isteğe "doğrulanmadı" der; `true` yalnız `verifyMfa` başarılıysa döner.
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
  const finish = useCallback((verified: boolean) => {
    pending.current?.(verified);
    pending.current = null;
    setOpen(false);
  }, []);
  useEffect(() => () => finish(false), [finish]);

  return (
    <StepUpContext.Provider value={request}>
      <MfaEnabledContext.Provider value={enabled}>
        <Dialog open={open} onOpenChange={(next) => (next ? undefined : finish(false))}>
          <DialogContent className="max-w-md" onOpenAutoFocus={(event) => event.preventDefault()}>
            {enabled ? <StepUpCode onDone={finish} /> : <StepUpSetup />}
          </DialogContent>
        </Dialog>
        {children}
      </MfaEnabledContext.Provider>
    </StepUpContext.Provider>
  );
}

const StepUpForm = lazyForm<StepUpFormProps>({
  name: 'step-up',
  load: () => import('./step-up-form').then((module) => module.StepUpForm),
  fallback: (status, { onDone }) => <StepUpWaiting status={status} onDone={onDone} />,
});

function StepUpCode({ onDone }: StepUpFormProps) {
  const t = useTranslations('security.stepUp');
  return (
    <>
      <DialogHeader>
        <DialogTitle tabIndex={-1} ref={focusOnMount}>
          {t('title')}
        </DialogTitle>
        <DialogDescription>{t('intro')}</DialogDescription>
      </DialogHeader>
      <StepUpForm onDone={onDone} />
    </>
  );
}

/** Form inerken ve inemezse: durum ve Vazgeç. Alanın ve gönder düğmesinin yeri boş durur, pencere sonra oynamaz. */
function StepUpWaiting({ status, onDone }: StepUpFormProps & { status: ReactNode }) {
  const t = useTranslations('security.stepUp');
  return (
    <div>
      <div className="grid *:[grid-area:1/1]">
        <div aria-hidden="true" className={cn(fieldClasses.root, 'invisible mb-0')}>
          <span className={fieldClasses.label}>{t('code')}</span>
          <span className={fieldClasses.control} />
        </div>
        <div>{status}</div>
      </div>
      <DialogFooter className="mt-4">
        <Button variant="secondary" onClick={() => onDone(false)}>
          {t('cancel')}
        </Button>
        <span aria-hidden="true" className={buttonVariants({ className: 'invisible' })}>
          {t('submit')}
        </span>
      </DialogFooter>
    </div>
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
