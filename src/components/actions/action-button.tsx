'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { noticeVariants } from '@/components/ui/notice';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

/**
 * Stilsiz eylem düğmesi (`useApiAction`). Geri alınamaz ya da sonucu ağır eylemde (`confirm`) ilk tık yerinde bir onay
 * sorusu açar; soru ve "Evet" düğmesi grup olarak duyurulur, odak "Evet"e geçer, vazgeçince düğmeye döner. İstek
 * sürerken düğme `aria-disabled` (odak kaybolmasın diye `disabled` değil). Hata `role="alert"` ile düğmenin altında.
 */
export function ActionButton<T>({
  run,
  children,
  confirm,
  onDone,
}: {
  run: () => Promise<T>;
  /** Düğme metni (eylemin adı, ör. "Takibi bırak"). */
  children: string;
  /** Onay sorusu; verilirse eylem ikinci adımda ("Evet, …" = `children`) çalışır. */
  confirm?: string;
  onDone?: (value: T) => void | Promise<void>;
}) {
  const t = useTranslations('appShell.actions');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const [confirming, setConfirming] = useState(false);
  const returnFocus = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const questionId = useId();

  useEffect(() => {
    if (!confirming && returnFocus.current) {
      returnFocus.current = false;
      button.current?.focus();
    }
  }, [confirming]);

  const fire = async () => {
    const result = await action.run(run);
    setConfirming(false);
    if (result.ok) await onDone?.(result.value);
  };

  return (
    <>
      {confirming ? (
        <div
          role="group"
          aria-labelledby={questionId}
          className={noticeVariants({ variant: 'warning', className: 'flex flex-col gap-3' })}
        >
          <p id={questionId}>{confirm}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              ref={focusOnMount}
              className={buttonVariants({ variant: 'destructive' })}
              aria-disabled={action.pending || undefined}
              onClick={() => void fire()}
            >
              {action.pending ? t('working') : t('confirm', { action: children })}
            </button>
            <button
              type="button"
              className={buttonVariants({ variant: 'outline' })}
              onClick={() => {
                returnFocus.current = true;
                setConfirming(false);
              }}
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          ref={button}
          className={buttonVariants({ variant: 'outline' })}
          aria-disabled={action.pending || undefined}
          onClick={() => (confirm ? setConfirming(true) : void fire())}
        >
          {action.pending ? t('working') : children}
        </button>
      )}
      {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
    </>
  );
}
