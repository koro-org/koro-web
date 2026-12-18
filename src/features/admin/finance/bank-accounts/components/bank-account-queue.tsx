'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { CheckboxField, TextAreaField } from '@/components/forms/fields';
import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { evidenceDisplay } from '@/features/files/evidence';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminApproveBankAccount,
  adminDownloadBankAccountEvidence,
  adminListBankAccounts,
  adminRejectBankAccount,
  adminRevokeBankAccount,
  adminVerifyBankAccount,
} from '@/lib/api/generated/endpoints/parties/parties';
import type { AdminListBankAccountsParams, BankAccountAdminDTO } from '@/lib/api/generated/model';
import {
  AdminApproveBankAccountBody,
  AdminRejectBankAccountBody,
  AdminRevokeBankAccountBody,
  AdminVerifyBankAccountBody,
} from '@/lib/api/generated/zod/parties/parties.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { blankAsUndefined } from '@/lib/forms/schema';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../../list';
import { canHint } from '../../../roles';
import { Eye, Field, WaitingNote } from '../../components/eyes';
import { IbanReveal } from '../../components/iban-reveal';
import { StepAction } from '../../components/step-action';
import { type BankAccountStep, bankAccountSteps } from '../../four-eyes';
import { type BankAccountAdminRow, mappedPage, toBankAccountAdminRow } from '../../view';

/**
 * Alacaklı banka hesapları dört göz kuyruğu (`adminListBankAccounts`; 03 §5.13 `parties.bank_account.*`, §6.1; BE-037;
 * WEB-017). Go yalnız maskeli IBAN döndürür (`iban_masked`, BE-129); satır sunucuda ve sonraki sayfalarda istemcide
 * izin listeli görünüm modeline çevrilir. Numarayı kanıtla karşılaştıracak göz tam IBAN'ı gerekçeyle görür
 * (`IbanReveal`, Q-27; her gösterme denetimde). Kontrol için kanıt belgesi (hesap özeti ya
 * da banka yazısı) yalnız tıklanınca ≤ 5 dk imzalı adresle, önbelleksiz açılır; hesap sahibi ile hukuki tarafın
 * unvanının Go'daki karşılaştırması yalnız ipucudur (`holder_matches_title`), kararı 1. göz verir.
 *
 * Adımlar: 1. göz (başvuran değil) belge + unvan kontrol listesi → 2. göz (ne başvuran ne 1. göz) yeniden doğrulamayla
 * onay (eski onaylı hesabın yerine geçer; geri alınamaz). Bekleyen hesabı herhangi biri reddeder; onaylı hesap
 * gerekçe + yeniden doğrulamayla iptal edilir (iptal edilen hesaba hakediş onaylanamaz).
 *
 * Kanıt reddedilmişse (BE-154b) rozet; indirme, doğrulama ve onay düğmesi yok (ret kalır). Yenileme alacaklı sayfasında
 * (`BankAccountList` + `ReplaceBankAccountEvidence`); kanıtı yükleyen kişi o hesabı doğrulayamaz/onaylayamaz (Go 403):
 * `evidence_uploaded_by` (BE-159) bana eşitse doğrula/onayla düğmesi yerine bekleme notu (`bankAccountSteps`).
 * Alacaklının tarafı olan kuruluşun üyesine kanıt düğmesi yerine taraf notu (`evidencePartyOnly`, BE-258).
 */
const F = ADMIN_PATHS.finance;
const VERIFY = AdminVerifyBankAccountBody.shape;
const APPROVE = AdminApproveBankAccountBody.shape;
const REJECT = AdminRejectBankAccountBody.shape;
const REVOKE = AdminRevokeBankAccountBody.shape;

