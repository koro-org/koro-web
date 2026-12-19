import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import {
  Ikincil,
  PanelBant,
  PanelBaslik,
  PanelSayfa,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { sellerManagerHint } from '@/features/org/roles';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import {
  getGetOfferingUrl,
  getListOrgOfferingsUrl,
  type getOfferingResponse,
  type listOrgOfferingsResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import { isUuid } from '@/lib/ids';

import { OfferingActions } from '../components/offering-actions';
import { OfferingDetails } from '../components/offering-details';
import { CreateOfferingForm, EditOfferingForm } from '../components/offering-form';
import { OfferingListView } from '../components/offering-list';
import { OFFERING_STATUSES } from '../model';
import { loadOfferingChoices } from './choices';

/**
 * Satıcı org'un teklif sayfaları (WEB-012; kulüp ve üniversite panelleri ortak, WEB-031). Bileşen değil işlevdir:
 * okumalar sayfanın `guardOrgPage`'i içinde beklenir (403 → `OrgForbidden`). Teklif yazma, onaya gönderme ve iptal
 * yalnız `sellerManagerHint`'te (kariyer merkezi yalnız okur; 03 §5.14 k-cs); karar her uçta Go'nun.
 */

/** Org'un teklifleri (`listOrgOfferings`, taslaklar dahil). Süzgeç Go'nun durum değerleri. */
export async function renderSellerOfferings(
  ctx: OrgContext,
  search: SearchParams,
): Promise<ReactNode> {
  const status = enumParam(search, STATUS_PARAM, OFFERING_STATUSES);
  const [t, first] = await Promise.all([
    getTranslations('offerings'),
    fetchMine<listOrgOfferingsResponse>(
      getListOrgOfferingsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE, ...(status ? { status } : {}) }),
    ),
  ]);
  return (
    <KurumListeSayfasi>
      <PanelBaslik
        sag={
          sellerManagerHint(ctx.role) ? (
            <Link className={buttonVariants()} href={ctx.paths.newOffering}>
              {t('list.new')}
            </Link>
          ) : null
        }
      >
        {t('list.title')}
      </PanelBaslik>
      <Ikincil>{t('list.intro')}</Ikincil>
      <FilterNav
        label={t('list.statusFilter')}
        path={ctx.paths.offerings}
        name={STATUS_PARAM}
        current={status}
        options={[
          { label: t('list.allStatuses') },
          ...OFFERING_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
        ]}
      />
      <OfferingListView orgId={ctx.orgId} kind={ctx.kind} status={status} first={first} />
    </KurumListeSayfasi>
  );
}

/** Yeni teklif (taslak; `createOffering`). Hizmet, alacaklı ve etkinlik seçenekleri Go'dan. */
export async function renderSellerNewOffering(ctx: OrgContext): Promise<ReactNode> {
  const [t, choices] = await Promise.all([getTranslations('offerings'), loadOfferingChoices(ctx)]);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t('form.newTitle')}</PanelBaslik>
        <YalinKart className="gap-4 [&>form]:mb-0">
          <Ikincil>{t('form.intro')}</Ikincil>
          {choices.services.length === 0 ? <PanelBant>{t('form.noServices')}</PanelBant> : null}
          <CreateOfferingForm orgId={ctx.orgId} kind={ctx.kind} choices={choices} />
        </YalinKart>
      </PanelSayfa>
    </main>
  );
}

/**
 * Teklif ayrıntısı (`getOffering` + ETag): onay durumu, eylemler (onaya gönder, iptal) ve taslaksa düzenleme
 * (`updateOffering`, `If-Match`). Başka org'un teklifi bu panelde 404 (adres tutarlılığı; yetki Go'da). Salt okurda
 * eylem ve form yok; seçenekler de okunmaz (alacaklı listesi ona kapalı).
 */
export async function renderSellerOffering(
  ctx: OrgContext,
  offeringId: string,
): Promise<ReactNode> {
  if (!isUuid(offeringId)) notFound();
  const [t, found] = await Promise.all([
    getTranslations('offerings'),
    fetchMineVersioned<getOfferingResponse>(getGetOfferingUrl(offeringId), { missing: [404] }),
  ]);
  if (!found || found.data.seller.org_id !== ctx.orgId) notFound();
  const offering = found.data;
  const manager = sellerManagerHint(ctx.role);
  const choices = manager && offering.status === 'draft' ? await loadOfferingChoices(ctx) : null;
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{offering.title}</PanelBaslik>
        <OfferingDetails offering={offering} />
        {manager ? (
          <OfferingActions
            offeringId={offering.offering_id}
            title={offering.title}
            status={offering.status}
          />
        ) : null}
        {choices ? (
          <SectionCard aria-labelledby="offering-edit-title">
            <h2 id="offering-edit-title">{t('form.editTitle')}</h2>
            <EditOfferingForm offering={offering} etag={found.etag} choices={choices} />
          </SectionCard>
        ) : manager ? (
          <Ikincil>{t('form.readOnly')}</Ikincil>
        ) : null}
      </PanelSayfa>
    </main>
  );
}
