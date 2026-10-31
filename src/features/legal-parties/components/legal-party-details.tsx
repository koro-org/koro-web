import { useFormatter, useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { Link } from '@/i18n/navigation';
import type { LegalPartyDTO } from '@/lib/api/generated/model';

import { DocumentDownload, ReplaceDocumentFile } from './documents';

/**
 * Hukuki taraf (WEB-012; 03 §5.13 `parties.legal_party.read` S·k21): satıcı org'un alacaklısının arkasındaki tüzel kişi
 * (ör. üniversite vakfı). TCKN hiçbir yanıtta yok; VKN ve MERSİS org rollerine Go'da son 4 hane dışında maskelenir
 * (`tax_ids_masked`). Satıcı tarafı güncelleyemez (yalnız finans/platform); belge ekleyip indirebilir. Reddedilmiş belge
 * dosyası rozetle (indirme yok); `canUpload` (belge ekleyebilen panel) yeniden yükleme eylemini de açar (BE-154b).
 */
export function LegalPartyList({
  parties,
  href,
}: {
  parties: readonly LegalPartyDTO[];
  href: (partyId: string) => string;
}) {
  const t = useTranslations('legalParties');
  if (parties.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <CardList>
      {parties.map((p) => (
        <CardListItem key={p.party_id}>
          <article aria-labelledby={`party-${p.party_id}`}>
            <h2 id={`party-${p.party_id}`}>
              <Link href={href(p.party_id)}>{p.title}</Link>
            </h2>
            <DescriptionList>
              <dt>{t('fields.kind')}</dt>
              <dd>{t(`kinds.${p.kind}`)}</dd>
              <dt>{t('fields.legalType')}</dt>
              <dd>{t(`legalTypes.${p.legal_type}`)}</dd>
              <dt>{t('fields.status')}</dt>
              <dd>
                <Badge variant={statusBadgeVariant(p.status)}>{t(`statuses.${p.status}`)}</Badge>
              </dd>
            </DescriptionList>
          </article>
        </CardListItem>
      ))}
    </CardList>
  );
}

export function LegalPartyDetails({
  orgId,
  party,
  canUpload,
}: {
  orgId: string;
  party: LegalPartyDTO;
  canUpload: boolean;
}) {
  const t = useTranslations('legalParties');
  const format = useFormatter();
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });
  const a = party.address;
  const address = a
    ? [a.line1, a.district, a.city, a.postal_code, a.country].filter(Boolean).join(', ')
    : '';
  const optional = [
    ['taxOffice', party.tax_office],
    ['taxNo', party.tax_no],
    ['mersisNo', party.mersis_no],
    ['address', address],
    ['email', party.email],
    ['phone', party.phone],
    ['eInvoiceAlias', party.e_invoice_alias],
  ] as const;
  return (
    <>
      <p>{t(`explain.${party.status}`)}</p>
      <DescriptionList>
        <dt>{t('fields.kind')}</dt>
        <dd>{t(`kinds.${party.kind}`)}</dd>
        <dt>{t('fields.legalType')}</dt>
        <dd>{t(`legalTypes.${party.legal_type}`)}</dd>
        <dt>{t('fields.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(party.status)}>{t(`statuses.${party.status}`)}</Badge>
        </dd>
        <dt>{t('fields.vatStatus')}</dt>
        <dd>{t(`vatStatuses.${party.vat_status}`)}</dd>
        {optional.map(([key, value]) =>
          value ? (
            <div key={key}>
              <dt>{t(`fields.${key}`)}</dt>
              <dd>{value}</dd>
            </div>
          ) : null,
        )}
        {party.verified_at ? (
          <>
            <dt>{t('fields.verifiedAt')}</dt>
            <dd>
              <time dateTime={party.verified_at}>{when(party.verified_at)}</time>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {party.tax_ids_masked ? <p>{t('maskedNote')}</p> : null}
      <section aria-labelledby="party-documents-title">
        <h2 id="party-documents-title">{t('documents.title')}</h2>
        {party.documents.length === 0 ? <EmptyState title={t('documents.empty')} /> : null}
        <CardList>
          {party.documents.map((d) => (
            <CardListItem key={d.document_id}>
              <DescriptionList>
                <dt>{t('documents.kind')}</dt>
                <dd>{t(`documents.kinds.${d.kind}`)}</dd>
                <dt>{t('documents.uploadedAt')}</dt>
                <dd>
                  <time dateTime={d.uploaded_at}>{when(d.uploaded_at)}</time>
                </dd>
                <dt>{t('documents.verification')}</dt>
                <dd>
                  {d.verified_at ? (
                    <time dateTime={d.verified_at}>
                      {t('documents.verifiedOn', { date: when(d.verified_at) })}
                    </time>
                  ) : (
                    t('documents.notVerified')
                  )}
                </dd>
              </DescriptionList>
              <EvidenceFile
                purpose="party_document"
                state={d.file_state}
                download={
                  <DocumentDownload
                    orgId={orgId}
                    partyId={party.party_id}
                    documentId={d.document_id}
                  />
                }
                replace={
                  canUpload ? (
                    <ReplaceDocumentFile
                      orgId={orgId}
                      partyId={party.party_id}
                      documentId={d.document_id}
                    />
                  ) : undefined
                }
              />
            </CardListItem>
          ))}
        </CardList>
      </section>
    </>
  );
}
