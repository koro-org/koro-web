'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxGroup, SubmitButton } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useRouter } from '@/i18n/navigation';
import { usePutMyNotificationPreferences } from '@/lib/api/generated/endpoints/notify/notify';
import type { PreferenceDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Bildirim tercihleri (`getMyNotificationPreferences` / `putMyNotificationPreferences`): her kategori × kanal
 * çifti bir onay kutusu; yalnız değişen çiftler gönderilir. Güvenlik bildirimleri kapatılamaz (Go: 422
 * `notify.security_preference_locked`; BE-205: e-posta, mobil, uygulama içi ve tarayıcı bildirimi dahil her kanalda):
 * `security` satırının bütün kutuları kilitli ve nedeni grubun ipucunda. Ticari iletiler burada değil, izinlerde (rıza)
 * yönetilir.
 */
type Values = Record<string, Record<string, boolean>>;

const schema = z.record(z.string(), z.record(z.string(), z.boolean()));

/** Kapatılamayan kategori (Go'nun kilidi; gösterim için). */
export const LOCKED_CATEGORY = 'security';

function toValues(items: readonly PreferenceDTO[]): Values {
  const values: Values = {};
  for (const { category, channel, enabled } of items) {
    (values[category] ??= {})[channel] = enabled;
  }
  return values;
}

/** Başlangıca göre değişen çiftler (`PutPreferencesInputBody.items`). */
export function changedPreferences(
  initial: readonly PreferenceDTO[],
  values: Values,
): PreferenceDTO[] {
  return initial.flatMap((p) => {
    const enabled = values[p.category]?.[p.channel];
    return typeof enabled === 'boolean' && enabled !== p.enabled ? [{ ...p, enabled }] : [];
  });
}

export function NotificationPreferencesForm({ items }: { items: readonly PreferenceDTO[] }) {
  const t = useTranslations('settings.notifications');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const [base, setBase] = useState(items);
  const { mutateAsync } = usePutMyNotificationPreferences();
  const form = useApiForm(schema, toValues(items));
  const categories = [...new Set(items.map((p) => p.category))];
  const channelsOf = (category: string) =>
    items.filter((p) => p.category === category).map((p) => p.channel);

  return (
    <ApiForm
      id="notification-preferences"
      form={form}
      labels={Object.fromEntries(categories.map((c) => [c, t(`categories.${c}`)]))}
      submit={(values) =>
        guard(async () => {
          setSaved(false);
          const changed = changedPreferences(base, values);
          if (changed.length === 0) throw new FormMessageError('settings.notifications.noChanges');
          return okData(await mutateAsync({ data: { items: changed } }));
        })
      }
      onSuccess={(result) => {
        setBase(result.items);
        form.reset(toValues(result.items));
        setSaved(true);
        router.refresh();
      }}
    >
      <p>{t('securityHint')}</p>
      {categories.map((category) => (
        <CheckboxGroup
          key={category}
          name={category}
          hint={category === LOCKED_CATEGORY ? t('securityLocked') : undefined}
          items={channelsOf(category).map((channel) => ({
            key: channel,
            label: t(`channels.${channel}`),
            disabled: category === LOCKED_CATEGORY,
          }))}
        />
      ))}
      <SubmitButton>{t('submit')}</SubmitButton>
      <SavedStatus saved={saved} />
    </ApiForm>
  );
}
