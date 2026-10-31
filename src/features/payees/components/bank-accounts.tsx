import { useFormatter, useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import type { ReauthKind } from '@/features/security/reauth';

import { type BankAccountRow, hasPendingAccount } from '../view';
import { ReplaceBankAccountEvidence } from './replace-account-evidence';

/**
 * Alacaklının banka hesapları (`listPayeeBankAccounts`, en yeni önce; WEB-012). IBAN yalnız Go'nun maskeli değeriyle
 * (`iban_masked`). Durum dört göz akışını anlatır (03 §6.1): başvuru → finans ekibinden bir kişi belge ve hesap
 * sahibini kontrol eder → **farklı** bir kişi onaylar; onaydan önce hesaba para gönderilmez. Karar ve denetim Go'da.
 * Kanıt bu listede indirilmez; reddedilmiş ya da taranmamışsa durumu görünür (BE-154b), `replace` verilirse (başvuru
 * yapabilen panel) göz bekleyen hesapta yeniden yükleme açılır.
 */
export function BankAccountList({
  accounts,
  replace,
}: {
  accounts: readonly BankAccountRow[];
  replace?: { orgId: string; payeeId: string; reauth: ReauthKind };
}) {
  const t = useTranslations('payees.accounts');
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  if (accounts.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <CardList>
      {accounts.map((a) => {
        const dates = [
          ['submittedAt', a.submitted_at],
          ['verifiedAt', a.verified_at],
          ['approvedAt', a.approved_at],
          ['rejectedAt', a.rejected_at],
          ['revokedAt', a.revoked_at],
          ['supersededAt', a.superseded_at],
        ] as const;
        return (
          <CardListItem key={a.bank_account_id}>
            <article aria-labelledby={`account-${a.bank_account_id}`}>
              <h3 id={`account-${a.bank_account_id}`}>{a.iban_masked}</h3>
              <p>{t(`explain.${a.status}`)}</p>
              <DescriptionList>
                <dt>{t('status')}</dt>
                <dd>
                  <Badge variant={statusBadgeVariant(a.status)}>{t(`statuses.${a.status}`)}</Badge>
                </dd>
                <dt>{t('holder')}</dt>
                <dd>{a.holder_name}</dd>
                {a.bank_name ? (
                  <>
                    <dt>{t('bank')}</dt>
                    <dd>{a.bank_name}</dd>
                  </>
                ) : null}
                {dates.map(([key, iso]) =>
                  iso ? (
                    <div key={key}>
                      <dt>{t(key)}</dt>
                      <dd>
                        <time dateTime={iso}>{when(iso)}</time>
                      </dd>
                    </div>
                  ) : null,
                )}
                {a.rejection_reason ? (
                  <>
                    <dt>{t('rejectionReason')}</dt>
                    <dd>{a.rejection_reason}</dd>
                  </>
                ) : null}
                {a.revoke_reason ? (
                  <>
                    <dt>{t('revokeReason')}</dt>
                    <dd>{a.revoke_reason}</dd>
                  </>
                ) : null}
              </DescriptionList>
              <EvidenceFile
                purpose="bank_account_evidence"
                state={a.evidence_file_state}
                download={null}
                replace={
                  replace && hasPendingAccount([a]) ? (
                    <ReplaceBankAccountEvidence
                      orgId={replace.orgId}
                      payeeId={replace.payeeId}
                      bankAccountId={a.bank_account_id}
                      reauth={replace.reauth}
                    />
                  ) : undefined
                }
              />
            </article>
          </CardListItem>
        );
      })}
    </CardList>
  );
}
