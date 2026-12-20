'use client';

import { CircleAlertIcon, MailIcon, QrCodeIcon, RefreshCwIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, type ReactNode, useContext } from 'react';

import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { QrCode } from '@/components/qr-code';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { FieldError } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { UcSes } from '@/components/ui/uc-ses';
import type { CtaMoment } from '@/features/events/detail';
import { exitOf, useExitText } from '@/features/registration/exit';
import { useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import {
  cancelMyRegistration,
  getMyTicket,
  reissueMyTicket,
  resendMyTicket,
} from '@/lib/api/generated/endpoints/events/events';
import type { RegistrationSelfDTO, TicketDTO } from '@/lib/api/generated/model';
import { useEphemeralRead } from '@/lib/api/ephemeral';
import { okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

/**
 * Bilet ve kayıt sayfasının tarayıcı parçaları (koro-design B18, WEB-110).
 *
 * Bilet (`getMyTicket`): kapıda okutulacak QR yükü (`qr_payload`, `KORO1:<token>`) ve elle giriş kodu (`manual_code`).
 * Yük **taşıyıcı kimlik bilgisidir**: ham fonksiyonla okunur (`useEphemeralRead`; TanStack önbelleği yok), yalnız
 * `TicketProvider`'ın belleğinde durur ve sökülünce silinir; sunucuda çizilmez, URL'ye/loga yazılmaz. QR tarayıcıda SVG
 * (`QrCode`, Q-19); yük metin olarak sayfaya yazılmaz. Koçan QR'ı 240 px, "Tam ekran aç" penceresinde 320 px.
 *
 * Eylemler: aynı bileti e-postayla yeniden gönder (`resendMyTicket`, 202; saatte en çok 3) ve bileti yenile
 * (`reissueMyTicket`; eski QR ve kod geçersiz, onay penceresiyle). Kayıttan çıkış (`cancelMyRegistration`; onaylı
 * kayıtta bilet geçersiz, bekleyen/sıradaki kayıt geri çekilir) onay penceresiyle, gerekçesiz; sayfa yeniden çizilir.
 * Her bilinçli tık yeni `Idempotency-Key`; 429 `Retry-After` beklemesi `useApiAction`'dan.
 */
type TicketQuery = ReturnType<typeof useEphemeralRead<TicketDTO>>;

const TicketContext = createContext<TicketQuery | null>(null);

function useTicket(): TicketQuery {
  const query = useContext(TicketContext);
  if (!query) throw new Error('bilet parçası TicketProvider içinde kullanılmalı');
  return query;
}

export function TicketProvider({
  registrationId,
  children,
}: {
  registrationId: string;
  children: ReactNode;
}) {
  const query = useEphemeralRead(registrationId, async (signal) =>
    okData(await getMyTicket(registrationId, { signal })),
  );
  return <TicketContext.Provider value={query}>{children}</TicketContext.Provider>;
}

/**
 * Mandalina koçanın koyu düğmesi (DS `koro-dugme--gece`). `cn` şart: `buttonVariants({ className })` çakışan sınıfı
 * birleştirmez, birincil rengi üstte kalıyordu.
 */
const geceDugme = cn(
  buttonVariants({ size: 'sm' }),
  'bg-koro-gece text-koro-gece-ustu hover:bg-koro-gece/90',
);

/** Onaylı biletin koçanı: QR (beyaz kutuda), "Girişte bu kodu göster.", elle giriş kodu, "Tam ekran aç". */
export function TicketStub() {
  const t = useTranslations('tickets.detail');
  const tActions = useTranslations('appShell.actions');
  const { tk, has, audience } = useKeyTranslator();
  const query = useTicket();
  const ticket = query.data;

  if (query.isError) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 text-center">
        <CircleAlertIcon aria-hidden="true" className="size-10" />
        <p className="m-0 font-bold">{t('error')}</p>
        <p className="m-0 text-[15px] leading-[22px]">
          {tk(problemMessageKey(query.error, has, audience))}
        </p>
        <button type="button" onClick={query.refetch} className={geceDugme}>
          {tActions('retry')}
        </button>
      </div>
    );
  }
  if (!ticket) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-6">
        <UcSes animated label={t('loading')} className="w-16" />
        <p className="m-0 text-[15px] font-bold">{t('loading')}</p>
      </div>
    );
  }
  return (
    <>
      <div className="rounded-[18px] bg-koro-beyaz p-3 leading-none">
        <QrCode
          value={ticket.qr_payload}
          label={t('qrLabel')}
          className="block h-auto max-w-full"
        />
      </div>
      <p className="m-0 text-[15px] leading-5 font-bold">{t('showAtEntry')}</p>
      <ManualCode code={ticket.manual_code} label={t('manualCode')} />
      <Dialog>
        <DialogTrigger className={geceDugme}>
          <QrCodeIcon aria-hidden="true" />
          {t('fullscreen')}
        </DialogTrigger>
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          className="top-0 left-0 flex h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 flex-col items-center justify-center gap-5 rounded-none border-0 bg-koro-beyaz p-6 text-koro-gece"
        >
          <DialogTitle className="sr-only">{t('qrLabel')}</DialogTitle>
          <DialogClose
            aria-label={t('close')}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'icon' }),
              'absolute top-4 right-4 bg-koro-beyaz text-koro-gece ring-[1.5px] ring-koro-gece ring-inset hover:bg-koro-beyaz hover:text-koro-gece',
            )}
          >
            <XIcon aria-hidden="true" />
          </DialogClose>
          <div className="flex w-full max-w-110 justify-center leading-none">
            <QrCode
              value={ticket.qr_payload}
              label={t('qrLabel')}
              size={320}
              className="block h-auto max-w-full"
            />
          </div>
          <p className="m-0 text-center text-[15px]">
            {t('manualCode')}{' '}
            <strong className="tracking-[0.08em] tabular-nums">{ticket.manual_code}</strong>
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ManualCode({ code, label }: { code: string; label: string }) {
  return (
    <p className="m-0 flex flex-col items-center gap-0.5 text-[13px] leading-[18px]">
      <span>{label}</span>
      <strong className="text-xl leading-[26px] tracking-[0.08em] tabular-nums">{code}</strong>
    </p>
  );
}

