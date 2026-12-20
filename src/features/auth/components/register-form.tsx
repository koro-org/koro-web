'use client';

import { CheckIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { type KeyboardEvent, type ReactNode, useEffect, useState } from 'react';
import { useFormState, useWatch } from 'react-hook-form';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { noticeVariants } from '@/components/ui/notice';
import { toast } from '@/components/ui/toast';
import { UcSes } from '@/components/ui/uc-ses';
import { isTermsNotCurrent } from '@/features/consent/terms';
import { useCurrentNotices } from '@/features/consent/use-current-notices';
import { legalPath } from '@/features/legal/paths';
import { Link } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import {
  resendEmailVerification,
  useRegisterAccount,
} from '@/lib/api/generated/endpoints/identity/identity';
import { problemMessageKey } from '@/lib/api/problems';
import { withRateLimitMessage } from '@/lib/forms/problem-fields';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { COMPANY_CREATE_PATH, LOGIN_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { REGISTRATION_MINUTES, rememberRegistration } from '../pending-registration';
import {
  PERSONA_CHOICES,
  registerAccountSchema,
  registerBody,
  registerFormSchema,
  registrationNotices,
  type SignupPersona,
} from '../register-body';
import { ADDRESS_RATE_LIMITED } from '../rate-limit';
import { HesapBaglanti, HesapBaslik, HesapMetin } from './hesap';

/**
 * Kayıt (`registerAccount`; koro-design B13 "Hesap aç", WEB-110). Akış tek formdur, ekranda adım adım açılır:
 * - kişi türü ("Koro'ya nasıl katılıyorsun?"; etkinlikten gelindiyse atlanır, öğrenci),
 * - 1 Hesap: e-posta + parola, "Devam et" yalnız bu iki alanı denetler (Enter da),
 * - 2 Bilgiler: ad, soyad, öğrencide doğum tarihi, zorunlu kullanım koşulları kutusu, aydınlatma metni bağlantısı,
 *   "Hesap oluştur" (isteğe bağlı rızalar burada sorulmaz: Ayarlar › Gizlilik › İzinler; Q-101, WEB-128),
 * - 3 Doğrulama: "E-postanı kontrol et." + doğrulama e-postasını yeniden gönder (`resendEmailVerification`).
 * Yanıt her geçerli istekte 202'dir (adres yeni ya da kayıtlı; sızıntı yok): sonuç ekranı da tektir. E-postadaki
 * bağlantı adresi doğrular ya da parolayı belirletir (BE-268: aynı adresle yeniden kayıt); metin ikisini de söyler.
 * Gösterilen aydınlatma metni ve kullanım koşulu sürümü gövdeye girer (`registerBody`); Go sürüm artık güncel değil derse
 * (`consent.terms_not_current`) metin yeniden çekilir, kutu boşalır. Go e-posta ya da parola alanına hata yazarsa
 * ekran 1. adıma döner (alan hatası orada). Öğrenci `.edu.tr` adresiyle kayıt olursa aynı doğrulama bağlantısı öğrenci
 * doğrulamasını da tamamlar (BE-097). Parola ipucu yalnız hatada (Go'nun kuralı; sabit sayı yok, BE-237).
 */
type Step = 'persona' | 'account' | 'details';
const changeClass =
  'min-h-11 cursor-pointer bg-transparent p-0 font-semibold text-primary underline underline-offset-3';

export function RegisterForm({
  next,
  registrationEventId,
  intro,
  skipPersona = false,
}: {
  /** Girişe dönüş yolu (`?next=`, `safeNextPath`'ten geçmiş); "Giriş yap" bağlantıları taşır. */
  next?: string;
  /** Yalnız etkinliğin kayıt düğmesinden gelindiyse, okunan public etkinliğin kimliği. */
  registrationEventId?: string;
  /** 1. adımın başındaki etkinlik özeti (etkinlikten gelindiyse). */
  intro?: ReactNode;
  /** Etkinlikten gelindi: kişi türü adımı yok (öğrenci). */
  skipPersona?: boolean;
}) {
  const t = useTranslations('auth');
  const locale = useLocale();
  const company = !skipPersona && next === COMPANY_CREATE_PATH;
  const initial = skipPersona ? 'account' : 'persona';
  const [step, setStep] = useState<Step>(initial);
  // Adım değişince yeni başlık odak alır (ilk açılışta değil).
  const [moved, setMoved] = useState(false);
  const [registered, setRegistered] = useState<string>();
  const form = useApiForm(registerFormSchema, {
    signup_persona: company ? 'company' : 'student',
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    birth_date: '',
    terms_accepted: false,
  });
  const persona = useWatch({ control: form.control, name: 'signup_persona' });
  const email = useWatch({ control: form.control, name: 'email' });
  const { errors } = useFormState({ control: form.control });
  const { setValue, clearErrors, getValues } = form;
  // Bir kitlenin onayını başka bir kitlenin koşullarına taşıma.
  useEffect(() => {
    setValue('terms_accepted', false);
    if (persona !== 'student') setValue('birth_date', '');
  }, [persona, setValue]);

  // Geçmiş yalnızca adım adını taşır. Adres, parola ve diğer girdiler formun belleğinde kalır.
  useEffect(() => {
    if (registered) return;
    const url = window.location.href;
    function onHistory(event: PopStateEvent) {
      if (window.location.href !== url) return;
      const to = event.state?.koroSignupStep;
      // İleri ile de boş veya hatalı bir hesap adımını atlama.
      const canContinue = registerAccountSchema.safeParse(getValues()).success;
      clearErrors();
      setMoved(true);
      if (to === 'details' && canContinue) setStep('details');
      else setStep(to === 'account' || to === 'details' ? 'account' : initial);
    }
    window.addEventListener('popstate', onHistory);
    return () => window.removeEventListener('popstate', onHistory);
  }, [clearErrors, getValues, initial, registered]);

  function advance(to: 'account' | 'details') {
    // Yenilemede form başa döner, geçmiş kaydı ise eski adımı gösterebilir.
    // İlk ilerlemede Geri'nin bu ziyaretin başlangıcını açmasını sağla.
    const saved = window.history.state?.koroSignupStep;
    if (step === initial && saved && saved !== initial) {
      window.history.replaceState({ ...window.history.state, koroSignupStep: initial }, '');
    }
    if (window.history.state?.koroSignupStep !== to) {
      window.history.pushState({ koroSignupStep: to }, '');
    }
    setMoved(true);
    setStep(to);
  }

  function previous(to: 'account' | 'persona') {
    const saved = window.history.state?.koroSignupStep;
    if (saved === 'account' || saved === 'details') {
      // Bir sunucu hatası Bilgiler ekranından doğrudan Hesap alanlarına döndürmüş olabilir.
      window.history.go(to === 'persona' && saved === 'details' ? -2 : -1);
    } else {
      clearErrors();
      setStep(to);
    }
  }

  const notices = useCurrentNotices(persona);
  const { mutateAsync } = useRegisterAccount();
  const login = next ? { pathname: LOGIN_PATH, query: { next } } : LOGIN_PATH;
  const returnNote = registrationEventId ? (
    <HesapMetin>{t('register.eventReturn', { minutes: REGISTRATION_MINUTES })}</HesapMetin>
  ) : null;

  if (registered) {
    return (
      <Registered email={registered} login={login} registrationEventId={registrationEventId}>
        {returnNote}
      </Registered>
    );
  }

  // Go'nun e-posta/parola hatası 2. adımdayken gelirse alanlar 1. adımda görünür.
  if (step === 'details' && (errors.email || errors.password)) setStep('account');
  const current = step;
  const shown = registrationNotices(notices.data ?? []);
  const isStudent = persona === 'student';
  const labels = {
    signup_persona: t('fields.persona'),
    email: t('fields.email'),
    password: t('fields.password'),
    first_name: t('fields.firstName'),
    last_name: t('fields.lastName'),
    ...(isStudent ? { birth_date: t('fields.birthDate') } : {}),
    ...(shown.terms && shown.privacy ? { terms_accepted: t('fields.termsAccepted') } : {}),
  };
  const goDetails = async () => {
    if (await form.trigger(['email', 'password'], { shouldFocus: true })) advance('details');
  };
  // 1. adımda Enter formu göndermez (bütün alanlar denetlenirdi): yalnız "Devam et".
  const onAccountKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      void goDetails();
    }
  };

  return (
    <>
      {current !== 'persona' ? <Adimlar current={current === 'account' ? 1 : 2} /> : null}
      <HesapBaslik key={current} headingRef={moved ? focusOnMount : undefined}>
        {current === 'persona'
          ? t('register.personaTitle')
          : current === 'account'
            ? t('register.title')
            : t('register.detailsTitle')}
      </HesapBaslik>
      {current === 'persona' && company ? (
        <HesapMetin>{t('register.companyIntro')}</HesapMetin>
      ) : null}
      {current === 'account' ? intro : null}
      <ApiForm
        id="register"
        errorFocus={current === 'account' ? 'firstField' : 'summary'}
        form={form}
        labels={labels}
        submit={async (values) => {
          try {
            // 429 kayıtta e-posta adresi başınadır (BE-263), ağ başına değil.
            await withRateLimitMessage(
              ADDRESS_RATE_LIMITED,
              mutateAsync({ data: registerBody(values, notices.data ?? [], locale) }),
            );
          } catch (error) {
            if (isTermsNotCurrent(error)) {
              form.setValue('terms_accepted', false);
              await notices.refetch();
            }
            throw error;
          }
        }}
        onSuccess={(_, values) => {
          rememberRegistration(registrationEventId);
          setRegistered(values.email);
        }}
      >
        {current === 'persona' ? (
          <>
            <RadioGroup
              name="signup_persona"
              hideLegend
              appearance="liste"
              required
              options={PERSONA_CHOICES.map((value) => ({ value, label: t(`personas.${value}`) }))}
            />
            <button type="button" className={buttonVariants()} onClick={() => advance('account')}>
              {t('register.continue')}
            </button>
          </>
        ) : current === 'account' ? (
          <div className="flex flex-col gap-6 [&>div]:mb-0" onKeyDown={onAccountKey}>
            {!skipPersona ? (
              <div className="-mt-3 flex flex-wrap items-center justify-between gap-x-3 text-[15px] text-muted-foreground">
                <span className="min-w-40 flex-1">{t(`register.selected.${persona}`)}</span>
                <button type="button" className={changeClass} onClick={() => previous('persona')}>
                  {t('register.change')}
                </button>
              </div>
            ) : null}
            <TextField
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              hint={
                isStudent && /\.edu\.tr$/i.test(email.trim()) ? t('register.eduHint') : undefined
              }
              required
            />
            <TextField name="password" type="password" autoComplete="new-password" required />
            <button type="button" className={buttonVariants()} onClick={() => void goDetails()}>
              {t('register.continue')}
            </button>
          </div>
        ) : (
          <>
            <div className="-mt-3 flex flex-wrap items-center justify-between gap-x-3 text-[15px] text-muted-foreground">
              <span className="min-w-0 [overflow-wrap:anywhere]">{email}</span>
              <button type="button" className={changeClass} onClick={() => previous('account')}>
                {t('register.editEmail')}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 [&>div]:mb-0">
              <TextField name="first_name" autoComplete="given-name" required />
              <TextField name="last_name" autoComplete="family-name" required />
            </div>
            {isStudent ? (
              <TextField name="birth_date" type="date" autoComplete="bday" required />
            ) : null}
            <RegistrationNotices query={notices} audience={persona} />
            {returnNote}
            <SubmitButton>{t('register.submit')}</SubmitButton>
          </>
        )}
      </ApiForm>
      {current === 'persona' || current === 'account' ? (
        <HesapBaglanti>
          {t('register.haveAccount')} <Link href={login}>{t('register.loginLink')}</Link>
        </HesapBaglanti>
      ) : null}
    </>
  );
}

