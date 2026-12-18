'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm, fieldId } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { LinkRow } from '@/components/ui/link-row';
import { Link, useRouter } from '@/i18n/navigation';
import { adminOptOutSocialAccount } from '@/lib/api/generated/endpoints/ingest/ingest';
import type { SocialOptOutDTO } from '@/lib/api/generated/model';
import { AdminOptOutSocialAccountBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { OPT_OUT_PLATFORMS } from '../list';

const FORM_ID = 'ingest-opt-out';
const C = AdminOptOutSocialAccountBody.shape;
const schema = z.object({ platform: C.platform, handle: filled(C.handle) });
type OptOutBody = z.output<typeof schema>;

/**
 * Hesabı okumayı durdur (`adminOptOutSocialAccount`, pad; WEB-133): hesap ya da takvim sahibinin isteği. Çıkış, bir
 * yönetici geri alana kadar geçerlidir (`OptOutList`, BE-253). Go çıkışı kaydeder, ada bağlı kaynakları `optout` ile
 * durdurur (açılamaz, yeniden eklenemez: 422 `ingest.account_opted_out`), yayındaki ve bekleyen kayıtları gizler, afiş
 * kopyalarını siler; geri alma bunları kendiliğinden açmaz, bu yüzden istek ancak onay penceresinden sonra gider. Go
 * adın platformun biçimine uyduğunu denetler (422 `body.handle` → alanda platformun kuralı), hesabın var olduğunu
 * denetlemez: kaynak bulunmadıysa sonuç bunu söyler. Ad yalnız istek gövdesinde ve bu bileşenin belleğinde; adrese
 * yazılmaz.
 */
export function OptOutForm() {
  const t = useTranslations('admin.ingest.optOut');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [result, setResult] = useState<SocialOptOutDTO>();
  const [asking, setAsking] = useState<{ body: OptOutBody; answer: (yes: boolean) => void }>();
  const form = useApiForm(schema, { handle: '' });
  const platform = useWatch({ control: form.control, name: 'platform' });
  // Seçim yokken ("" boş seçenek) genel ad ve ipucu.
  const field = OPT_OUT_PLATFORMS.find((value) => value === platform) ?? 'none';
  const invalid = field === 'youtube' || field === 'luma' ? field : 'other';

  const confirmed = (body: OptOutBody) =>
    new Promise<boolean>((resolve) => setAsking({ body, answer: resolve }));
  const answer = (yes: boolean) => {
    asking?.answer(yes);
    setAsking(undefined);
  };

  return (
    <>
      <p className="mt-0 mb-4 text-sm text-muted-foreground">{t('intro')}</p>
      {result ? <OptOutResult result={result} /> : null}
      <ApiForm
        id={FORM_ID}
        form={form}
        labels={{ platform: t('platform'), handle: t(`handle.${field}`) }}
        invalidMessages={{ handle: `admin.ingest.optOut.invalid.${invalid}` }}
        submit={async (body) => {
          if (!(await confirmed(body))) return null;
          setResult(undefined);
          return guard(async () =>
            okData(await adminOptOutSocialAccount(body, { headers: idempotency.headers(body) })),
          );
        }}
        onSuccess={(done) => {
          if (!done) return;
          idempotency.reset();
          form.reset();
          setResult(done);
          router.refresh();
        }}
      >
        <SelectField
          name="platform"
          empty={t('choose')}
          options={OPT_OUT_PLATFORMS.map((value) => ({ value, label: t(`platforms.${value}`) }))}
          required
        />
        <TextField
          name="handle"
          hint={t(`hints.${field}`)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          required
        />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
      <AlertDialog open={asking !== undefined} onOpenChange={(open) => !open && answer(false)}>
        {asking ? (
          <AlertDialogContent
            // Pencereyi düğme değil form açar: kapanınca odak alana döner.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              document.getElementById(fieldId(FORM_ID, 'handle'))?.focus();
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle className="break-words">
                {t('dialog.title', { handle: asking.body.handle.trim() })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t('dialog.description', { platform: t(`platforms.${asking.body.platform}`) })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <ul className="m-0 flex list-disc flex-col gap-1 ps-5 text-sm">
              <li>{t('dialog.sources')}</li>
              <li>{t('dialog.events')}</li>
              <li>{t('dialog.promoted')}</li>
              <li>{t('dialog.kept')}</li>
            </ul>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('dialog.cancel')}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => answer(true)}>
                {t('dialog.confirm')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    </>
  );
}

/** Go'nun yanıtı: neyin durduğu ve gizlendiği; hiç kaynak yoksa adı denetleme uyarısı. */
function OptOutResult({ result }: { result: SocialOptOutDTO }) {
  const t = useTranslations('admin.ingest.optOut');
  return (
    <ResultPanel title={result.created ? t('result.created') : t('result.existing')}>
      <p className="my-1 text-sm font-medium break-words">
        {t(`platforms.${result.platform}`)} · {result.handle}
      </p>
      <p className="my-1 text-sm">
        {t('result.counts', { sources: result.sources_paused, events: result.events_hidden })}
      </p>
      {result.events_hidden > 0 ? <p className="my-1 text-sm">{t('result.cache')}</p> : null}
      {result.created && result.sources_paused === 0 ? (
        <p className="my-1 text-sm">{t('result.noSource')}</p>
      ) : null}
      <LinkRow className="my-1 text-sm">
        <Link href={ADMIN_PATHS.ingestOptOuts}>{t('result.list')}</Link>
      </LinkRow>
    </ResultPanel>
  );
}