const sideButton = buttonVariants({ variant: 'secondary', size: 'sm' });

/** "Bileti yeniden gönder" ve "Bileti yenile" (onay penceresiyle); onaylı ve bileti hazır kayıtta. */
export function TicketMailActions({ registrationId }: { registrationId: string }) {
  const t = useTranslations('tickets.detail');
  const query = useTicket();
  const resendKey = useIdempotencyKeeper();
  const reissueKey = useIdempotencyKeeper();
  const resend = useApiAction();
  const reissue = useApiAction();
  const { tk } = useKeyTranslator();

  const sendAgain = async () => {
    const result = await resend.run(async () => {
      await resendMyTicket(registrationId, { headers: resendKey.headers() });
      resendKey.reset();
    });
    if (result.ok) toast.success(t('resent'));
  };
  const renew = async () => {
    const result = await reissue.run(async () => {
      const next = okData(await reissueMyTicket(registrationId, { headers: reissueKey.headers() }));
      reissueKey.reset();
      return next;
    });
    if (result.ok) {
      query.replace(result.value);
      toast.success(t('reissued'));
    }
  };

  return (
    <>
      <button
        type="button"
        className={sideButton}
        aria-disabled={resend.blocked || undefined}
        aria-describedby={resend.wait > 0 ? 'ticket-resend-wait' : undefined}
        onClick={() => {
          if (!resend.blocked) void sendAgain();
        }}
      >
        <MailIcon aria-hidden="true" />
        {t('resend')}
      </button>
      <AlertDialog>
        <AlertDialogTrigger
          className={sideButton}
          aria-disabled={reissue.blocked || undefined}
          aria-describedby={reissue.wait > 0 ? 'ticket-reissue-wait' : undefined}
        >
          <RefreshCwIcon aria-hidden="true" />
          {t('reissue')}
        </AlertDialogTrigger>
        <ConfirmContent
          title={t('reissueTitle')}
          body={t('reissueBody')}
          confirm={t('reissue')}
          onConfirm={() => void renew()}
        />
      </AlertDialog>
      <RetryAfterNote id="ticket-resend-wait" left={resend.wait} />
      <RetryAfterNote id="ticket-reissue-wait" left={reissue.wait} />
      {resend.errorKey ? (
        <FieldError role="alert" className="basis-full">
          {tk(resend.errorKey)}
        </FieldError>
      ) : null}
      {reissue.errorKey ? (
        <FieldError role="alert" className="basis-full">
          {tk(reissue.errorKey)}
        </FieldError>
      ) : null}
    </>
  );
}

/**
 * Kayıttan çıkış: onaylı kayıtta "Kaydı iptal et", onay bekleyende "Onay talebini geri çek", sıradakinde "Bekleme
 * listesinden çık" (WEB-175 K06; metinler etkinlik sayfasındaki kayıt kartıyla ortak). Onay penceresi (Vazgeç önce);
 * başarıda bildirim ve sayfa sunucuda yeniden çizilir.
 */
export function CancelRegistration({
  registrationId,
  status = 'confirmed',
  until,
}: {
  registrationId: string;
  status?: RegistrationSelfDTO['status'];
  /** Kulübün son iptal anı (yalnız onaylı kayıtta gösterilir). */
  until?: CtaMoment;
}) {
  const router = useRouter();
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const text = useExitText(exitOf(status), until);
  const cancel = async () => {
    const result = await action.run(async () =>
      okData(await cancelMyRegistration(registrationId, {})),
    );
    if (result.ok) {
      toast.info(text.done);
      router.refresh();
    }
  };
  return (
    <div className="mx-5 mb-5 flex flex-col items-start gap-2">
      <AlertDialog>
        <AlertDialogTrigger
          className={sideButton}
          aria-disabled={action.blocked || undefined}
          aria-describedby={action.wait > 0 ? 'ticket-cancel-wait' : undefined}
        >
          {text.label}
        </AlertDialogTrigger>
        <ConfirmContent
          title={text.title}
          body={text.body}
          confirm={text.confirm}
          onConfirm={() => void cancel()}
        />
      </AlertDialog>
      <RetryAfterNote id="ticket-cancel-wait" left={action.wait} />
      {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
    </div>
  );
}

function ConfirmContent({
  title,
  body,
  confirm,
  onConfirm,
}: {
  title: string;
  body: string;
  confirm: string;
  onConfirm: () => void;
}) {
  const t = useTranslations('tickets.detail');
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{body}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter className="sm:[&>*]:flex-1">
        <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={onConfirm}>
          {confirm}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
