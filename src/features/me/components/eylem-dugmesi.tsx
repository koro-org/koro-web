'use client';

import { useId } from 'react';

import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { type ButtonVariants, buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

import { type MeAction, runMeAction } from '../actions';

/**
 * Onaysız tek tık eylemi (koro-design: düğme + kısa bildirim; WEB-111): "Tümünü okundu say", "Sesi aç",
 * "Devam ettir". Başarıda `toast` + sayfa sunucuda yeniden çizilir; hata düğmenin altında `role="alert"`.
 */
export function EylemDugmesi({
  action,
  label,
  done,
  doneKind = 'success',
  appearance = { variant: 'secondary', size: 'sm' },
  className,
}: {
  action: MeAction;
  label: string;
  done: string;
  doneKind?: 'success' | 'info';
  appearance?: ButtonVariants;
  className?: string;
}) {
  const { tk } = useKeyTranslator();
  const router = useRouter();
  const api = useApiAction();
  const waitId = useId();
  return (
    <span className={cn('inline-flex flex-col items-start gap-1', className)}>
      <button
        type="button"
        className={buttonVariants(appearance)}
        aria-disabled={api.blocked || undefined}
        aria-describedby={api.wait > 0 ? waitId : undefined}
        onClick={async () => {
          if (api.blocked) return;
          const result = await api.run(() => runMeAction(action));
          if (!result.ok) return;
          toast[doneKind](done);
          router.refresh();
        }}
      >
        {label}
      </button>
      <RetryAfterNote id={waitId} left={api.wait} />
      {api.errorKey ? <FieldError role="alert">{tk(api.errorKey)}</FieldError> : null}
    </span>
  );
}
