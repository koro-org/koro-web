import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { reauthKind } from '@/features/security/reauth-kind';
import { Link } from '@/i18n/navigation';

import { dangerActions } from '../roles';
import type { OrgContext } from '../server/context';
import { CloseOrgForm, OwnershipTransferForm, type TransferCandidate } from './org-danger-forms';

/**
 * Org'un "tehlikeli bölge"si, org türüne ve rol ipucuna göre (03 §5.2; karar yine Go'da). Go matrisinde kapatma ve
 * sahiplik devri yalnız **şirket sahibinin** (`k-own`) ve platform yöneticisinindir:
 *
 * - şirket: sahiplik devri + kapatma (rol ipucu `company_owner` ya da platform yöneticisi);
 * - kulüp/üniversite: devir yoktur (kulüpte "yönetimi devretmek" = bir üyeyi `club_admin` yapmak, üyeler sayfası);
 *   kapatma yalnız platform yöneticisinde (`getMe.platform_roles` ipucu); kulüp yöneticisine nereden isteneceği
 *   anlatılır.
 */
export async function OrgDangerZone({
  ctx,
  candidates = [],
}: {
  ctx: OrgContext;
  candidates?: readonly TransferCandidate[];
}) {
  const t = await getTranslations('org.danger');
  const reauth = reauthKind(ctx.mfaEnabled);
  const { transfer: showTransfer, close: showClose } = dangerActions(
    ctx.kind,
    ctx.role,
    ctx.platformAdmin,
  );
  return (
    <SectionCard aria-labelledby="org-danger-title">
      <h2 id="org-danger-title">{t('title')}</h2>
      {ctx.kind === 'club' ? (
        <p>
          {t('clubHandover')} <Link href={ctx.paths.members}>{t('clubHandoverLink')}</Link>
        </p>
      ) : null}
      {!showClose ? <p>{t('closeByPlatform')}</p> : null}
      {showTransfer ? (
        <OwnershipTransferForm orgId={ctx.orgId} reauth={reauth} candidates={candidates} />
      ) : null}
      {showClose ? <CloseOrgForm orgId={ctx.orgId} reauth={reauth} /> : null}
    </SectionCard>
  );
}
