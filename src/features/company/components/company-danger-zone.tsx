import { getTranslations } from 'next-intl/server';

import { Ikincil } from '@/components/koro/panel/panel-p2';
import { BolumBasligi } from '@/components/koro/panel/sayfa';
import type { TransferCandidate } from '@/features/org/components/org-danger-forms';
import { dangerActions } from '@/features/org/roles';
import type { OrgContext } from '@/features/org/server/context';
import { reauthKind } from '@/features/security/reauth-kind';

import { CloseCompanyDialog, TransferOwnershipDialog } from './company-danger-dialogs';

/**
 * Şirketin tehlikeli bölgesi (koro-design `ayarlar.html` `p5-tehlike`; WEB-013 → WEB-114; 03 §5.2
 * `orgs.ownership.transfer`, `orgs.org.close`): yalnız şirket sahibine (ve platform yöneticisine) çizilir
 * (`dangerActions` ipucu; karar Go'nun). İki eylem de onay penceresinde: açık onay kutusu + aynı istekte yeniden
 * doğrulama kanıtı (parola/TOTP). Sahip değilse bölüm hiç yok.
 */
export async function CompanyDangerZone({
  ctx,
  candidates,
}: {
  ctx: OrgContext;
  candidates: readonly TransferCandidate[];
}) {
  const show = dangerActions('company', ctx.role, ctx.platformAdmin);
  if (!show.transfer && !show.close) return null;
  const t = await getTranslations('company.settings.danger');
  const reauth = reauthKind(ctx.mfaEnabled);
  return (
    <section aria-labelledby="tehlikeli-bolge" className="flex flex-col gap-3 border-t pt-6">
      <BolumBasligi id="tehlikeli-bolge">{t('title')}</BolumBasligi>
      <Ikincil>{t('body')}</Ikincil>
      <div className="flex flex-wrap gap-3">
        {show.transfer ? (
          <TransferOwnershipDialog orgId={ctx.orgId} reauth={reauth} candidates={candidates} />
        ) : null}
        {show.close ? <CloseCompanyDialog orgId={ctx.orgId} reauth={reauth} /> : null}
      </div>
    </section>
  );
}
