'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { noticeVariants } from '@/components/ui/notice';
import { adminRevealPayoutIban } from '@/lib/api/generated/endpoints/ledger/ledger';
import { adminRevealBankAccountIban } from '@/lib/api/generated/endpoints/parties/parties';
import {
  adminRevealCollectionAccountIban,
  adminRevealIncomingTransferIban,
  adminRevealRefundIban,
} from '@/lib/api/generated/endpoints/payments/payments';
import type { AdminRevealIncomingTransferIbanField } from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';

import { breakGlassHeaders, breakGlassSchema } from '../../break-glass';
import { ToggleSection } from '../../components/toggle-section';
import { canHint } from '../../roles';

/**
 * "IBAN'ı göster" (Q-27; BE-129 gerekçeli gösterme uçları; 03 §6.3 break-glass gibi). Finans yanıtlarının hepsi
 * maskelidir; EFT'yi bankada yazacak ya da numarayı kanıtla/bankayla karşılaştıracak finans/platform yöneticisi
 * **tek bir numarayı** gerekçeyle ister. Her çağrı Go'da gerekçe, alan ve maskeli numarayla denetim kaydına yazılır
 * (`break_glass`), hız sınıfı `break_glass`, yanıt `no-store`. Bu bileşen **tam IBAN'ın web'deki tek yeridir**
 * (`finance-architecture.test.ts`):
 *
 * - Gösterme uçları (`adminReveal…Iban`) yalnız burada, Orval'ın ham fonksiyonuyla ve `NO_STORE` ile çağrılır (TanStack
 *   önbelleği, Next veri önbelleği, HTTP önbelleği yok). Gerekçe `breakGlassHeaders` (RFC 8187 UTF-8; tek yer).
 * - Numara yalnız bu bileşenin durumunda durur: adres çubuğu, geçmiş, tarayıcı deposu, log, üst bileşen yok; yalnız
 *   ekrana (`<code>`) ve kopyala düğmesiyle panoya gider. `REVEAL_SECONDS` sonra, "Gizle" ile, bileşen kalkınca
 *   (sayfadan çıkış) ve `pagehide`'da (bfcache'e giren sayfa geri gelince numara görünmesin) silinir. Yeniden görmek
 *   yeni gerekçe ve yeni denetim kaydı ister.
 * - Gerekçe formu yalnız açıkken vardır; numara gelince form (ve gerekçe) kapanır.
 * - Düğme ipucu `canHint(roles, 'ibanReveal')` (fin, pad); karar Go'da (403). MFA'lı oturum isteyen Go 403'ü
 *   `useStepUpGuard` ile bir kez yinelenir. 422 (gerekçe), 403, 404 (kayıtta numara yok) ve 429 (break-glass sınırı)
 *   anlamlı iletiyle form düzeyinde.
 */
export const REVEAL_SECONDS = 60;

export type IbanRevealTarget =
  | { kind: 'bankAccount'; id: string }
  | { kind: 'payout'; id: string }
  | { kind: 'collectionAccount'; id: string }
  | { kind: 'transfer'; id: string; field: AdminRevealIncomingTransferIbanField }
  | { kind: 'refund'; id: string };

const reasonSchema = breakGlassSchema().pick({ reason: true });

/** Tek çağrı yeri: hedefin gösterme ucu, gerekçe başlığıyla ve önbelleksiz. */
function reveal(target: IbanRevealTarget, headers: Record<string, string>) {
  const init = { ...NO_STORE, headers };
  switch (target.kind) {
    case 'bankAccount':
      return adminRevealBankAccountIban(target.id, init);
    case 'payout':
      return adminRevealPayoutIban(target.id, init);
    case 'collectionAccount':
      return adminRevealCollectionAccountIban(target.id, init);
    case 'transfer':
      return adminRevealIncomingTransferIban(target.id, { field: target.field }, init);
    case 'refund':
      return adminRevealRefundIban(target.id, init);
  }
}

/** Yanıttan yalnız numara alınır (Go'nun maskeli kopyası atılır; ekranda zaten var). */
async function revealNumber(target: IbanRevealTarget, headers: Record<string, string>) {
  return okData(await reveal(target, headers)).iban;
}

const NS = 'admin.finance.ibanReveal.errors';

