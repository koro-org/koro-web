'use client';

import { CircleAlertIcon, InfoIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react';

import { useHydrated } from '@/components/forms/client-form';
import {
  KoroSheet,
  KoroSheetClose,
  KoroSheetContent,
  KoroSheetTrigger,
} from '@/components/koro/koro-sheet';
import { OnayPenceresi } from '@/components/koro/onay-penceresi';
import { buttonVariants } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { UcSes } from '@/components/ui/uc-ses';
import { Link, useRouter } from '@/i18n/navigation';
import { cancelMyRegistration } from '@/lib/api/generated/endpoints/events/events';
import type { MyRegistrationDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';
import { TICKETS_PATH, ticketPath } from '@/lib/routes';

import { REGISTRATION_HASH } from '../return-path';
import { RegistrationForm } from './registration-form';
import {
  DurumRozeti,
  KayitOzeti,
  MiniBilet,
  type RegistrationCalendar,
  type RegistrationSummary,
} from './registration-parts';

/** Kayıt geçerli bilet taşıyor mu (onaylı ya da kapıdan girmiş): birincil eylem "Bileti göster". */
const HAS_TICKET: ReadonlySet<MyRegistrationDTO['status']> = new Set(['confirmed', 'checked_in']);

const NOTE = 'm-0 text-[15px] leading-[22px] text-muted-foreground';

/**
 * Pencereyi açan "Etkinliğe kaydol" / "Bekleme listesine gir". Hidrasyona kadar `disabled` (`ClientSubmitButton` kuralı,
 * WEB-051): sunucu HTML'indeki düğmenin tıklaması hiçbir şey açmaz, sessizce kaybolurdu (WEB-151).
 */
function StartButton({
  waitlist,
  disabled = false,
  ...props
}: Omit<ComponentProps<'button'>, 'children' | 'className' | 'type'> & { waitlist: boolean }) {
  const t = useTranslations('registration');
  const hydrated = useHydrated();
  return (
    <button {...props} type="button" disabled={disabled || !hydrated} className={buttonVariants()}>
      {waitlist ? t('waitlistJoin') : t('start')}
    </button>
  );
}

/**
 * Okurun oturumu ve kaydı okunurken (`RegistrationAction`'ın `<Suspense>` yedeği) aynı görünüm, düğme kapalı. Yedek
 * bilerek canlı değildir: React bekleyen sınırın yedeğini hidrasyona almaz ve hazır içeriği bile önceki gösterimden en
 * erken 300 ms sonra yerine koyar; açık görünen düğmeye o arada basan okurun tıklaması kaybolurdu. İstemci gezinmesinde
 * de oturumlu okura giriş penceresi açmaz (WEB-151).
 */
export function RegistrationPending({
  waitlist = false,
  approval = false,
  note,
}: {
  waitlist?: boolean;
  approval?: boolean;
  note?: ReactNode;
}) {
  const t = useTranslations('registration');
  return (
    <>
      {waitlist ? <DurumRozeti tone="dolu">{t('fullBadge')}</DurumRozeti> : null}
      <span data-slot="cta-action" className="flex">
        <StartButton waitlist={waitlist} disabled />
      </span>
      {note ?? (approval ? <p className={NOTE}>{t('approvalLine')}</p> : null)}
    </>
  );
}

/**
 * Oturumlu okurun kayıt eylemi (koro-design S1 `koro-kayit-karti` + `#kayit-sheet` + "Kaydın tamam"; WEB-099 →
 * WEB-109). Kayıt kartında ve telefonun eylem çubuğunda ayrı ayrı çizilir (`data-slot`: `cta-status` rozet, `cta-action`
 * düğme, `cta-note` satır, `cta-extra` ikincil metin düğmesi; çubuk rozeti ve ikinciliyi gizler).
 *
 * - Kaydı yoksa "Etkinliğe kaydol" (kontenjan doluysa "Bekleme listesine gir") **pencereyi** açar: etkinlik özeti + kulübün
 *   kayıt formu (`RegistrationForm`; onaylı etkinlikte ve bekleme listesinde not). Gönderilince pencere "Kaydın tamam."
 *   (mini bilet, Takvimine ekle, Bileti göster), "Kaydın alındı." (Kaydını görüntüle) ya da "Bekleme listesindesin.
 *   Sıran: N." (Biletlere git) olur; sayfanın kayıt durumu yenilenir (`router.refresh()`).
 * - Onaylı kayıt: "Kayıtlısın" + "Bileti göster" + "Kaydın onaylandı" + "Kaydı iptal et" (onaylı pencere).
 * - Onay bekleyen: "Onay bekleniyor" + "Kaydı iptal et" + satır. Bekleme listesinde: rozet + "Bekleme listesinden çık" +
 *   "Sıran: N" (Go `my_registration.waitlist_position`, BE-242).
 * İptal ve listeden çıkma `cancelMyRegistration` (gerekçesiz); süre geçtiyse Go'nun iletisi pencerede.
 */
export function EventRegistration({
  eventId,
  registration,
  waitlist = false,
  approval = false,
  note,
  summary,
  calendar,
}: {
  eventId: string;
  registration?: MyRegistrationDTO;
  waitlist?: boolean;
  /** Kulüp onaylayınca kesinleşir (`registration_mode: manual`). */
  approval?: boolean;
  /** Kaydı yokken kartın altındaki etkinlik satırı ("14 kişi katılıyor"). */
  note?: ReactNode;
  summary: RegistrationSummary;
  calendar?: RegistrationCalendar;
}) {
  const t = useTranslations('registration');
  if (registration) return <ExistingRegistration registration={registration} />;
  return (
    <RegistrationSheet
      eventId={eventId}
      waitlist={waitlist}
      approval={approval}
      summary={summary}
      calendar={calendar}
      note={note ?? (approval ? <p className={NOTE}>{t('approvalLine')}</p> : null)}
    />
  );
}

function ExistingRegistration({ registration }: { registration: MyRegistrationDTO }) {
  const t = useTranslations('registration');
  const router = useRouter();
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const [confirming, setConfirming] = useState(false);
  const ticket = HAS_TICKET.has(registration.status);
  const waitlisted = registration.status === 'waitlisted';
  const pending = registration.status === 'pending';

  async function cancel() {
    const result = await action.run(async () =>
      okData(await cancelMyRegistration(registration.registration_id, {})),
    );
    if (!result.ok) return;
    setConfirming(false);
    toast.info(waitlisted ? t('leftToast') : t('cancelledToast'));
    router.refresh();
  }

  const cancelLabel = waitlisted ? t('leaveWaitlist') : t('cancel');
  const dialog = (
    <OnayPenceresi
      open={confirming}
      onOpenChange={setConfirming}
      title={waitlisted ? t('leaveTitle') : t('cancelTitle')}
      body={waitlisted ? t('leaveBody') : t('cancelBody')}
      cancel={t('back')}
      confirm={waitlisted ? t('leaveConfirm') : t('cancelConfirm')}
      onConfirm={() => void cancel()}
      pending={action.pending}
      error={action.errorKey ? tk(action.errorKey) : undefined}
    />
  );

  if (ticket) {
    return (
      <>
        <DurumRozeti tone="kayitli">{t('registered')}</DurumRozeti>
        <span data-slot="cta-action" className="flex">
          <Link href={ticketPath(registration.registration_id)} className={buttonVariants()}>
            {t('showTicket')}
          </Link>
        </span>
        <p data-slot="cta-note" className={NOTE}>
          {t('confirmedLine')}
        </p>
        {registration.status === 'confirmed' ? (
          <p data-slot="cta-extra" className="m-0">
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="-ml-2 inline-flex min-h-11 items-center rounded-full px-2 text-[15px] font-semibold text-foreground underline underline-offset-[3px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t('cancel')}
            </button>
          </p>
        ) : null}
        {dialog}
      </>
    );
  }
  if (pending || waitlisted) {
    return (
      <>
        <DurumRozeti tone="bekleme">{t(pending ? 'awaiting' : 'onWaitlist')}</DurumRozeti>
        <span data-slot="cta-action" className="flex">
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className={buttonVariants({ variant: 'secondary' })}
          >
            {cancelLabel}
          </button>
        </span>
        <p data-slot="cta-note" className={NOTE}>
          {pending
            ? t('awaitingLine')
            : registration.waitlist_position != null
              ? t('waitlistPosition', { position: registration.waitlist_position })
              : t('waitlistLine')}
        </p>
        {dialog}
      </>
    );
  }
  // Kapıya gelmeyen ya da başka son durum: yalnız kayıt sayfasına bağlantı.
  return (
    <>
      <span data-slot="cta-action" className="flex">
        <Link
          href={ticketPath(registration.registration_id)}
          className={buttonVariants({ variant: 'secondary' })}
        >
          {t('viewRegistration')}
        </Link>
      </span>
    </>
  );
}

/** Kayıt penceresi: form, sonra sonuç. */
function RegistrationSheet({
  eventId,
  waitlist,
  approval,
  summary,
  calendar,
  note,
}: {
  eventId: string;
  waitlist: boolean;
  approval: boolean;
  summary: RegistrationSummary;
  calendar?: RegistrationCalendar;
  note?: ReactNode;
}) {
  const t = useTranslations('registration');
  const router = useRouter();
  const [created, setCreated] = useState<RegistrationSelfDTO>();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    // Kart ve mobil çubuk birlikte çizilir. Yalnız görünür olan açılır ve kapanışta odağı geri alır.
    if (window.location.hash !== REGISTRATION_HASH || !trigger.current?.getClientRects().length) {
      return;
    }
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', `${pathname}${search}`);
    setOpen(true);
  }, [eventId]);

  return (
    <>
      {waitlist ? <DurumRozeti tone="dolu">{t('fullBadge')}</DurumRozeti> : null}
      <KoroSheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          // Sonuç görüldükten sonra kapanınca kart okurun yeni kaydını gösterir.
          if (!next && created) router.refresh();
        }}
      >
        <span ref={trigger} data-slot="cta-action" className="flex">
          <KoroSheetTrigger asChild>
            <StartButton waitlist={waitlist} />
          </KoroSheetTrigger>
        </span>
        <KoroSheetContent title={t('sheetTitle')}>
          {created ? (
            <RegistrationResult created={created} summary={summary} calendar={calendar} />
          ) : (
            <>
              <KayitOzeti summary={summary} />
              <RegistrationForm
                eventId={eventId}
                onRegistered={setCreated}
                footer={
                  <>
                    {approval || waitlist ? (
                      <p className="m-0 flex items-start gap-2 text-[15px] leading-[22px] text-muted-foreground">
                        <InfoIcon aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" />
                        {waitlist ? t('waitlistNote') : t('approvalNote')}
                      </p>
                    ) : null}
                  </>
                }
                cancel={
                  <KoroSheetClose className={buttonVariants({ variant: 'secondary' })}>
                    {t('back')}
                  </KoroSheetClose>
                }
              />
            </>
          )}
        </KoroSheetContent>
      </KoroSheet>
      {note}
    </>
  );
}

