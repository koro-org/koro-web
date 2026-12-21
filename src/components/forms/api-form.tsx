'use client';

import { useTranslations } from 'next-intl';
import {
  createContext,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  type FieldErrors,
  type FieldValues,
  FormProvider,
  get,
  type Path,
  useFormContext,
  useFormState,
  type UseFormReturn,
} from 'react-hook-form';

import { noticeVariants } from '@/components/ui/notice';
import { useCooldown, useWaitText } from '@/lib/forms/cooldown';
import { problemOutcome } from '@/lib/forms/problem-fields';
import { useReportProblem } from '@/lib/api/problem-boundary';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

import { ClientForm } from './client-form';
import { lockForm } from './submit-lock';
import { useTermsGate } from './terms-retry';

/**
 * Tek form kalıbı (WEB-002; WEB-003/004 aynısını kullanır). Stilsiz, anlamlı HTML; tasarım gelince yalnız sınıf ve
 * bileşen giydirilir.
 *
 * - `form`: `useApiForm(şema, varsayılanlar)` (react-hook-form + Orval Zod şeması).
 * - `submit`: Orval'ın TanStack Query mutation'ı (`mutateAsync`). Tarayıcı Go'yu aynı origin'den çağırır; oturum
 *   cookie'sini Go yazar, Next görmez.
 * - Çift gönderim: istek sürerken yeni gönderim yok sayılır; düğme `aria-disabled`, form `aria-busy`.
 * - İstek sürerken düzenleme yok (WEB-139, `lockForm`): alanlar ve öteki düğmeler `inert`. Yanıt beklenirken yapılan
 *   düzenleme isteğe girmez, başarıda da kaybolurdu.
 * - Hidrasyon öncesi gönderim yok (WEB-051): kök `ClientForm` (`method="post"`, `action` yok) ve `SubmitButton`
 *   hidrasyona kadar `disabled`; alanlar hiçbir koşulda adrese (GET sorgusuna) düşmez.
 * - Hata: Go'nun RFC 9457 yanıtı alanlara (`errors[].location`) ve form düzeyine dağıtılır (`problemOutcome`);
 *   varsayılan olarak hata özeti odak alır, alan bağlantıları ilgili girdiye götürür.
 * - Koşul kapısı: Go `consent.terms_acceptance_required` derse kabul diyaloğu açılır, kabulde gönderim bir kez
 *   yinelenir (`useTermsGate`; WEB-009).
 * - Oran sınırı (WEB-067, BE-178): Go 429'a `Retry-After` yazdıysa form o süre gönderilmez; gönder düğmesi
 *   `aria-disabled` ve yanında kalan süre ("1 dk 30 sn sonra tekrar deneyin"), hata özetinde ilk bekleme. Başlık yoksa
 *   (kilitli hesap gibi beklemenin işe yaramadığı durum) yalnız Go kodunun metni, bekleme yok.
 * - `invalidMessages`: Go alan hatasını koduz (genel `validation_failed`) verdiğinde o alanın metni (çeviri anahtarı);
 *   "Bu değer geçersiz. Kontrol et." yerine alanın kuralını söyler (ör. şirketin e-posta alan adı, WEB-078).
 * - `labels`: görünen alanların adları, sayfa sırasıyla. Hem `<label>` hem hata özeti buradan okur; Go hatası
 *   yalnız bu alanlara bağlanır (gizli alanların hatası form düzeyine düşer).
 */
type FormMeta = {
  id: string;
  labels: Readonly<Record<string, string>>;
  /** 429 `Retry-After` beklemesi: kalan saniye ve başlangıçtaki süre (hata özetinde). */
  wait: { left: number; total?: number };
};

const FormMetaContext = createContext<FormMeta | null>(null);

export function useFormMeta(): FormMeta {
  const meta = useContext(FormMetaContext);
  if (!meta) throw new Error('form alanı ApiForm içinde kullanılmalı');
  return meta;
}

/** Alan girdisinin kimliği; hata özetindeki bağlantı buna gider. */
export function fieldId(formId: string, name: string): string {
  return `${formId}-${name.replace(/[^A-Za-z0-9_-]/g, '-')}`;
}

/** Alanın hata iletisi (çeviri anahtarı); dizi/nesne alanlarında ilk iç hata. */
export function fieldErrorKey(errors: FieldErrors, name: string): string | undefined {
  const error = get(errors, name);
  if (!error) return undefined;
  if (typeof error.message === 'string') return error.message;
  const nested = Object.values(error as object).find(
    (e): e is { message: string } => !!e && typeof e === 'object' && typeof e.message === 'string',
  );
  return nested?.message;
}

type ApiFormProps<TIn extends FieldValues, TOut, TResult> = {
  id: string;
  form: UseFormReturn<TIn, unknown, TOut>;
  labels: Readonly<Partial<Record<Path<TIn>, string>>>;
  submit: (values: TOut) => Promise<TResult>;
  onSuccess?: (result: TResult, values: TOut) => void | Promise<void>;
  invalidMessages?: Readonly<Partial<Record<Path<TIn>, string>>>;
  children: ReactNode;
  /** Kısa formda alan hatalarını yalnız girdinin yanında göster. Genel hatalar yine özette kalır. */
  errorFocus?: 'summary' | 'firstField';
  'aria-labelledby'?: string;
};