/**
 * Kayıt adımları (koro-design `Adimlar`): tamamlanan mor + onay işareti, geçerli limon (`aria-current="step"`),
 * sıradaki soluk zemin. Durum sözcükle de okunur (ekran okuyucu metni).
 */
function Adimlar({ current }: { current: 1 | 2 | 3 }) {
  const t = useTranslations('auth.register.steps');
  const names = [t('account'), t('details'), t('verify')];
  return (
    <ol
      aria-label={t('label')}
      className="m-0 flex list-none items-center justify-between gap-1 p-0 sm:pb-3"
    >
      {names.map((name, i) => {
        const n = i + 1;
        const done = n < current;
        const now = n === current;
        return (
          <li
            key={name}
            aria-current={now ? 'step' : undefined}
            className={cn(
              'flex flex-col items-center gap-1.5 text-center text-[13px] text-muted-foreground min-[360px]:flex-row sm:gap-2 sm:text-sm',
              now && 'font-bold text-foreground',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full font-semibold sm:size-7',
                done && 'bg-koro-mor text-koro-mor-ustu',
                now && 'bg-koro-limon text-koro-limon-ustu',
                !done && !now && 'bg-secondary',
              )}
            >
              {done ? <CheckIcon className="size-4.5" /> : n}
            </span>
            {name}
            <span className="sr-only">{done ? t('done') : now ? t('current') : t('upcoming')}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** 3. adım: "E-postanı kontrol et." (sonuç her durumda aynı) + yeniden gönder + "Giriş yap". */
function Registered({
  email,
  login,
  registrationEventId,
  children,
}: {
  email: string;
  login: string | { pathname: string; query: Record<string, string> };
  registrationEventId?: string;
  children?: ReactNode;
}) {
  const t = useTranslations('auth.register');
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const resend = async () => {
    const result = await action.run(() =>
      withRateLimitMessage(ADDRESS_RATE_LIMITED, resendEmailVerification({ email })),
    );
    if (result.ok) {
      rememberRegistration(registrationEventId);
      toast.success(t('resent'));
    }
  };
  return (
    <>
      <Adimlar current={3} />
      <HesapBaslik headingRef={focusOnMount}>{t('doneTitle')}</HesapBaslik>
      <HesapMetin role="status">{t('doneBody', { email })}</HesapMetin>
      {children}
      <button
        type="button"
        className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
        aria-disabled={action.blocked || undefined}
        onClick={() => {
          if (!action.blocked) void resend();
        }}
      >
        {t('resend')}
      </button>
      {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
      <HesapBaglanti>
        <Link href={login}>{t('loginLink')}</Link>
      </HesapBaglanti>
    </>
  );
}

/**
 * Zorunlu kullanım koşulları onayı (metnin bağlantısı etiketin içinde) ve
 * aydınlatma metni cümlesi (gösterim; onay kutusu değil). Metinler kişiliğin kitlesiyle herkese açık sayfalarda, yeni
 * sekmede açılır; gösterilen sürümler gövdeye girer. İkisinden biri yoksa kayıt yapılamaz.
 */
function RegistrationNotices({
  query,
  audience,
}: {
  query: ReturnType<typeof useCurrentNotices>;
  audience: SignupPersona;
}) {
  const t = useTranslations('auth.register');
  const { tk, has } = useKeyTranslator();
  if (query.isPending) {
    return (
      <p role="status" className="flex items-center gap-3 text-[15px] text-muted-foreground">
        <UcSes animated label={t('noticesLoading')} className="w-10" />
        {t('noticesLoading')}
      </p>
    );
  }
  if (query.isError) {
    return (
      <div role="alert" className={noticeVariants({ variant: 'destructive' })}>
        <p>{tk(problemMessageKey(query.error, has))}</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('noticesRetry')}
        </button>
      </div>
    );
  }
  const { privacy, terms } = registrationNotices(query.data);
  if (!privacy || !terms) return <p role="alert">{t('noticesUnavailable')}</p>;
  return (
    <div className="flex flex-col gap-3 text-[15px] leading-[22px] [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-3 [&_label]:text-[15px] [&>div]:mb-0">
      <CheckboxField
        name="terms_accepted"
        required
        label={t.rich('termsLabel', {
          link: (chunks) => (
            <MetinBaglantisi kind="terms_of_use" audience={audience}>
              {chunks}
            </MetinBaglantisi>
          ),
        })}
      />
      <p className="m-0 pl-8.5 [&_a]:font-semibold">
        {t.rich('privacyLine', {
          link: (chunks) => (
            <MetinBaglantisi kind="privacy_notice" audience={audience}>
              {chunks}
            </MetinBaglantisi>
          ),
        })}
      </p>
    </div>
  );
}

/** Hukuk metninin herkese açık sayfası, yeni sekmede (form doldurulurken kaybolmasın). */
function MetinBaglantisi({
  kind,
  audience,
  children,
}: {
  kind: 'terms_of_use' | 'privacy_notice';
  audience: SignupPersona;
  children: ReactNode;
}) {
  const t = useTranslations('auth.register');
  return (
    <Link href={legalPath(kind, audience)} target="_blank" rel="noopener">
      {children}
      <span className="sr-only"> {t('newTab')}</span>
    </Link>
  );
}