/** "Kaydın tamam" (S1 `kayit-tamam`): onaylı, onay bekleyen ve bekleme listesi sonuçları; pencerede. */
function RegistrationResult({
  created,
  summary,
  calendar,
}: {
  created: RegistrationSelfDTO;
  summary: RegistrationSummary;
  calendar?: RegistrationCalendar;
}) {
  const t = useTranslations('registration.done');
  if (created.status === 'pending') {
    return (
      <section
        role="status"
        aria-labelledby="kayit-sonuc"
        className="flex flex-col items-start gap-3 pt-2"
      >
        <UcSes className="w-16" />
        <h3 id="kayit-sonuc" className="m-0 text-[26px] leading-8 font-bold tracking-[-0.02em]">
          {t('pendingTitle')}
        </h3>
        <p className="m-0 text-base leading-6 text-muted-foreground">{t('pendingBody')}</p>
        <Link
          href={ticketPath(created.registration_id)}
          className={cn(buttonVariants(), 'mt-3 w-full')}
        >
          {t('viewRegistration')}
        </Link>
      </section>
    );
  }
  if (created.status === 'waitlisted') {
    const position = created.waitlist_position;
    return (
      <section
        role="status"
        aria-labelledby="kayit-sonuc"
        className="flex flex-col items-start gap-3 pt-2"
      >
        <div className="my-4 w-full">
          <MiniBilet
            summary={summary}
            stub={position != null ? t('stubPosition', { position }) : t('stubWaiting')}
            waiting
          />
        </div>
        <h3 id="kayit-sonuc" className="m-0 text-[26px] leading-8 font-bold tracking-[-0.02em]">
          {position != null ? t('waitlistTitle', { position }) : t('waitlistTitleBare')}
        </h3>
        <p className="m-0 text-base leading-6 text-muted-foreground">{t('waitlistBody')}</p>
        <Link href={TICKETS_PATH} className={cn(buttonVariants(), 'mt-3 w-full')}>
          {t('toTickets')}
        </Link>
      </section>
    );
  }
  return (
    <section
      role="status"
      aria-labelledby="kayit-sonuc"
      className="flex flex-col gap-5 rounded-koro-pano bg-koro-mor px-6 pt-12 pb-6 text-koro-mor-ustu"
    >
      <MiniBilet summary={summary} stub={t('stubEntry')} />
      <div>
        <h3 id="kayit-sonuc" className="m-0 text-[28px] leading-8 font-bold tracking-[-0.025em]">
          {t('confirmedTitle')}
        </h3>
        <p className="mt-2 mb-0 text-base leading-6">{t('confirmedBody')}</p>
      </div>
      <div className="flex flex-wrap gap-3 *:flex-[1_1_160px]">
        {calendar ? (
          <a
            href={calendar.href}
            download={calendar.fileName}
            className={cn(
              buttonVariants(),
              'bg-koro-limon text-koro-limon-ustu hover:bg-koro-limon/90',
            )}
          >
            {t('addToCalendar')}
          </a>
        ) : null}
        <Link
          href={ticketPath(created.registration_id)}
          className={cn(buttonVariants(), 'bg-koro-gece text-koro-gece-ustu hover:bg-koro-gece/90')}
        >
          {t('showTicket')}
        </Link>
      </div>
    </section>
  );
}

