'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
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
        <div role="group" aria-labelledby={questionId}>
          <p id={questionId}>{confirm}</p>
          <button
            type="button"
            ref={focusOnMount}
            aria-disabled={action.pending || undefined}
            onClick={() => void fire()}
          >
            {action.pending ? t('working') : t('confirm', { action: children })}
          </button>
          <button
            type="button"
            onClick={() => {
              returnFocus.current = true;
              setConfirming(false);
            }}
          >
            {t('cancel')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          ref={button}
          aria-disabled={action.pending || undefined}
          onClick={() => (confirm ? setConfirming(true) : void fire())}
        >
          {action.pending ? t('working') : children}
        </button>
      )}
      {action.errorKey ? <p role="alert">{tk(action.errorKey)}</p> : null}
    </>
  );
}
