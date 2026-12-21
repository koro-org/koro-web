'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import { CloseOrgForm } from '@/features/org/components/org-danger-forms';
import type { ReauthKind } from '@/features/security/reauth';
import { useApiAction } from '@/lib/actions/use-api-action';
import { adminVerifyOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { OrgPublicDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { ADMIN_PATHS } from '@/lib/routes';

import { useListReturn } from '../../components/list-return';

/** Bekleyen başvurunun reddi ve diğer kuruluşların kapanışı aynı onay ve kanıtı ister. */
export function AdminCloseOrg({
  orgId,
  reauth,
  rejection,
}: {
  orgId: string;
  reauth: ReauthKind;
  rejection?: { busy: boolean; onSubmittingChange: (submitting: boolean) => void };
}) {
  const t = useTranslations('admin.orgs.actions');
  const { href } = useListReturn(ADMIN_PATHS.orgs);
  return (
    <AcknowledgeGate warning={t('closeWarning')} label={t('closeAck')} disabled={rejection?.busy}>
      <CloseOrgForm
        orgId={orgId}
        reauth={reauth}
        doneHref={href}
        reasonHint={rejection ? t('rejectReasonHint') : undefined}
        onSubmittingChange={rejection?.onSubmittingChange}
      />
    </AcknowledgeGate>
  );
}

const row =
  'grid items-center gap-2 md:grid-cols-[14.375rem_minmax(0,1fr)] md:gap-6 [&>p]:m-0 max-md:[&>p]:row-start-1';
const trigger = 'w-full lg:panel:min-h-11 panel:text-[15px]';

/**
 * İlk tıklama yalnız ikinci adımı açar. Onay ve ret aynı anda başlatılamaz. Teyit yerinde
 * kalır, böylece Go'nun isteyebildiği ek doğrulama paneli de klavyeyle erişilebilir.
 */
export function ApplicationDecision({
  org,
  reauth,
  onVerified,
}: {
  org: Pick<OrgPublicDTO, 'org_id' | 'name' | 'kind'>;
  reauth: ReauthKind;
  onVerified: () => void;
}) {
  const t = useTranslations('admin.orgs.actions');
  const actions = useTranslations('appShell.actions');
  const { tk } = useKeyTranslator();
  const verify = useApiAction();
  const [closing, setClosing] = useState(false);
  const [step, setStep] = useState<'verify' | 'reject'>();
  const opener = useRef<HTMLButtonElement>(null);
  const busy = verify.pending || closing;
  const cancel = () => {
    setStep(undefined);
    opener.current?.focus();
  };
  const approve = async () => {
    const result = await verify.run(async () => okData(await adminVerifyOrg(org.org_id, {})));
    if (result.ok) onVerified();
  };

  return (
    <section className="flex flex-col gap-4 md:gap-6" aria-labelledby="admin-application-title">
      <h2 id="admin-application-title" className="m-0">
        {t('decisionTitle')}
      </h2>
      <div className={row}>
        <Button
          className={trigger}
          aria-describedby="admin-verify-effect"
          aria-expanded={step === 'verify'}
          disabled={busy || step === 'reject'}
          onClick={(event) => {
            opener.current = event.currentTarget;
            setStep(step ? undefined : 'verify');
          }}
        >
          {t('verify')}
        </Button>
        <p id="admin-verify-effect">{t('verifyEffect')}</p>
      </div>
      {org.kind !== 'platform' ? (
        <div className={row}>
          <Button
            variant="outline"
            className={`${trigger} border-destructive text-destructive hover:text-destructive`}
            aria-describedby="admin-reject-effect"
            aria-expanded={step === 'reject'}
            disabled={busy || step === 'verify'}
            onClick={(event) => {
              opener.current = event.currentTarget;
              setStep(step ? undefined : 'reject');
            }}
          >
            {t('reject')}
          </Button>
          <p id="admin-reject-effect">
            <strong>{t('rejectPermanent')}</strong> {t('rejectEffect')}
          </p>
        </div>
      ) : null}
      {step ? (
        <div
          role="group"
          aria-labelledby="admin-application-question"
          className="flex flex-col items-start gap-3 rounded-2xl border p-4 sm:p-5"
        >
          <h3 id="admin-application-question" className="m-0" tabIndex={-1} ref={focusOnMount}>
            {t(step === 'verify' ? 'verifyConfirm' : 'rejectConfirm', { name: org.name })}
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={cancel}>
              {t('cancelDecision')}
            </Button>
            {step === 'verify' ? (
              <Button
                aria-disabled={verify.blocked || undefined}
                aria-describedby={verify.wait > 0 ? 'admin-verify-wait' : undefined}
                onClick={() => void approve()}
              >
                {/* Üstteki açma düğmesi ekranda kalır; aynı adla ikinci düğme olmasın. */}
                {verify.pending ? actions('working') : t('taxIdReview.approveSubmit')}
              </Button>
            ) : null}
          </div>
          {step === 'verify' ? (
            <>
              <RetryAfterNote id="admin-verify-wait" left={verify.wait} />
              {verify.errorKey ? <FieldError role="alert">{tk(verify.errorKey)}</FieldError> : null}
            </>
          ) : (
            <AdminCloseOrg
              orgId={org.org_id}
              reauth={reauth}
              rejection={{ busy: closing, onSubmittingChange: setClosing }}
            />
          )}
        </div>
      ) : null}
    </section>
  );
}
