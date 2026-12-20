'use client';

import { LockIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { FieldError } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { putMyNotificationPreferences } from '@/lib/api/generated/endpoints/notify/notify';
import type { PreferenceDTO } from '@/lib/api/generated/model';
import { useApiAction } from '@/lib/actions/use-api-action';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

/**
 * Bildirim tercihleri (koro-design B25 "kategori başına kart", NOTLAR §6.4; WEB-111;
 * `getMyNotificationPreferences` / `putMyNotificationPreferences`): her kategori bir kart, her kanal bir anahtar
 * (`role="switch"`, hemen etkili; kaydet düğmesi yok). Değişen tek çift gönderilir; Go'nun yanıtı kartları yeniler,
 * istek başarısızsa anahtar eski konumunda kalır ve hata kartın içinde. Güvenlik bildirimleri kapatılamaz (Go: 422
 * `notify.security_preference_locked`; BE-205: her kanalda): bu sabit tercih tek satırda açıklanır.
 * "Sipariş ve ödemeler", "Moderasyon" gibi kurum kategorileri Go döndürürse çizilir.
 * Ticari iletiler burada değil, Gizlilik › İzinler'de (rıza) yönetilir.
 */

/** Kapatılamayan kategori (Go'nun kilidi; gösterim için). */
export const LOCKED_CATEGORY = 'security';

/** Bir çiftin değişikliği (`PutPreferencesInputBody.items`: yalnız değişen). */
export function preferenceChange(item: PreferenceDTO, enabled: boolean): PreferenceDTO[] {
  return item.enabled === enabled ? [] : [{ ...item, enabled }];
}

export function NotificationPreferencesForm({ items }: { items: readonly PreferenceDTO[] }) {
  const t = useTranslations('settings.notifications');
  const [current, setCurrent] = useState(items);
  const categories = [...new Set(current.map((p) => p.category))];
  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {categories.map((category) => (
        <li key={category}>
          {category === LOCKED_CATEGORY ? (
            <p className="m-0 flex items-start gap-2 text-sm text-muted-foreground">
              <LockIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t('securityLocked')}
            </p>
          ) : (
            <CategoryCard
              title={t(`categories.${category}`)}
              items={current.filter((p) => p.category === category)}
              onSaved={setCurrent}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function CategoryCard({
  title,
  items,
  onSaved,
}: {
  title: string;
  items: readonly PreferenceDTO[];
  onSaved: (items: PreferenceDTO[]) => void;
}) {
  const t = useTranslations('settings.notifications');
  const { tk } = useKeyTranslator();
  const api = useApiAction();
  return (
    <fieldset className="m-0 flex min-w-0 flex-col rounded-koro-kart bg-card p-5 ring-[1.5px] ring-border ring-inset">
      <legend className="float-left mb-2 w-full text-lg font-bold">{title}</legend>
      {api.errorKey ? (
        <p role="alert" className="clear-both mb-2">
          <FieldError>{tk(api.errorKey)}</FieldError>
        </p>
      ) : null}
      {items.map((item, i) => (
        <PreferenceSwitch
          key={item.channel}
          label={t(`channels.${item.channel}`)}
          checked={item.enabled}
          busy={api.blocked}
          last={i === items.length - 1}
          onChange={async (enabled) => {
            if (api.blocked) return;
            const changed = preferenceChange(item, enabled);
            if (changed.length === 0) return;
            const result = await api.run(async () =>
              okData(await putMyNotificationPreferences({ items: changed })),
            );
            if (result.ok) onSaved(result.value.items);
          }}
        />
      ))}
    </fieldset>
  );
}

function PreferenceSwitch({
  label,
  checked,
  busy,
  last,
  onChange,
}: {
  label: string;
  checked: boolean;
  busy: boolean;
  last: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const labelId = useId();
  return (
    <div
      className={cn(
        'clear-both flex min-h-14 items-center justify-between gap-4 py-2',
        !last && 'border-b',
      )}
    >
      <span id={labelId} className="font-semibold">
        {label}
      </span>
      <Switch
        checked={checked}
        aria-labelledby={labelId}
        aria-disabled={busy || undefined}
        onCheckedChange={(next) => onChange(next)}
      />
    </div>
  );
}
