import { getLocale, getTranslations } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';

import { Ikincil, PanelBaslik, PanelSayfa, YalinKart } from '@/components/koro/panel/panel-p2';
import { BolumBasligi, HataKutusu, TanimListesi } from '@/components/koro/panel/sayfa';
import { loadCompanySectors } from '@/features/companies/data';
import { sectorName } from '@/features/companies/sectors';
import { CompanyDangerZone } from '@/features/company/components/company-danger-zone';
import { CompanySettingsForm } from '@/features/company/components/company-settings-form';
import { companyAdminHint } from '@/features/company/roles';
import { companyTaxIdState } from '@/features/company/tax-id-status';
import { fetchMine } from '@/features/me/server/fetch';
import { dangerActions } from '@/features/org/roles';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgMembersUrl,
  type listOrgMembersResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { listOrgMembersQueryLimitMax } from '@/lib/api/generated/zod/orgs/orgs.zod';

export const generateMetadata = orgTitle('profile');

/**
 * Ayarlar → Şirket profili (WEB-013 → WEB-114 koro-design `ayarlar.html` `adim=profil`): başlık "Ayarlar", sekmeler
 * kabukta (Şirket profili · Ekip · Davetler · Denetim kaydı), yöneticiye iki kartlı tek form (`CompanySettingsForm`),
 * sahibe tehlikeli bölge; vergi kimliği reddinde (askı + Go'nun gerekçesi) formun üstünde hata kutusu. Recruiter'a salt
 * okunur "Şirket bilgileri" (yetki Go'da; `updateOrg` zaten reddeder). Devir adayları org'un etkin `company_admin`'leri
 * (`listOrgMembers`; yalnız devir gösterilecekse okunur).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const admin = companyAdminHint(ctx.role);
    const showTransfer = admin && dangerActions('company', ctx.role, ctx.platformAdmin).transfer;
    const [t, tSize, sectors, admins] = await Promise.all([
      getTranslations('company.settings'),
      getTranslations('companies.sizeBands'),
      loadCompanySectors(await getLocale()).catch((err: unknown) => {
        unstable_rethrow(err);
        // Düzenleme formu katalogsuz açılmaz (seçili sektör kaybolurdu); salt okunur görünüm kodu yazar.
        if (admin) throw err;
        return [];
      }),
      showTransfer
        ? fetchMine<listOrgMembersResponse>(
            getListOrgMembersUrl(ctx.orgId, {
              role: 'company_admin',
              status: 'active',
              limit: listOrgMembersQueryLimitMax,
            }),
            { missing: [403] },
          )
        : null,
    ]);
    const c = ctx.org.company;
    if (!admin) {
      const rows = [
        { key: 'name', label: t('profile.name'), value: ctx.org.name },
        {
          key: 'sector',
          label: t('profile.sector'),
          // Katalogdan önceki serbest kod olduğu gibi yazılır.
          value: sectorName(sectors, c?.sector_code) ?? c?.sector_code,
        },
        {
          key: 'size',
          label: t('profile.size'),
          value:
            c?.size_band && tSize.has(c.size_band as never)
              ? tSize(c.size_band as never)
              : c?.size_band,
        },
        { key: 'city', label: t('profile.hqCity'), value: c?.hq_city },
        { key: 'web', label: t('profile.website'), value: ctx.org.website_url },
      ];
      return (
        <main id="main">
          <PanelSayfa genis>
            <PanelBaslik>{t('title')}</PanelBaslik>
            <YalinKart aria-labelledby="ayar-salt-okunur" className="max-w-180 gap-4">
              <BolumBasligi id="ayar-salt-okunur">{t('profile.infoTitle')}</BolumBasligi>
              <TanimListesi>
                {rows.map((r) => (
                  <div key={r.key}>
                    <dt>{r.label}</dt>
                    <dd>{r.value || '—'}</dd>
                  </div>
                ))}
              </TanimListesi>
              <Ikincil>{t('profile.readOnly')}</Ikincil>
            </YalinKart>
          </PanelSayfa>
        </main>
      );
    }
    const taxId = companyTaxIdState(ctx.org.status, c);
    const candidates = (admins?.items ?? []).map((m) => ({
      userId: m.user.user_id,
      name: `${m.user.first_name} ${m.user.last_name}`,
    }));
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('title')}</PanelBaslik>
          {taxId?.kind === 'rejected' ? (
            <HataKutusu
              title={t('profile.taxRejectedTitle')}
              body={
                taxId.reason
                  ? t('profile.taxRejectedReason', { reason: taxId.reason })
                  : t('profile.taxRejectedBody')
              }
            />
          ) : null}
          <CompanySettingsForm
            orgId={ctx.orgId}
            etag={ctx.etag}
            sectors={sectors}
            mfaEnabled={ctx.mfaEnabled}
            platformAdmin={ctx.platformAdmin}
            company={{
              name: ctx.org.name,
              website_url: ctx.org.website_url,
              description: ctx.org.description,
              sector_code: c?.sector_code,
              size_band: c?.size_band,
              hq_city: c?.hq_city,
              email_domain: c?.email_domain,
              domain_verified: c?.domain_verified,
              tax_id_kind: c?.tax_id_kind,
              tax_no: c?.tax_no,
              tax_office: c?.tax_office,
              tax_id_valid: c?.tax_id_valid,
              tax_id_rejected: taxId?.kind === 'rejected',
            }}
          />
          <CompanyDangerZone ctx={ctx} candidates={candidates} />
        </PanelSayfa>
      </main>
    );
  });
}
