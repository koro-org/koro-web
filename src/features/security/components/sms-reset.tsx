'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import {
  disableSmsPasswordReset,
  enableSmsPasswordReset,
} from '@/lib/api/generated/endpoints/identity/identity';
import type { PhoneDTO } from '@/lib/api/generated/model';
import { EnableSmsPasswordResetBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '../reauth';

/**
 * "SMS ile parola sıfırlama" tercihi (BE-186, WEB-074). Varsayılan kapalı; e-posta standart yoldur. Metin riski açık
 * söyler: açınca telefon hattına erişen kişi parolayı sıfırlayabilir. Açma ve kapatma yeniden doğrulama ister. Go
 * izin vermiyorsa (`sms_reset_allowed=false`) form yok, yalnız neden (rol ya da kurum adı yazılmaz). Açık tercih her
 * durumda kapatılabilir. Alanlar yalnız burada ve `PhoneSection`'da okunur: adres, log, analitik, giriş öncesi ekran
 * yok (`secrets.test.ts`).
 */
const schema = (kind: ReauthKind) =>
  z.object({ reauth: reauthSchema(EnableSmsPasswordResetBody.shape.reauth, kind) });

const subscribeNever = () => () => {};

/** Tarih gelecekte mi: sunucu çiziminde saat okunmaz (gelecek sayılır), hidrasyondan sonra düzelir. */
function useIsFuture(iso: string | undefined): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => iso !== undefined && Date.now() < Date.parse(iso),
    () => iso !== undefined,
  );
}

export function SmsReset({
  phone,
  reauth,
  onChanged,
}: {
  phone: PhoneDTO;
  reauth: ReauthKind;
  onChanged: (enabled: boolean) => void;
}) {
  const t = useTranslations('security.smsReset');
  const format = useFormatter();
  const reauthLabels = useReauthLabels(reauth);
  const guard = useStepUpGuard();
  const router = useRouter();
  const form = useApiForm(schema(reauth), { reauth: EMPTY_REAUTH });
  const enabled = phone.sms_reset_enabled;
  const activeFrom = phone.sms_reset_active_from;
  const waiting = useIsFuture(enabled ? activeFrom : undefined);

  if (!enabled && !phone.sms_reset_allowed) {
    return (
      <SectionCard aria-labelledby="sms-reset-title">
        <h3 id="sms-reset-title">{t('title')}</h3>
        <p>{t('statusOff')}</p>
        <p>{phone.sms_mfa_enabled ? t('blockedSmsMfa') : t('blockedRole')}</p>
      </SectionCard>
    );
  }

  const send = async (data: z.output<ReturnType<typeof schema>>) => {
    try {
      await guard(async () =>
        okData(await (enabled ? disableSmsPasswordReset(data) : enableSmsPasswordReset(data))),
      );
    } catch (error) {
      // Sayfa verisi eski: başka oturumda rol geldi ya da numara kalktı; bölüm doğru durumu göstersin.
      if (
        error instanceof ApiError &&
        (error.code === 'identity.sms_reset_not_allowed' ||
          error.code === 'identity.phone_not_verified')
      )
        router.refresh();
      throw error;
    }
  };

  return (
    <SectionCard aria-labelledby="sms-reset-title">
      <h3 id="sms-reset-title">{t('title')}</h3>
      <p>
        {!enabled
          ? t('statusOff')
          : waiting && activeFrom
            ? t('statusWaiting', {
                date: format.dateTime(new Date(activeFrom), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })
            : t('statusOn')}
      </p>
      <p>{t('risk')}</p>
      <p>{t('wait')}</p>
      <p>{t('totp')}</p>
      <ApiForm
        id="sms-reset"
        form={form}
        labels={reauthLabels}
        submit={send}
        onSuccess={() => onChanged(!enabled)}
      >
        <ReauthField kind={reauth} />
        <SubmitButton>{enabled ? t('disable') : t('enable')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
