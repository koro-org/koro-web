'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { ResultPanel } from '@/components/forms/result-panel';
import { buttonVariants } from '@/components/ui/button';
import { noticeVariants } from '@/components/ui/notice';
import { Link } from '@/i18n/navigation';
import type { MyRegistrationDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';
import { myRegistrationPath } from '@/lib/routes';

import { RegistrationForm } from './registration-form';

/**
 * Oturumlu okurun kayıt eylemi. Kaydı varsa (Go `my_registration`) durumu ve kayıt sayfasının bağlantısı; yoksa
 * "Kayıt ol" düğmesi formu açar. Kayıttan sonra sonuç (onaylandı / bekleme listesi / onay bekliyor) duyurulur.
 * Kayıt durumu sayfanın önbellekli verisine hiç karışmaz: bu bileşenin girdisi önbelleksiz okumadır.
 */
export function EventRegistration({
  eventId,
  registration,
}: {
  eventId: string;
  registration?: MyRegistrationDTO;
}) {
  const t = useTranslations('registration');
  const statuses = useTranslations('myEvents.statuses');
  const [created, setCreated] = useState<RegistrationSelfDTO>();
  const [open, setOpen] = useState(false);
  const formTitleId = useId();

  if (created) {
    return (
      <ResultPanel title={t(`result.${resultKey(created.status)}`)}>
        {created.status === 'waitlisted' && created.waitlist_position !== null ? (
          <p>{t('waitlistPosition', { position: created.waitlist_position })}</p>
        ) : null}
        <p>
          <Link href={myRegistrationPath(created.registration_id)}>{t('viewRegistration')}</Link>
        </p>
      </ResultPanel>
    );
  }
  if (registration) {
    return (
      <p className={noticeVariants()}>
        {t('alreadyRegistered', { status: statuses(registration.status) })}{' '}
        <Link href={myRegistrationPath(registration.registration_id)}>{t('viewRegistration')}</Link>
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonVariants({ size: 'lg' })}
      >
        {t('start')}
      </button>
    );
  }
  return (
    <section aria-labelledby={formTitleId}>
      <h3 id={formTitleId} tabIndex={-1} ref={focusOnMount} className="mt-0">
        {t('formTitle')}
      </h3>
      <RegistrationForm eventId={eventId} onRegistered={setCreated} />
    </section>
  );
}

function resultKey(status: RegistrationSelfDTO['status']): 'confirmed' | 'waitlisted' | 'pending' {
  if (status === 'waitlisted' || status === 'pending') return status;
  return 'confirmed';
}
