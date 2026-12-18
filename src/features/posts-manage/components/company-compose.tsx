'use client';

import { CheckIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useFormContext, useFormState, useWatch } from 'react-hook-form';

import { ApiForm, fieldErrorKey, fieldId, useFormMeta } from '@/components/forms/api-form';
import {
  RadioGroup,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { useStepUpGuard } from '@/components/forms/step-up';
import { DurumCipi, PanelBant } from '@/components/koro/panel/panel-p2';
import { HataKutusu, ikincilClassName, panelKartClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { fieldClasses, FieldError } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { EstimateText } from '@/features/outreach/components/estimate-text';
import { RATE_LIMITED } from '@/features/outreach/components/sayim-karti';
import { audienceEstimate, type EstimateText as Estimate } from '@/features/outreach/estimate';
import { withFormLocations } from '@/features/outreach/value-floor';
import { Link, useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { createPost, createTargetedPost } from '@/lib/api/generated/endpoints/feed/feed';
import { countAudience } from '@/lib/api/generated/endpoints/outreach/outreach';
import type { SegmentDefinitionDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import {
  COMPANY_CHANNELS,
  composeDefaults,
  composePostBody,
  composeSchema,
  composeTargetedBody,
  type ComposeStep,
  type Reach,
  REACHES,
  STEP_FIELDS,
  stepOfField,
} from '../compose-model';
import { uploadImagesAndAttach } from '../media';
import {
  APPLY_VIAS,
  chosenImages,
  CLASS_YEARS,
  type EventOption,
  mediaBody,
  OPPORTUNITY_TYPES,
  POST_KINDS,
  WORK_MODES,
} from '../post-form-model';
import { EventPicker } from './event-picker';
import { ImageSlots, usePostLabels } from './post-fields';

/** Kayıtlı kitle seçeneği: ad, Go'nun saklı tahmini, son sayım ve tanım ("Say" yeniden sayar). */
export type ComposeSegment = {
  value: string;
  label: string;
  estimate: Estimate;
  countedAt?: string;
  definition: SegmentDefinitionDTO;
};

/**
 * Şirketin "Duyuru yaz" sihirbazı (koro-design `duyuru-yaz.html`, akış `a4-panel-duyuru`; WEB-114): üç adım tek formda
 * (adımlar DOM'da kalır, yalnız görünen değişir; dosya seçimleri kaybolmaz). "Devam et" yalnız o adımın alanlarını
 * denetler; Go'nun alan hatası alanın adımına döndürür. Yayımla tek istektir (`createPost` ya da hedefli
 * `createTargetedPost`, `publish: true`; BE-243): yayımlanamazsa taslak kalmaz, hak düşmez; `Idempotency-Key` gövdeye
 * bağlı; yanıtı kaybolan görselli duyuru yeniden denenince aynı yüklemelerle, dolayısıyla aynı anahtarla gider
 * (`useUploadKeeper`, WEB-136: ikinci kez yayımlanmaz). Görsel önce taranır (`awaitScan`): Go taranmamış görselle yayımlamaz (409 `files.not_clean`). Yeni org'un gönderisi moderatör onayına düşebilir (`pending_review`): bildirim onu söyler.
 *
 * Hâller: hedefli gönderi hakkı yok (Go'nun `available` özeti 0) → "Hak satın al" (yöneticiye) ve Devam kapalı; seçili
 * kitle eşik altında → "Çok küçük kitle" + "Kitleyi düzenle", Devam kapalı; sayım hakkı bitti (429) → yerinde ileti;
 * şirket incelemede → bant + Yayımla kapalı. Kitle sayısı yalnız Go'nun tahmini ("yaklaşık N", "10'dan az").
 */
export function CompanyCompose({
  orgId,
  events,
  segments,
  initialReach,
  targetedPostRemaining,
  targetedDispatchRemaining,
  pendingReview,
  admin,
}: {
  orgId: string;
  events: readonly EventOption[];
  segments: readonly ComposeSegment[];
  initialReach: Reach;
  /** Kalan hedefli gönderi hakkı (`available[].remaining`); okunamadıysa yok (karar Go'da). */
  targetedPostRemaining?: number;
  targetedDispatchRemaining?: number;
  /** Şirket kaydı incelemede: yayımlanamaz (Go yine reddeder). */
  pendingReview: boolean;
  /** "Hak satın al" bağlantısı (yönetici ipucu). */
  admin: boolean;
}) {
  const t = useTranslations('company.compose');
  const tActions = useTranslations('postsManage.actions');
  const router = useRouter();
  const guard = useStepUpGuard();
  const createKey = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const [step, setStep] = useState<ComposeStep>(1);
  const form = useApiForm(composeSchema, composeDefaults(initialReach));
  const labels = {
    ...usePostLabels(),
    kind: t('fields.kind'),
    title: t('fields.title'),
    body_json: t('fields.body'),
    'opportunity.type': t('fields.opportunityType'),
    'opportunity.apply_via': t('fields.applyVia'),
    'opportunity.city': t('fields.city'),
    'opportunity.work_mode': t('fields.workMode'),
    'opportunity.deadline': t('fields.deadline'),
    'opportunity.eligible_years': t('fields.eligibleYears'),
    reach: t('fields.reach'),
    segment_id: t('fields.segment'),
    channels: t('fields.channels'),
  };
  const paths = orgPanelPaths('company', orgId);
  const headingRef = useRef<HTMLOListElement>(null);
  const go = async (next: ComposeStep) => {
    if (next > step) {
      const ok = await form.trigger([...STEP_FIELDS[step]]);
      if (!ok) return;
    }
    movedTo.current = next;
    setStep(next);
  };
  // Odak yeni adımla aynı anda şeride geçer. Sonraki kareye bırakılırsa (`requestAnimationFrame`) kullanıcı alana yazmaya
  // başladıktan sonra odağı çalıp harf yutabilir (WEB-139). Go hatasının döndürdüğü adımda odağı hata özeti alır.
  const focusedStep = useRef(step);
  const movedTo = useRef(step);
  useLayoutEffect(() => {
    if (focusedStep.current === step) return;
    focusedStep.current = step;
    if (movedTo.current === step) headingRef.current?.focus();
  }, [step]);
  // Go'nun alan hatası önceki bir adımın alanındaysa o adıma dön (hata özeti alana götürür). Gönderim başına bir kez,
  // render sırasında türetilir (React'in "önceki değere göre durum" kalıbı).
  const { errors, submitCount } = form.formState;
  const [seenSubmit, setSeenSubmit] = useState(0);
  const errorFields = Object.keys(errors).filter((name) => name !== 'root');
  if (submitCount !== seenSubmit && errorFields.length > 0) {
    setSeenSubmit(submitCount);
    const first = Math.min(...errorFields.map(stepOfField)) as ComposeStep;
    if (first < step) setStep(first);
  }
  return (
    // Prototip `duyuru-yaz.html`: form ve adım şeridi 720 px'lik sütunda; alanlar sütunun tamamını kaplar.
    <div className="flex max-w-180 flex-col gap-6 [&_input]:max-w-none [&_select]:max-w-none [&_textarea]:max-w-none">
      {pendingReview ? <PanelBant ton="uyari">{t('pendingBand')}</PanelBant> : null}
      <Steps step={step} listRef={headingRef} />
      <ApiForm
        id="duyuru-yaz"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            const images = values.kind === 'image' ? chosenImages(values) : [];
            const files = images.map((i) => i.file);
            const noIds = mediaBody(
              images,
              files.map(() => ''),
            );
            const targeted = values.reach === 'targeted';
            const create = async (fileIds: string[]) => {
              const media = mediaBody(images, fileIds);
              if (targeted) {
                const body = composeTargetedBody(values, media);
                try {
                  return okData(
                    await createTargetedPost(orgId, body, { headers: createKey.headers(body) }),
                  );
                } catch (error) {
                  throw withFormLocations(error);
                }
              }
              const body = composePostBody(values, media);
              return okData(await createPost(orgId, body, { headers: createKey.headers(body) }));
            };
            const content = targeted
              ? composeTargetedBody(values, noIds)
              : composePostBody(values, noIds);
            return uploadImagesAndAttach(files, orgId, create, {
              awaitScan: true,
              keeper: uploads.begin(content, files),
            });
          })
        }
        onSuccess={(published) => {
          createKey.reset();
          toast.success(
            published.status === 'pending_review' ? tActions('sentToReview') : t('published'),
          );
          router.push(paths.posts);
        }}
      >
        <div hidden={step !== 1}>
          <ContentStep orgId={orgId} events={events} onNext={() => void go(2)} />
        </div>
        <div hidden={step !== 2}>
          <AudienceStep
            orgId={orgId}
            segments={segments}
            remaining={targetedPostRemaining}
            admin={admin}
            onBack={() => void go(1)}
            onNext={() => void go(3)}
          />
        </div>
        <div hidden={step !== 3}>
          <NotifyStep
            remaining={targetedDispatchRemaining}
            pendingReview={pendingReview}
            onBack={() => void go(2)}
          />
        </div>
      </ApiForm>
    </div>
  );
}

/** Adım şeridi (`koro-adimlar`): geçilen adım onay simgeli, şimdiki `aria-current="step"`. */
function Steps({
  step,
  listRef,
}: {
  step: ComposeStep;
  listRef: RefObject<HTMLOListElement | null>;
}) {
  const t = useTranslations('company.compose.steps');
  const names = [t('content'), t('audience'), t('notify')];
  return (
    <ol
      ref={listRef}
      tabIndex={-1}
      aria-label={t('label')}
      className="relative m-0 grid list-none grid-cols-3 gap-2 p-0 outline-none before:absolute before:top-5.5 before:right-5.5 before:left-5.5 before:h-0.5 before:bg-border"
    >
      {names.map((name, i) => {
        const n = (i + 1) as ComposeStep;
        const done = n < step;
        const current = n === step;
        return (
          <li
            key={name}
            aria-current={current ? 'step' : undefined}
            className={cn(
              'flex flex-col items-center gap-2 text-center panel-govde',
              i === 0 && 'items-start text-left',
              i === 2 && 'items-end text-right',
              current ? 'font-bold' : 'text-muted-foreground',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'relative grid size-11 place-items-center rounded-full bg-card font-bold tabular-nums',
                current && 'bg-koro-limon text-koro-limon-ustu',
                done && 'bg-primary text-primary-foreground',
                !current && !done && 'border-2 border-dashed border-koro-mandalina text-foreground',
              )}
            >
              {done ? <CheckIcon className="size-5" /> : n}
            </span>
            <span>
              {name}
              {done ? <span className="sr-only"> ({t('done')})</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Seçim çipleri (`koro-cip`): radyo (tek) ya da onay kutusu (çok); gerçek girdi, görünüm çip. */
function ChipChoices({
  name,
  type,
  options,
}: {
  name: string;
  type: 'radio' | 'checkbox';
  options: readonly { value: string; label: string }[];
}) {
  const { id, labels } = useFormMeta();
  const { register, control } = useFormContext();
  const { errors } = useFormState({ control, name });
  const { tk } = useKeyTranslator();
  const errorKey = fieldErrorKey(errors, name);
  const inputId = fieldId(id, name);
  const errorId = `${inputId}-error`;
  const legendId = `${inputId}-legend`;
  return (
    <fieldset
      aria-labelledby={legendId}
      aria-describedby={errorKey ? errorId : undefined}
      className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
    >
      <legend id={legendId} className={cn(fieldClasses.legend, 'mb-2 p-0')}>
        {labels[name] ?? name}
      </legend>
      {errorKey ? <FieldError id={errorId}>{tk(errorKey)}</FieldError> : null}
      <div className="flex flex-wrap gap-2">
        {options.map((o, i) => {
          const optionId = i === 0 ? inputId : `${inputId}-${o.value}`;
          return (
            <span key={o.value} className="relative">
              <input
                id={optionId}
                type={type}
                value={o.value}
                className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                {...register(name)}
              />
              <label
                htmlFor={optionId}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold ring-[1.5px] ring-input ring-inset peer-checked:bg-koro-mor peer-checked:text-koro-mor-ustu peer-checked:ring-koro-mor peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring lg:min-h-9 [&>svg]:hidden peer-checked:[&>svg]:block"
              >
                <CheckIcon aria-hidden="true" className="size-4" />
                {o.label}
              </label>
            </span>
          );
        })}
      </div>
    </fieldset>
  );
}

const actions = 'flex flex-wrap gap-3 pt-2';
const twoColumns = 'grid grid-cols-1 items-start gap-x-4 gap-y-5 sm:grid-cols-2 [&>div]:mb-0';

function ContentStep({
  orgId,
  events,
  onNext,
}: {
  orgId: string;
  events: readonly EventOption[];
  onNext: () => void;
}) {
  const t = useTranslations('company.compose');
  const tForm = useTranslations('postsManage.form');
  const tFeed = useTranslations('feed');
  const kind = useWatch({ name: 'kind' }) as (typeof POST_KINDS)[number];
  const applyVia = useWatch({ name: 'opportunity.apply_via' }) as string;
  return (
    <fieldset
      className="m-0 flex flex-col gap-5 border-0 p-0 [&>div]:mb-0"
      aria-label={t('steps.content')}
    >
      <ChipChoices
        name="kind"
        type="radio"
        options={POST_KINDS.map((value) => ({ value, label: tForm(`kinds.${value}`) }))}
      />
      <TextField name="title" />
      <TextAreaField name="body_json" rows={4} />
      {kind === 'image' ? <ImageSlots current={[]} /> : null}
      {kind === 'event_share' ? <EventPicker orgId={orgId} events={events} /> : null}
      {kind === 'opportunity_call' ? (
        <>
          <div className={twoColumns}>
            <SelectField
              name="opportunity.type"
              options={OPPORTUNITY_TYPES.map((value) => ({
                value,
                label: tFeed(`opportunityTypes.${value}`),
              }))}
              required
            />
            <SelectField
              name="opportunity.apply_via"
              options={APPLY_VIAS.company.map((value) => ({
                value,
                label: t(`applyVias.${value}`),
              }))}
              required
            />
            {applyVia === 'external_url' ? (
              <TextField
                name="opportunity.external_url"
                type="url"
                inputMode="url"
                spellCheck={false}
              />
            ) : null}
            <TextField name="opportunity.city" autoComplete="address-level2" />
            <SelectField
              name="opportunity.work_mode"
              empty={tForm('anyWorkMode')}
              options={WORK_MODES.map((value) => ({ value, label: tFeed(`workModes.${value}`) }))}
            />
            <TextField name="opportunity.deadline" type="date" />
          </div>
          <ChipChoices
            name="opportunity.eligible_years"
            type="checkbox"
            options={CLASS_YEARS.map((value) => ({ value, label: tForm('year', { year: value }) }))}
          />
        </>
      ) : null}
      <div className={actions}>
        <button type="button" className={buttonVariants({ size: 'sm' })} onClick={onNext}>
          {t('next.audience')}
        </button>
      </div>
    </fieldset>
  );
}

function AudienceStep({
  orgId,
  segments,
  remaining,
  admin,
  onBack,
  onNext,
}: {
  orgId: string;
  segments: readonly ComposeSegment[];
  remaining?: number;
  admin: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  const t = useTranslations('company.compose');
  const reach = useWatch({ name: 'reach' }) as Reach;
  const segmentId = useWatch({ name: 'segment_id' }) as string;
  const chosen = segments.find((s) => s.value === segmentId);
  const paths = orgPanelPaths('company', orgId);
  const noRight = reach === 'targeted' && remaining === 0;
  const [tooSmall, setTooSmall] = useState(false);
  const blocked = noRight || (reach === 'targeted' && tooSmall);
  const blockedId = useId();
  return (
    <fieldset className="m-0 flex flex-col gap-4 border-0 p-0" aria-label={t('steps.audience')}>
      <RadioGroup
        name="reach"
        options={REACHES.map((value) => ({ value, label: t(`reaches.${value}`) }))}
        required
      />
      {reach !== 'targeted' ? <p className={ikincilClassName}>{t('publicNote')}</p> : null}
      {noRight ? (
        <HataKutusu
          small
          title={t('noRight.title')}
          body={t('noRight.body')}
          action={
            admin ? (
              <Link href={paths.offerings} className={buttonVariants({ size: 'sm' })}>
                {t('noRight.buy')}
              </Link>
            ) : (
              <span className={ikincilClassName}>{t('noRight.adminOnly')}</span>
            )
          }
        />
      ) : null}
      {reach === 'targeted' && !noRight ? (
        <>
          <SelectField
            name="segment_id"
            empty={t('chooseSegment')}
            options={segments.map((s) => ({ value: s.value, label: s.label }))}
            hint={t.rich('segmentHint', {
              link: (chunks) => <Link href={paths.newSegment}>{chunks}</Link>,
            })}
            required
          />
          {chosen ? (
            <SegmentEstimate
              key={chosen.value}
              orgId={orgId}
              segment={chosen}
              editHref={paths.segment(chosen.value)}
              remaining={remaining}
              onTooSmall={setTooSmall}
            />
          ) : null}
        </>
      ) : null}
      <div className={actions}>
        <button
          type="button"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          onClick={onBack}
        >
          {t('back')}
        </button>
        <button
          type="button"
          aria-disabled={blocked || undefined}
          aria-describedby={blocked ? blockedId : undefined}
          className={buttonVariants({ size: 'sm' })}
          onClick={() => {
            if (!blocked) onNext();
          }}
        >
          {t('next.notify')}
        </button>
        {blocked ? (
          <span id={blockedId} className="sr-only">
            {noRight ? t('noRight.title') : t('tooSmall.chip')}
          </span>
        ) : null}
      </div>
    </fieldset>
  );
}

/**
 * Seçili kayıtlı kitlenin tahmini (`p2-sayim`): Go'nun saklı tahmini + son sayım; "Say" `countAudience` ile yeniden
 * sayar (günlük bütçe; 429 → "Günlük sayım hakkın bitti."). Eşik altı → "Çok küçük kitle" + "Kitleyi düzenle".
 */
function SegmentEstimate({
  orgId,
  segment,
  editHref,
  remaining,
  onTooSmall,
}: {
  orgId: string;
  segment: ComposeSegment;
  editHref: string;
  remaining?: number;
  onTooSmall: (small: boolean) => void;
}) {
  const t = useTranslations('company.compose');
  const format = useFormatter();
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const waitId = useId();
  const [counted, setCounted] = useState<Estimate>();
  const estimate = counted ?? segment.estimate;
  const below = estimate.key === 'belowThreshold';
  useEffect(() => onTooSmall(below), [below, onTooSmall]);
  const exhausted = action.errorKey === RATE_LIMITED;
  return (
    <section
      aria-labelledby="duyuru-sayim"
      className={cn(panelKartClassName, 'flex flex-col gap-3')}
    >
      <p id="duyuru-sayim" className="m-0 panel-govde-kucuk font-semibold text-muted-foreground">
        {t('estimate.label')}
      </p>
      <p
        aria-live="polite"
        className="m-0 text-[28px] leading-[34px] font-bold tracking-[-0.02em] tabular-nums"
      >
        {exhausted ? '—' : <EstimateText estimate={estimate} />}
      </p>
      {below && !exhausted ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <DurumCipi ton="uyari" simge="uyari">
            {t('tooSmall.chip')}
          </DurumCipi>
          <p className="m-0 panel-govde-kucuk">{t('tooSmall.body')}</p>
          <Link href={editHref} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            {t('tooSmall.edit')}
          </Link>
        </div>
      ) : null}
      {exhausted ? (
        <HataKutusu small title={t('estimate.exhausted')} body={t('estimate.exhaustedBody')} />
      ) : action.errorKey ? (
        <p role="alert" className="m-0 panel-govde-kucuk text-destructive">
          {tk(action.errorKey)}
        </p>
      ) : null}
      {segment.countedAt && !counted ? (
        <p className={ikincilClassName}>
          {t('estimate.countedAt', {
            date: format.dateTime(new Date(segment.countedAt), { dateStyle: 'long' }),
          })}
        </p>
      ) : null}
      <div>
        <button
          type="button"
          aria-disabled={action.blocked || exhausted || undefined}
          aria-describedby={action.wait > 0 ? waitId : undefined}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          onClick={async () => {
            if (action.blocked || exhausted) return;
            const result = await action.run(async () =>
              okData(await countAudience(orgId, { definition: segment.definition })),
            );
            if (result.ok) {
              setCounted(audienceEstimate(result.value));
              toast.success(t('estimate.updated'));
            }
          }}
        >
          {t('estimate.count')}
        </button>
        <RetryAfterNote id={waitId} left={action.wait} />
      </div>
      <p className={ikincilClassName}>{t('estimate.privacy')}</p>
      {remaining !== undefined ? (
        <p className="m-0 panel-govde">{t('estimate.remaining', { count: remaining })}</p>
      ) : null}
    </section>
  );
}

function NotifyStep({
  remaining,
  pendingReview,
  onBack,
}: {
  remaining?: number;
  pendingReview: boolean;
  onBack: () => void;
}) {
  const t = useTranslations('company.compose');
  const tChannels = useTranslations('outreach.channels');
  const reach = useWatch({ name: 'reach' }) as Reach;
  const targeted = reach === 'targeted';
  const { register } = useFormContext();
  const { id, labels } = useFormMeta();
  const reasonId = useId();
  return (
    <fieldset className="m-0 flex flex-col gap-4 border-0 p-0" aria-label={t('steps.notify')}>
      <fieldset className={fieldClasses.fieldset} disabled={!targeted}>
        <legend className={fieldClasses.legend}>
          {labels.channels}{' '}
          <span className="font-normal text-muted-foreground">{t('optional')}</span>
        </legend>
        {COMPANY_CHANNELS.map((value, i) => {
          const optionId =
            i === 0 ? fieldId(id, 'channels') : `${fieldId(id, 'channels')}-${value}`;
          return (
            <div key={value} className={fieldClasses.choice}>
              <input
                id={optionId}
                type="checkbox"
                value={value}
                className={fieldClasses.choiceInput}
                {...register('channels')}
              />
              <label htmlFor={optionId} className={fieldClasses.choiceLabel}>
                {value === 'push' ? t('push') : tChannels(value)}
              </label>
            </div>
          );
        })}
      </fieldset>
      <p className={targeted ? 'm-0 panel-govde' : ikincilClassName}>
        {targeted
          ? remaining !== undefined
            ? t('notifyRemaining', { count: remaining })
            : t('notifyNote')
          : t('notifyTargetedOnly')}
      </p>
      {pendingReview ? (
        <p id={reasonId} className={ikincilClassName}>
          {t('pendingReason')}
        </p>
      ) : null}
      <div className={actions}>
        <button
          type="button"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          onClick={onBack}
        >
          {t('back')}
        </button>
        {pendingReview ? (
          <button
            type="button"
            aria-disabled="true"
            aria-describedby={reasonId}
            className={buttonVariants({ size: 'sm' })}
          >
            {targeted ? t('publishTargeted') : t('publish')}
          </button>
        ) : (
          <SubmitButton>{targeted ? t('publishTargeted') : t('publish')}</SubmitButton>
        )}
      </div>
    </fieldset>
  );
}
