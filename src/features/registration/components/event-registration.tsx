'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { ResultPanel } from '@/components/forms/result-panel';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { MyRegistrationDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';
import { myRegistrationPath, myTicketPath } from '@/lib/routes';

import { RegistrationForm } from './registration-form';

/** Kayıt geçerli bilet taşıyor mu (onaylı ya da kapıdan girmiş): birincil eylem "Bileti göster". */
const HAS_TICKET: ReadonlySet<MyRegistrationDTO['status']> = new Set(['confirmed', 'checked_in']);

/**
 * Oturumlu okurun kayıt eylemi (etkinlik detayının kayıt kartı ve mobil çubuğu, WEB-099). Duruma göre tek birincil
 * eylem (AS §4.3): kaydı yoksa "Kayıt ol" (kontenjan doluysa `waitlist` → "Bekleme listesine gir") formu açar; onaylı
 * kayıtta "Bileti göster"; onay/sıra bekleyende ikincil "Kaydını görüntüle" (iptal orada). Altındaki tek satır
 * okurun kaydının durumu, kaydı yoksa etkinliğin satırı (`note`: "48 kişi katılıyor", "Son 3 yer").
 * Form ya da sonuç açılınca kök `data-expanded` taşır: detay şablonu yapışkanlığı kaldırır.
 * Kayıt durumu sayfanın önbellekli verisine hiç karışmaz: bu bileşenin girdisi önbelleksiz okumadır.
 */
export function EventRegistration({
  eventId,
  registration,
  waitlist = false,
  note,
}: {
  eventId: string;
  registration?: MyRegistrationDTO;
  waitlist?: boolean;
  note?: ReactNode;
}) {
  const t = useTranslations('registration');
  const detail = useTranslations('events.detail');
  const statuses = useTranslations('myEvents.statuses');
  const [created, setCreated] = useState<RegistrationSelfDTO>();
  const [open, setOpen] = useState(false);
  const formTitleId = useId();

  if (created) {
    return (
      <div data-expanded="" className="w-full">
        <ResultPanel title={t(`result.${resultKey(created.status)}`)}>
          {created.status === 'waitlisted' && created.waitlist_position !== null ? (
            <p>{t('waitlistPosition', { position: created.waitlist_position })}</p>
          ) : null}
          <p>
            <Link href={myRegistrationPath(created.registration_id)}>{t('viewRegistration')}</Link>
          </p>
        </ResultPanel>
      </div>
    );
  }
  if (registration) {
    const ticket = HAS_TICKET.has(registration.status);
    return (
      <>
        <span data-slot="cta-action" className="flex">
          <Link
            href={
              ticket
                ? myTicketPath(registration.registration_id)
                : myRegistrationPath(registration.registration_id)
            }
            className={buttonVariants({ variant: ticket ? 'default' : 'outline' })}
          >
            {ticket ? detail('showTicket') : t('viewRegistration')}
          </Link>
        </span>
        <p data-slot="cta-note" className="m-0 text-sm text-muted-foreground">
          {statuses(registration.status)}
        </p>
      </>
    );
  }
  if (!open) {
    return (
      <>
        <span data-slot="cta-action" className="flex">
          <button type="button" onClick={() => setOpen(true)} className={buttonVariants()}>
            {waitlist ? detail('waitlistJoin') : t('start')}
          </button>
        </span>
        {note}
      </>
    );
  }
  return (
    <section aria-labelledby={formTitleId} data-expanded="" className="w-full">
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
