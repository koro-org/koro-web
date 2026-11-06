'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxGroup, RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { buttonVariants } from '@/components/ui/button';
import { noticeVariants } from '@/components/ui/notice';
import { Spinner } from '@/components/ui/spinner';
import { NoticeText } from '@/features/consent/notice-text';
import { isTermsNotCurrent } from '@/features/consent/terms';
import { TermsField } from '@/features/consent/terms-field';
import { useCurrentNotices } from '@/features/consent/use-current-notices';
import { legalPath } from '@/features/legal/paths';
import { Link } from '@/i18n/navigation';
import { useRegisterAccount } from '@/lib/api/generated/endpoints/identity/identity';
import type { ListCurrentNoticesAudience } from '@/lib/api/generated/model';
import { problemMessageKey } from '@/lib/api/problems';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { LOGIN_PATH, VERIFY_EMAIL_PATH } from '@/lib/routes';

import {
  registerBody,
  registerFormSchema,
  registrationNotices,
  SIGNUP_PERSONAS,
} from '../register-body';

/**
 * Kayıt (`registerAccount`). Yanıt her geçerli istekte 202'dir (adres yeni ya da kayıtlı; sızıntı yok): sonuç
 * metni de tektir. Aydınlatma metni gösterilir (onay kutusu değil); kullanım koşulları zorunlu "okudum, kabul
 * ediyorum" kutusudur (Q-17, BE-118): gösterilen sürüm `terms_notice_version_id` olarak gider; Go sürüm artık güncel
 * değil derse (`consent.terms_not_current`) metin yeniden çekilir, kutu boşalır, kullanıcı yeni metni onaylar.
 * İsteğe bağlı rızalar boş kutulardır ve yalnız Go'nun `collectable: true` dediği amaçlar için çıkar. Öğrenci `.edu.tr` adresiyle kayıt
 * olursa aynı doğrulama bağlantısı öğrenci doğrulamasını da tamamlar (BE-097; istemcide ek adım yok).
 */
export function RegisterForm() {
  const t = useTranslations('auth');
  const locale = useLocale();
  const [registered, setRegistered] = useState(false);
  const form = useApiForm(registerFormSchema, {
    signup_persona: 'student',
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    birth_date: '',
    terms_accepted: false,
    consents: {},
  });
  const persona = useWatch({ control: form.control, name: 'signup_persona' });
  const notices = useCurrentNotices(persona);
  const { mutateAsync } = useRegisterAccount();

  if (registered) {
    return (
      <ResultPanel title={t('register.doneTitle')}>
        <p>{t('register.doneBody')}</p>
        <p>
          <Link href={VERIFY_EMAIL_PATH}>{t('register.resendLink')}</Link>
        </p>
        <p>
          <Link href={LOGIN_PATH}>{t('register.loginLink')}</Link>
        </p>
      </ResultPanel>
    );
  }

  const shown = registrationNotices(notices.data ?? []);
  const labels = {
    signup_persona: t('fields.persona'),
    first_name: t('fields.firstName'),
    last_name: t('fields.lastName'),
    email: t('fields.email'),
    password: t('fields.password'),
    ...(persona === 'student' ? { birth_date: t('fields.birthDate') } : {}),
    ...(shown.terms && shown.privacy ? { terms_accepted: t('fields.termsAccepted') } : {}),
    ...(shown.consents.length > 0 ? { consents: t('fields.consents') } : {}),
  };

  return (
    <ApiForm
      id="register"
      form={form}
      labels={labels}
      submit={async (values) => {
        try {
          await mutateAsync({ data: registerBody(values, notices.data ?? [], locale) });
        } catch (error) {
          if (isTermsNotCurrent(error)) {
            form.setValue('terms_accepted', false);
            await notices.refetch();
          }
          throw error;
        }
      }}
      onSuccess={() => setRegistered(true)}
    >
      <RadioGroup
        name="signup_persona"
        required
        options={SIGNUP_PERSONAS.map((value) => ({ value, label: t(`personas.${value}`) }))}
      />
      <TextField name="first_name" autoComplete="given-name" required />
      <TextField name="last_name" autoComplete="family-name" required />
      <TextField
        name="email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        hint={persona === 'student' ? t('register.eduHint') : undefined}
        required
      />
      <TextField
        name="password"
        type="password"
        autoComplete="new-password"
        hint={t('fields.passwordHint')}
        required
      />
      {persona === 'student' ? (
        <TextField
          name="birth_date"
          type="date"
          autoComplete="bday"
          hint={t('register.birthDateHint')}
          required
        />
      ) : null}
      <RegistrationNotices query={notices} audience={persona} />
      {shown.terms && shown.privacy ? <TermsField notice={shown.terms} /> : null}
      {shown.consents.length > 0 ? (
        <CheckboxGroup
          name="consents"
          hint={t('register.consentsHint')}
          items={shown.consents.map((notice) => ({
            key: notice.purpose_code,
            label: notice.title,
            description: <NoticeText notice={notice} summary={t('register.readText')} />,
          }))}
        />
      ) : null}
      <SubmitButton>{t('register.submit')}</SubmitButton>
    </ApiForm>
  );
}

/**
 * Aydınlatma metni (gösterim; onay kutusu yok) ve metin yükleme durumu. Kullanım koşulları zorunlu kutunun altında
 * (`TermsField`); ikisinden biri yoksa kayıt yapılamaz.
 */
function RegistrationNotices({
  query,
  audience,
}: {
  query: ReturnType<typeof useCurrentNotices>;
  audience: ListCurrentNoticesAudience;
}) {
  const t = useTranslations('auth.register');
  const legal = useTranslations('legal');
  const { tk, has } = useKeyTranslator();
  if (query.isPending) return <Spinner label={t('noticesLoading')} />;
  if (query.isError) {
    return (
      <div role="alert" className={noticeVariants({ variant: 'destructive', className: 'mb-4' })}>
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
    <section aria-labelledby="register-notices">
      <h2 id="register-notices">{t('noticesTitle')}</h2>
      <p>{t('privacyIntro')}</p>
      <NoticeText notice={privacy} />
      <p className="text-sm">
        {t('noticePagesIntro')}{' '}
        <Link href={legalPath('privacy_notice', audience)} target="_blank" rel="noopener">
          {legal('privacy_notice.title')}
        </Link>
        {' · '}
        <Link href={legalPath('terms_of_use', audience)} target="_blank" rel="noopener">
          {legal('terms_of_use.title')}
        </Link>
      </p>
    </section>
  );
}