export function ApiForm<TIn extends FieldValues, TOut, TResult>({
  id,
  form,
  labels,
  submit,
  onSuccess,
  invalidMessages,
  errorFocus = 'summary',
  children,
  ...rest
}: ApiFormProps<TIn, TOut, TResult>) {
  const { has, audience } = useKeyTranslator();
  const reportProblem = useReportProblem();
  const termsGate = useTermsGate();
  const inFlight = useRef(false);
  const unlock = useRef<() => void>(() => {});
  const cooldown = useCooldown();
  const [waitTotal, setWaitTotal] = useState<number>();
  const fieldLabels = labels as Readonly<Record<string, string>>;

  const onValid = async (values: TOut) => {
    try {
      const result = await termsGate(() => submit(values));
      // `onSuccess` formun içine odaklanabilir (ör. "Kaydedildi.").
      unlock.current();
      await onSuccess?.(result, values);
    } catch (error) {
      reportProblem(error);
      unlock.current();
      const outcome = problemOutcome(error, Object.keys(fieldLabels), has, audience);
      for (const issue of outcome.fieldIssues) {
        const specific =
          issue.messageKey === FORM_ERROR_KEYS.invalid
            ? invalidMessages?.[issue.field as Path<TIn>]
            : undefined;
        form.setError(issue.field as Path<TIn>, {
          type: 'server',
          message: specific ?? issue.messageKey,
        });
      }
      if (outcome.formMessageKey) {
        form.setError('root.server', { type: 'server', message: outcome.formMessageKey });
      }
      setWaitTotal(outcome.retryAfter);
      if (outcome.retryAfter) cooldown.start(outcome.retryAfter);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (inFlight.current || cooldown.left > 0) {
      event.preventDefault();
      return;
    }
    inFlight.current = true;
    const { submitter } = event.nativeEvent as SubmitEvent;
    unlock.current = lockForm(event.currentTarget, submitter);
    void form
      .handleSubmit(onValid, () => unlock.current())(event)
      .finally(() => {
        unlock.current();
        inFlight.current = false;
      });
  };

  return (
    <FormProvider {...form}>
      <FormMetaContext.Provider
        value={{
          id,
          labels: fieldLabels,
          wait: { left: cooldown.left, total: cooldown.left > 0 ? waitTotal : undefined },
        }}
      >
        <ClientForm
          id={id}
          noValidate
          onSubmit={onSubmit}
          aria-busy={form.formState.isSubmitting || undefined}
          {...rest}
        >
          <ErrorSummary focusFirst={errorFocus === 'firstField'} />
          {children}
        </ClientForm>
      </FormMetaContext.Provider>
    </FormProvider>
  );
}

/** Gönderim hatalarının özeti (GOV.UK kalıbı): başlık, form düzeyi ileti, alanlara bağlantılar. */
function ErrorSummary({ focusFirst }: { focusFirst: boolean }) {
  const { id, labels, wait } = useFormMeta();
  const { control } = useFormContext();
  const { errors, submitCount } = useFormState({ control });
  const t = useTranslations('forms');
  const waitText = useWaitText();
  const { tk } = useKeyTranslator();
  const ref = useRef<HTMLDivElement>(null);
  const focusedSubmit = useRef(0);

  const formMessage =
    typeof errors.root?.server?.message === 'string' ? errors.root.server.message : undefined;
  const names = Object.keys(labels);
  const labelled = names.flatMap((name) => {
    const key = fieldErrorKey(errors, name);
    return key ? [{ name, key }] : [];
  });
  // Görünmeyen alanların (ör. bağlantıdaki belirteç) hataları bağlantısız listelenir. İç içe alanların kökü
  // (`answers.tshirt` → `answers`) görünen alanların toplamıdır, ayrıca listelenmez.
  const unlabelled = Object.keys(errors)
    .filter((name) => name !== 'root' && !(name in labels))
    .filter((name) => !names.some((label) => label.startsWith(`${name}.`)))
    .flatMap((name) => {
      const key = fieldErrorKey(errors, name);
      return key ? [key] : [];
    });
  const hasErrors = Boolean(formMessage) || labelled.length > 0 || unlabelled.length > 0;

  // Etiketler ekran sırasındadır. Hedef gruplarda ilk seçenek, metin alanlarında girdinin kendisidir.
  const firstField =
    focusFirst && !formMessage && !wait.total && unlabelled.length === 0
      ? labelled[0]?.name
      : undefined;
  useEffect(() => {
    if (hasErrors && submitCount !== focusedSubmit.current) {
      focusedSubmit.current = submitCount;
      const target = firstField ? document.getElementById(fieldId(id, firstField)) : ref.current;
      target?.focus();
    }
  }, [firstField, hasErrors, id, submitCount]);

  if (!hasErrors || firstField) return null;

  const titleId = `${id}-error-summary`;
  const focusField = (event: MouseEvent<HTMLAnchorElement>, name: string) => {
    const target = document.getElementById(fieldId(id, name));
    if (!target) return;
    event.preventDefault();
    target.focus();
  };

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby={titleId}
      className={noticeVariants({ variant: 'destructive', className: 'mb-4 border-2' })}
    >
      <h2 id={titleId} className="mt-0 mb-2 text-base">
        {t('summaryTitle')}
      </h2>
      {formMessage ? <p className="mb-2">{tk(formMessage)}</p> : null}
      {wait.total ? (
        <p className="mb-2">{t('retryAfter', { wait: waitText(wait.total) })}</p>
      ) : null}
      {labelled.length > 0 || unlabelled.length > 0 ? (
        <ul className="list-disc ps-5">
          {labelled.map(({ name, key }) => (
            <li key={name}>
              <a
                href={`#${fieldId(id, name)}`}
                onClick={(event) => focusField(event, name)}
                className="text-destructive underline underline-offset-2"
              >
                {t('fieldError', { label: labels[name] ?? name, message: tk(key) })}
              </a>
            </li>
          ))}
          {unlabelled.map((key) => (
            <li key={key}>{tk(key)}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