export function BankAccountQueue({
  params,
  first,
  me,
  roles,
  reauth,
}: {
  params: AdminListBankAccountsParams;
  first: CursorPage<BankAccountAdminRow>;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.finance.bankAccounts');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<BankAccountAdminRow>(first, (cursor) =>
    mappedPage<BankAccountAdminDTO, BankAccountAdminRow>(
      adminListBankAccounts({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
      toBankAccountAdminRow,
    ),
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((a) => (
          <CardListItem key={a.bank_account_id}>
            <BankAccountCard
              account={a}
              me={me}
              roles={roles}
              canReview={canHint(roles, 'bankAccountReview')}
              reauth={reauth}
              onDone={(step) => {
                setNotice(t(`results.${step}`));
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function BankAccountCard({
  account: a,
  me,
  roles,
  canReview,
  reauth,
  onDone,
}: {
  account: BankAccountAdminRow;
  me: string;
  roles: readonly string[];
  canReview: boolean;
  reauth: ReauthKind;
  onDone: (step: BankAccountStep) => void;
}) {
  const t = useTranslations('admin.finance.bankAccounts');
  const tStatus = useTranslations('payees.accounts.statuses');
  const tParty = useTranslations('partyErrors');
  const hint = bankAccountSteps(a, me);
  const steps =
    a.evidence_file_state === 'rejected'
      ? hint.steps.filter((step) => step !== 'verify' && step !== 'approve')
      : hint.steps;
  const titleId = `bank-account-${a.bank_account_id}`;
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>
        {a.party_title} · {a.iban_masked}
      </h2>
      <DescriptionList>
        <dt>{t('fields.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(a.status)}>{tStatus(a.status)}</Badge>
        </dd>
        <dt>{t('fields.holder')}</dt>
        <dd>
          {a.holder_name} ·{' '}
          {a.holder_matches_title ? t('fields.holderMatches') : t('fields.holderDiffers')}
        </dd>
        <Field
          label={t('fields.bank')}
          value={[a.bank_name, a.bank_code].filter(Boolean).join(' · ')}
        />
        <dt>{t('fields.payee')}</dt>
        <dd>
          <Link href={F.payee(a.org_id, a.payee_id)}>{t('fields.payeeLink')}</Link>
        </dd>
        <Eye
          label={a.submitted_by_admin ? t('fields.submittedByAdmin') : t('fields.submitted')}
          by={a.submitted_by}
          at={a.submitted_at}
          me={me}
        />
        <Eye label={t('fields.verified')} by={a.verified_by} at={a.verified_at} me={me} />
        <Eye label={t('fields.approved')} by={a.approved_by} at={a.approved_at} me={me} />
        <Eye label={t('fields.rejected')} by={a.rejected_by} at={a.rejected_at} me={me} />
        <Field label={t('fields.rejectionReason')} value={a.rejection_reason} />
        <Eye label={t('fields.revoked')} by={a.revoked_by} at={a.revoked_at} me={me} />
        <Field label={t('fields.revokeReason')} value={a.revoke_reason} />
      </DescriptionList>
      <EvidenceFile purpose="bank_account_evidence" state={a.evidence_file_state} download={null} />
      <IbanReveal target={{ kind: 'bankAccount', id: a.bank_account_id }} roles={roles} />
      {canReview ? (
        <>
          {a.evidencePartyOnly ? (
            <Notice role="note">{tParty('forbidden')}</Notice>
          ) : evidenceDisplay(a.evidence_file_state) === 'download' ? (
            <EvidenceDownload bankAccountId={a.bank_account_id} />
          ) : null}
          <WaitingNote waiting={hint.waiting} />
          {steps.map((step) => (
            <BankAccountStepAction
              key={step}
              step={step}
              account={a}
              reauth={reauth}
              onDone={() => onDone(step)}
            />
          ))}
        </>
      ) : null}
    </article>
  );
}

/** Kanıt belgesi: ≤ 5 dk imzalı adres yalnız tıklanınca, önbelleksiz (her indirme Go'da denetlenir). */
function EvidenceDownload({ bankAccountId }: { bankAccountId: string }) {
  const t = useTranslations('admin.finance.bankAccounts');
  return (
    <ActionButton
      run={() =>
        openSignedDownload(() => adminDownloadBankAccountEvidence(bankAccountId, NO_STORE))
      }
    >
      {t('evidence')}
    </ActionButton>
  );
}

function BankAccountStepAction({
  step,
  account: a,
  reauth,
  onDone,
}: {
  step: BankAccountStep;
  account: BankAccountAdminRow;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.finance.bankAccounts.steps');
  const tc = useTranslations('admin.finance.common');
  const reauthLabels = useReauthLabels(reauth);
  const id = `bank-account-${a.bank_account_id}-${step}`;
  const target = { holder: a.holder_name, iban: a.iban_masked, title: a.party_title };
  switch (step) {
    case 'verify':
      return (
        <StepAction
          id={id}
          label={t('verify')}
          intro={t('verifyIntro', target)}
          schema={z.object({
            checklist: VERIFY.checklist,
            note: blankAsUndefined(VERIFY.note),
          })}
          defaults={{
            checklist: { evidence_ok: false, holder_matches_party: a.holder_matches_title },
            note: '',
          }}
          labels={{
            'checklist.evidence_ok': t('evidenceOk'),
            'checklist.holder_matches_party': t('holderMatchesParty'),
            note: t('note'),
          }}
          run={async (values, keyFor) => {
            const body = {
              checklist: values.checklist,
              ...(values.note ? { note: values.note } : {}),
            };
            return okData(
              await adminVerifyBankAccount(a.bank_account_id, body, { headers: keyFor(body) }),
            );
          }}
          onDone={onDone}
        >
          <CheckboxField name="checklist.evidence_ok" hint={t('evidenceOkHint')} />
          <CheckboxField name="checklist.holder_matches_party" hint={t('holderMatchesPartyHint')} />
          <TextAreaField name="note" hint={t('noteHint')} rows={2} />
        </StepAction>
      );
    case 'approve':
      return (
        <StepAction
          id={id}
          label={t('approve')}
          intro={t('approveIntro', target)}
          warning={{ text: t('approveWarning'), ack: tc('ack') }}
          schema={z.object({ reauth: reauthSchema(APPROVE.reauth, reauth) })}
          defaults={{ reauth: EMPTY_REAUTH }}
          labels={reauthLabels}
          run={async (body, keyFor) =>
            okData(
              await adminApproveBankAccount(a.bank_account_id, body, { headers: keyFor(body) }),
            )
          }
          onDone={onDone}
        >
          <ReauthField kind={reauth} />
        </StepAction>
      );
    case 'reject':
      return (
        <StepAction
          id={id}
          label={t('reject')}
          schema={z.object({ rejection_reason: REJECT.rejection_reason })}
          defaults={{ rejection_reason: '' }}
          labels={{ rejection_reason: t('reason') }}
          run={async (body, keyFor) =>
            okData(await adminRejectBankAccount(a.bank_account_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <TextAreaField name="rejection_reason" hint={t('reasonHint')} rows={3} required />
        </StepAction>
      );
    case 'revoke':
      return (
        <StepAction
          id={id}
          label={t('revoke')}
          warning={{ text: t('revokeWarning'), ack: tc('ack') }}
          schema={z.object({
            revoke_reason: REVOKE.revoke_reason,
            reauth: reauthSchema(REVOKE.reauth, reauth),
          })}
          defaults={{ revoke_reason: '', reauth: EMPTY_REAUTH }}
          labels={{ revoke_reason: t('reason'), ...reauthLabels }}
          run={async (body, keyFor) =>
            okData(await adminRevokeBankAccount(a.bank_account_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <TextAreaField name="revoke_reason" hint={t('reasonHint')} rows={3} required />
          <ReauthField kind={reauth} />
        </StepAction>
      );
  }
}
