'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { FieldError } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

import { runMeAction } from '../../me/actions';

/**
 * Takip edilen kuruluşun bildirim anahtarı (koro-design B22 "Bildirimler", WEB-111): hemen etkili (`followOrg`
 * `{ notify }`, idempotent). Görünür etiket "Bildirimler", erişilebilir ad kuruluşun adıyla. Hata anahtarın altında;
 * istek başarısızsa anahtar eski konumunda kalır.
 */
export function BildirimAnahtari({
  orgId,
  name,
  initial,
}: {
  orgId: string;
  name: string;
  initial: boolean;
}) {
  const t = useTranslations('follows.myClubs');
  const { tk } = useKeyTranslator();
  const api = useApiAction();
  const [on, setOn] = useState(initial);
  const labelId = useId();
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center gap-3.5">
        <span id={labelId} className="text-sm text-muted-foreground" aria-hidden="true">
          {t('notifications')}
        </span>
        <Switch
          checked={on}
          aria-label={t('notificationsOf', { name })}
          aria-disabled={api.blocked || undefined}
          onCheckedChange={async (next) => {
            if (api.blocked) return;
            const result = await api.run(() =>
              runMeAction({ kind: 'followNotify', orgId, notify: next }),
            );
            if (result.ok) setOn(next);
          }}
        />
      </span>
      {api.errorKey ? <FieldError role="alert">{tk(api.errorKey)}</FieldError> : null}
    </span>
  );
}
