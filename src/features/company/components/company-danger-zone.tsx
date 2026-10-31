import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import {
  CloseOrgForm,
  OwnershipTransferForm,
  type TransferCandidate,
} from '@/features/org/components/org-danger-forms';
import { dangerActions } from '@/features/org/roles';
import type { OrgContext } from '@/features/org/server/context';
import { reauthKind } from '@/features/security/reauth-kind';

import { AcknowledgeGate } from './acknowledge-gate';

/**
 * Şirketin tehlikeli bölgesi (WEB-013; 03 §5.2 `orgs.ownership.transfer`, `orgs.org.close`: şirket sahibi ve platform
 * yöneticisi, aynı istekte yeniden doğrulama kanıtı). WEB-010'un genel formları (`OwnershipTransferForm`,
 * `CloseOrgForm`) kullanılır; her biri **açık onay** kapısının arkasındadır (`AcknowledgeGate`: geri alınamaz uyarısı +
 * "anladım" kutusu). Hangisinin gösterileceği rol ipucudur (`dangerActions`), karar Go'nun.
 */
export async function CompanyDangerZone({
  ctx,
  candidates,
}: {
  ctx: OrgContext;
  candidates: readonly TransferCandidate[];
}) {
  const [t, tCompany] = await Promise.all([
    getTranslations('org.danger'),
    getTranslations('company.danger'),
  ]);
  const reauth = reauthKind(ctx.mfaEnabled);
  const show = dangerActions('company', ctx.role, ctx.platformAdmin);
  return (
    <SectionCard aria-labelledby="company-danger-title">
      <h2 id="company-danger-title">{t('title')}</h2>
      {!show.transfer && !show.close ? <p>{tCompany('ownerOnly')}</p> : null}
      {show.transfer ? (
        <AcknowledgeGate warning={tCompany('transferWarning')} label={tCompany('transferAck')}>
          <OwnershipTransferForm orgId={ctx.orgId} reauth={reauth} candidates={candidates} />
        </AcknowledgeGate>
      ) : null}
      {show.close ? (
        <AcknowledgeGate warning={tCompany('closeWarning')} label={tCompany('closeAck')}>
          <CloseOrgForm orgId={ctx.orgId} reauth={reauth} />
        </AcknowledgeGate>
      ) : null}
    </SectionCard>
  );
}