/** Gösterme ucunun hataları → anlamlı ileti; MFA, koşul kapısı gibi ortak kodlar olduğu gibi geçer. */
export function revealError(error: unknown, kind: IbanRevealTarget['kind']): unknown {
  if (!(error instanceof ApiError)) return error;
  if (error.status === 429) return new FormMessageError(`${NS}.rateLimited`);
  if (error.status === 422 || error.code === 'authz.break_glass_reason_required') {
    return new FormMessageError(`${NS}.reason`);
  }
  if (error.status === 404) return new FormMessageError(`${NS}.notFound`);
  if (error.status === 403 && error.code === 'forbidden') {
    // Koro'nun kendi hesabının tarafı yok; ötekilerde 403 taraf kuralıdır (BE-229, BE-256).
    return new FormMessageError(
      kind === 'collectionAccount' ? `${NS}.forbidden` : 'partyErrors.forbidden',
    );
  }
  return error;
}

/** Bankada okunur biçim: dörderli gruplar (`TR33 0006 1005 …`); kopyalanan değer boşluksuz. */
function grouped(number: string): string {
  return number.replace(/(.{4})(?=.)/g, '$1 ');
}

const formId = (target: IbanRevealTarget) =>
  `iban-reveal-${target.kind}-${target.id}${target.kind === 'transfer' ? `-${target.field}` : ''}`;

type Revealed = { iban: string; until: number };

export function IbanReveal({
  target,
  roles,
}: {
  target: IbanRevealTarget;
  roles: readonly string[];
}) {
  const t = useTranslations('admin.finance.ibanReveal');
  const [revealed, setRevealed] = useState<Revealed>();
  const [left, setLeft] = useState(REVEAL_SECONDS);
  const [notice, setNotice] = useState<string>();
  const id = formId(target);

  useEffect(() => {
    if (!revealed) return;
    const tick = () => {
      const seconds = Math.ceil((revealed.until - Date.now()) / 1000);
      if (seconds > 0) {
        setLeft(seconds);
        return;
      }
      setRevealed(undefined);
      setNotice(t('expired'));
    };
    const timer = setInterval(tick, 1000);
    const hide = () => setRevealed(undefined);
    window.addEventListener('pagehide', hide);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pagehide', hide);
    };
  }, [revealed, t]);

  if (!canHint(roles, 'ibanReveal')) return null;

  const copy = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.iban);
      setNotice(t('copied'));
    } catch {
      setNotice(t('copyFailed'));
    }
  };

  return (
    <div>
      {revealed ? (
        <div
          role="group"
          aria-labelledby={`${id}-shown`}
          className={noticeVariants({ variant: 'warning', className: 'mb-3 flex flex-col gap-2' })}
        >
          <p id={`${id}-shown`} tabIndex={-1} ref={focusOnMount} className="font-medium">
            {t('fullIban')}
          </p>
          <p className="font-mono text-lg tracking-wider wrap-anywhere">
            <code>{grouped(revealed.iban)}</code>
          </p>
          <p className="text-sm">{t('hidesIn', { seconds: left })}</p>
          <button
            type="button"
            onClick={() => void copy()}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('copy')}
          </button>{' '}
          <button
            type="button"
            onClick={() => {
              setRevealed(undefined);
              setNotice(t('hidden'));
            }}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('hide')}
          </button>
          <p>{t('clipboardHint')}</p>
        </div>
      ) : (
        <ToggleSection label={t('show')}>
          {(close) => (
            <RevealForm
              id={id}
              target={target}
              onCancel={close}
              onRevealed={(iban) => {
                setNotice(undefined);
                setLeft(REVEAL_SECONDS);
                setRevealed({ iban, until: Date.now() + REVEAL_SECONDS * 1000 });
              }}
            />
          )}
        </ToggleSection>
      )}
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
    </div>
  );
}

function RevealForm({
  id,
  target,
  onCancel,
  onRevealed,
}: {
  id: string;
  target: IbanRevealTarget;
  onCancel: () => void;
  onRevealed: (iban: string) => void;
}) {
  const t = useTranslations('admin.finance.ibanReveal');
  const tc = useTranslations('admin.finance.common');
  const guard = useStepUpGuard();
  const form = useApiForm(reasonSchema, { reason: '' });
  return (
    <div role="group" aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`} tabIndex={-1} ref={focusOnMount}>
        {t('show')}
      </p>
      <p>{t('intro', { seconds: REVEAL_SECONDS })}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{ reason: t('reason') }}
        submit={async ({ reason }) => {
          try {
            return await guard(() => revealNumber(target, breakGlassHeaders({ reason })));
          } catch (error) {
            throw revealError(error, target.kind);
          }
        }}
        onSuccess={onRevealed}
      >
        <TextField name="reason" hint={t('reasonHint')} autoComplete="off" required />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {tc('cancel')}
      </button>
    </div>
  );
}
