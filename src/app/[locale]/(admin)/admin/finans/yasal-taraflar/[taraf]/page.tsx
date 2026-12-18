import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkRow } from '@/components/ui/link-row';
import { DateTime } from '@/features/admin/components/date-time';
import { Field } from '@/features/admin/finance/components/eyes';
import { PartyEditor } from '@/features/admin/finance/legal-parties/components/party-editor';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMineVersioned } from '@/features/me/server/fetch';
import { Link } from '@/i18n/navigation';
import {
  type adminGetLegalPartyResponse,
  getAdminGetLegalPartyUrl,
} from '@/lib/api/generated/endpoints/parties/parties';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('legalParty');

/**
 * Hukuki taraf (WEB-017; `adminGetLegalParty` + ETag): finans/platform yöneticisi vergi numarasını maskesiz görür;
 * TCKN hiçbir yanıtta yok (yalnız kayıtlı olduğu bayrağı). Belgeler ve doğrulama/güncelleme adımları `PartyEditor`'da.
 */
export default async function Page({ params }: AdminRouteParams<{ taraf: string }>) {
  const ctx = await openAdminPage(params);
  const { taraf } = await params;
  if (!isUuid(taraf)) notFound();
  return guardAdminPage(async () => {
    const [t, tl, tKind, tType, tStatus, tVat, party] = await Promise.all([
      getTranslations('admin.finance.legalParties'),
      getTranslations('legalParties'),
      getTranslations('legalParties.kinds'),
      getTranslations('legalParties.legalTypes'),
      getTranslations('legalParties.statuses'),
      getTranslations('legalParties.vatStatuses'),
      fetchMineVersioned<adminGetLegalPartyResponse>(getAdminGetLegalPartyUrl(taraf)),
    ]);
    const p = party.data;
    const a = p.address;
    const address = a
      ? [a.line1, a.district, a.city, a.postal_code, a.country].filter(Boolean).join(', ')
      : undefined;
    return (
      <main id="main">
        <LinkRow>
          <Link href={ADMIN_PATHS.finance.legalParties}>{t('back')}</Link>
        </LinkRow>
        <h1>{p.title}</h1>
        <p>{tl(`explain.${p.status}`)}</p>
        <DescriptionList>
          <dt>{tl('fields.kind')}</dt>
          <dd>{tKind(p.kind)}</dd>
          <dt>{tl('fields.legalType')}</dt>
          <dd>{tType(p.legal_type)}</dd>
          <dt>{tl('fields.status')}</dt>
          <dd>
            <Badge variant={statusBadgeVariant(p.status)}>{tStatus(p.status)}</Badge>
          </dd>
          <dt>{tl('fields.vatStatus')}</dt>
          <dd>{tVat(p.vat_status)}</dd>
          <Field label={tl('fields.taxNo')} value={p.tax_no} />
          <Field label={tl('fields.taxOffice')} value={p.tax_office} />
          <Field label={tl('fields.mersisNo')} value={p.mersis_no} />
          <Field label={tl('fields.address')} value={address} />
          <Field label={tl('fields.email')} value={p.email} />
          <Field label={tl('fields.phone')} value={p.phone} />
          <Field label={tl('fields.eInvoiceAlias')} value={p.e_invoice_alias} />
          <Field label={t('tcknOnFile')} value={p.tckn_on_file ? t('yes') : undefined} />
          <Field
            label={tl('fields.verifiedAt')}
            value={p.verified_at ? <DateTime iso={p.verified_at} /> : undefined}
          />
        </DescriptionList>
        <PartyEditor party={p} etag={party.etag} me={ctx.userId} roles={ctx.roles} />
      </main>
    );
  });
}
