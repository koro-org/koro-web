'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { ChoiceGroup, SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { dispatchChannels } from '../channels';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { createDispatch } from '@/lib/api/generated/endpoints/outreach/outreach';
import { CreateDispatchBody } from '@/lib/api/generated/zod/outreach/outreach.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

const schema = z.object({
  channels: z.preprocess(
    (value) => (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []),
    CreateDispatchBody.shape.channels,
  ),
});

/**
 * Hedefli gönderinin kitlesine bildirim (`createDispatch`, `Idempotency-Key` zorunlu; WEB-011). Gönderi başına en çok
 * bir dağıtım (409 `outreach.dispatch_exists`), gönderi yayımlanınca koşar. Kulübün bilgilendirmesi rıza istemez;
 * sponsorlu (ticari) gönderinin bildirimi yalnız ticari ileti izni olanlara, e-posta/anlık bildirimle gider (6563).
 * Sayılar yalnız yayımlanmış tahmindir. Düğme yerinde küçük bir form açar (kanallar).
 */
export function DispatchAction({
  orgId,
  kind,
  postId,
  commercial,
}: {
  orgId: string;
  kind: PanelKind;
  postId: string;
  commercial: boolean;
}) {
  const t = useTranslations('outreach.dispatchForm');
  const [open, setOpen] = useState(false);
  const [createdId, setCreatedId] = useState<string>();
  const button = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      button.current?.focus();
    }
  }, [open]);

  if (createdId) {
    return (
      <p role="status">
        {t('created')}{' '}
        <Link href={orgPanelPaths(kind, orgId).dispatch(createdId)}>{t('view')}</Link>
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        ref={button}
        onClick={() => setOpen(true)}
        className={buttonVariants({ variant: 'outline' })}
      >
        {t('open')}
      </button>
    );
  }
  return (
    <DispatchForm
      postId={postId}
      commercial={commercial}
      onCreated={setCreatedId}
      onCancel={() => {
        returnFocus.current = true;
        setOpen(false);
      }}
    />
  );
}

function DispatchForm({
  postId,
  commercial,
  onCreated,
  onCancel,
}: {
  postId: string;
  commercial: boolean;
  onCreated: (dispatchId: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('outreach.dispatchForm');
  const tChannels = useTranslations('outreach.channels');
  const tActions = useTranslations('appShell.actions');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(schema, { channels: [] });
  const id = `dispatch-${postId}`;
  return (
    <div role="group" aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`} tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </p>
      <p>{commercial ? t('commercialNote') : t('informationalNote')}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{ channels: t('channels') }}
        submit={(body) =>
          guard(async () =>
            okData(await createDispatch(postId, body, { headers: idempotency.headers(body) })),
          )
        }
        onSuccess={(dispatch) => onCreated(dispatch.dispatch_id)}
      >
        <ChoiceGroup
          name="channels"
          options={dispatchChannels(commercial).map((value) => ({
            value,
            label: tChannels(value),
          }))}
        />
        <SubmitButton>{t('submit')}</SubmitButton>
        <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
          {tActions('cancel')}
        </button>
      </ApiForm>
    </div>
  );
}