/** Oturum kapalıyken "Etkinliğe kaydol" penceresi: özet ve geri dönüş bilgisi, Giriş yap · Hesap oluştur. */
export function RegistrationSignIn({
  waitlist = false,
  approval = false,
  note,
  summary,
  loginHref,
  registerHref,
}: {
  waitlist?: boolean;
  approval?: boolean;
  note?: ReactNode;
  summary: RegistrationSummary;
  loginHref: { pathname: string; query: Record<string, string> };
  registerHref: { pathname: string; query: Record<string, string> };
}) {
  const t = useTranslations('registration');
  return (
    <>
      {waitlist ? <DurumRozeti tone="dolu">{t('fullBadge')}</DurumRozeti> : null}
      <KoroSheet>
        <span data-slot="cta-action" className="flex">
          <KoroSheetTrigger asChild>
            <StartButton waitlist={waitlist} />
          </KoroSheetTrigger>
        </span>
        <KoroSheetContent title={t('sheetTitle')}>
          <KayitOzeti summary={summary} />
          <div className="flex flex-col gap-3">
            <p className="mt-2 mb-0 text-[22px] leading-7 font-bold tracking-[-0.015em]">
              {t('signInTitle')}
            </p>
            <p className="m-0 text-[15px] leading-[22px] text-muted-foreground">
              {t('signInBody')}
            </p>
            <div className="mt-2 flex flex-wrap gap-3 *:flex-[1_1_160px]">
              <Link href={loginHref} rel="nofollow" className={buttonVariants()}>
                {t('signIn')}
              </Link>
              <Link
                href={registerHref}
                rel="nofollow"
                className={buttonVariants({ variant: 'secondary' })}
              >
                {t('createAccount')}
              </Link>
            </div>
          </div>
        </KoroSheetContent>
      </KoroSheet>
      {note ?? (approval ? <p className={NOTE}>{t('approvalLine')}</p> : null)}
    </>
  );
}

/** Kayıt kapalı ya da dolu: rozet + satır (S1 "Dolu", "İptal edildi"). */
export function RegistrationClosed({
  tone,
  label,
  line,
}: {
  tone: 'dolu' | 'iptal';
  label: string;
  line: string;
}) {
  return (
    <>
      <DurumRozeti tone={tone}>
        {tone === 'iptal' ? <CircleAlertIcon aria-hidden="true" className="size-3.75" /> : null}
        {label}
      </DurumRozeti>
      <p data-slot="cta-note" className={NOTE}>
        {line}
      </p>
    </>
  );
}
