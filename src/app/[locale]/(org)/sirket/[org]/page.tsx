import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { bolumHatasiMi, istekKimligi } from '@/components/koro/panel/hata';
import { PanelHata } from '@/components/koro/panel/panel-hata';
import {
  KartAkisi,
  KartIskeletleri,
  PanelBaslik,
  PanelSayfa,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { companyAdminHint } from '@/features/company/roles';
import { DonemCipiMetni } from '@/features/company/insights/period';
import {
  DuyuruKarti,
  GonderimKarti,
  IcgoruBos,
  KitleKarti,
  OlcumKarti,
  PaketKarti,
  TalepKarti,
  TeslimKarti,
  YapilacaklarKarti,
} from '@/features/company/insights/cards';
import { hasNoInsights, visibleMetrics, visibleTodos } from '@/features/company/insights/model';
import { fetchMine } from '@/features/me/server/fetch';
import { STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { type OrgContext, openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { deliveryHref } from '@/features/purchases/delivery';
import { readStats } from '@/features/stats/server/read';
import {
  getGetCompanyStatsUrl,
  getGetOrgHomeSummaryUrl,
  type getCompanyStatsResponse,
  type getOrgHomeSummaryResponse,
} from '@/lib/api/generated/endpoints/stats/stats';
import type { GetCompanyStatsParams } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('overview');

/**
 * Şirket paneli Ana sayfa (WEB-113; prototip P2 `genel-bakis.html`, rota `/sirket/[org]`, ekranda ve menüde "Ana
 * sayfa"). Üstte yapılacaklar (`getOrgHomeSummary.todos`: sayısı 0 olan satır gizli, `more` → "+"; satın alma işi
 * olduğu için yalnız yönetici ipucunda), altında "Son 30 günde" ölçüleri (`getOrgHomeSummary.metrics`; gelmezse kart
 * yok, koro-design#3 A18) ve son 30 günün içgörü kartları (`getCompanyStats`, Go varsayılanı; dönem ve demografik filtre
 * Sonuçlar sayfasında). İncelemedeki şirkette (`pending_review`) ölçü kartı yok, kapalı "Duyuru yaz"; inceleme bandı
 * yalnız kabukta (A22).
 * Yükleniyor: kart iskeletleri (`Suspense`); bölüm hatası (Go 5xx/ağ) yerinde "Yüklenemedi." + Tekrar dene.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  const [t, tNav] = await Promise.all([
    getTranslations('company.insights'),
    getTranslations('org.nav.items'),
  ]);
  return (
    <Suspense
      fallback={
        <main id="main">
          <PanelSayfa>
            <PanelBaslik>{tNav('home')}</PanelBaslik>
            <KartIskeletleri adet={4} label={t('yukleniyor')} />
          </PanelSayfa>
        </main>
      }
    >
      <AnaSayfa ctx={ctx} />
    </Suspense>
  );
}

async function AnaSayfa({ ctx }: { ctx: OrgContext }) {
  return guardOrgPage(async () => {
    const tNav = await getTranslations('org.nav.items');
    const baslik = (sag?: ReactNode) => <PanelBaslik sag={sag}>{tNav('home')}</PanelBaslik>;
    const p = ctx.paths;
    const admin = companyAdminHint(ctx.role);
    let summary, stats;
    try {
      [summary, stats] = await Promise.all([
        // Yapılacaklar ve dönem: her panel rolü okur; yetkisi olmayan öğe yanıtta yok (403 → bölüm yok).
        fetchMine<getOrgHomeSummaryResponse>(getGetOrgHomeSummaryUrl(ctx.orgId), {
          missing: [403],
        }),
        ctx.management
          ? readStats<getCompanyStatsResponse>(
              (query) => getGetCompanyStatsUrl(ctx.orgId, query as GetCompanyStatsParams),
              {
                query: {},
                invalid: false,
              },
            )
          : null,
      ]);
    } catch (error) {
      if (!bolumHatasiMi(error)) throw error;
      return (
        <main id="main">
          <PanelSayfa>
            {baslik()}
            <YalinKart>
              <PanelHata istekKimligi={istekKimligi(error)} />
            </YalinKart>
          </PanelSayfa>
        </main>
      );
    }
    const range = summary?.range ?? stats?.data.range;
    const cip = range ? <DonemCipiMetni period="30" range={range} /> : undefined;
    const todos = admin ? (summary?.todos ?? []) : [];
    // Eski sunucuda açık teslim sayısı ve kalem listesi birlikte eksiktir.
    const deliveryOrders =
      admin && stats?.data.sponsorship.awaiting_delivery !== undefined
        ? p.company.orders
        : undefined;
    const todoHrefs = {
      orders_awaiting_payment: `${p.company.orders}?${STATUS_PARAM}=awaiting_payment`,
      deliveries_to_confirm: deliveryOrders ? deliveryHref(deliveryOrders, 'marked') : undefined,
    };
    if (ctx.org.status === 'pending_review') {
      return (
        <main id="main">
          <PanelSayfa>
            {baslik(cip)}
            <KartAkisi>
              <YapilacaklarKarti on="ana" todos={todos} hrefs={todoHrefs} />
              <IcgoruBos on="ana-onay" yazHref={p.newPost} incelemede />
            </KartAkisi>
          </PanelSayfa>
        </main>
      );
    }
    const data = stats?.data;
    const askida = ctx.org.status === 'suspended';
    return (
      <main id="main">
        <PanelSayfa>
          {baslik(cip)}
          <KartAkisi>
            <YapilacaklarKarti on="ana" todos={todos} hrefs={todoHrefs} askida={askida} />
            <OlcumKarti
              on="ana"
              metrics={visibleMetrics(summary?.metrics)}
              hrefs={{
                sonuclar: p.company.results,
                duyurular: p.posts,
                duyuruYaz: p.newPost,
                talepler: p.company.contactRequests,
                siparisler: admin ? p.company.orders : undefined,
              }}
            />
            {!data || (hasNoInsights(data) && visibleTodos(todos).length === 0) ? (
              data ? (
                <IcgoruBos on="ana-bos" yazHref={p.newPost} />
              ) : null
            ) : (
              <>
                <TeslimKarti on="ana" stats={data} askida={askida} href={deliveryOrders} />
                <GonderimKarti on="ana" stats={data} href={p.dispatches} />
                <DuyuruKarti on="ana" stats={data} href={p.posts} />
                <TalepKarti on="ana" stats={data} href={p.company.contactRequests} />
                <KitleKarti on="ana" stats={data} href={p.segments} />
                <PaketKarti on="ana" stats={data} href={admin ? p.offerings : undefined} />
              </>
            )}
          </KartAkisi>
        </PanelSayfa>
      </main>
    );
  });
}
