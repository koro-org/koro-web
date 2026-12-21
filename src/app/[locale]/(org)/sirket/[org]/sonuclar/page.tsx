import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { bolumHatasiMi, istekKimligi } from '@/components/koro/panel/hata';
import { PanelHata } from '@/components/koro/panel/panel-hata';
import {
  Ikincil,
  KartIskeletleri,
  PanelBant,
  PanelBaslik,
  PanelSayfa,
  TabloIskeleti,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { todayIn } from '@/features/audit/filters';
import { hasNoInsights } from '@/features/company/insights/model';
import { DuyuruEtkisi, KalanHaklar } from '@/features/company/insights/results';
import { SonucDonemi } from '@/features/company/insights/results-period';
import { SponsorlukTablosu } from '@/features/company/insights/sponsorship';
import { companyAdminHint } from '@/features/company/roles';
import { OrgForbidden } from '@/features/org/components/org-forbidden';
import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { type OrgContext, openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { statsPeriod } from '@/features/stats/range';
import { readStats } from '@/features/stats/server/read';
import { Link } from '@/i18n/navigation';
import {
  getGetCompanyStatsUrl,
  type getCompanyStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';

export const generateMetadata = orgTitle('results');

/**
 * Şirket paneli Sonuçlar (WEB-169, koro-design v1.2 `sonuclar.mjs` S1 sade düzen; Q-99: ayrı sayfa). Yalnız dönem
 * seçici (Son 7/30/90 gün, `donem`) ve üç blok: Sponsorluk tablosu, Duyuru etkisi (beğeni, kaydetme, bildirimin
 * ulaştığı), Kalan haklar. Ana sayfadaki dört sayı burada tekrar etmez. Demografik filtre ve Kartlar/Tablo anahtarı
 * v1.2'de arayüzden kalktı (Go'nun `getCompanyStats` süzgeçleri yerinde; eski `?sinif=` gibi adresler yok sayılır).
 * Sayılar Go'nun; eşik ve yuvarlama sunucudan.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  const t = await getTranslations('company.insights');
  return (
    <Suspense
      fallback={
        <main id="main" aria-busy="true">
          <PanelSayfa>
            <PanelBaslik>{t('sonuclar.baslik')}</PanelBaslik>
            <TabloIskeleti satir={3} label={t('yukleniyor')} />
            <KartIskeletleri adet={1} label={t('yukleniyor')} />
          </PanelSayfa>
        </main>
      }
    >
      <Sonuclar ctx={ctx} search={searchParams} />
    </Suspense>
  );
}

async function Sonuclar({
  ctx,
  search: searchP,
}: {
  ctx: OrgContext;
  search: Promise<SearchParams>;
}) {
  return guardOrgPage(async () => {
    const t = await getTranslations('company.insights');
    const search = await searchP;
    const range = statsPeriod(search, todayIn(new Date()));
    const p = ctx.paths;
    const baslik = (
      <PanelBaslik sag={<SonucDonemi period={range.period} />}>{t('sonuclar.baslik')}</PanelBaslik>
    );
    let stats;
    try {
      stats = await readStats<getCompanyStatsResponse>(
        (query) => getGetCompanyStatsUrl(ctx.orgId, query),
        range,
      );
    } catch (error) {
      if (!bolumHatasiMi(error)) throw error;
      return (
        <main id="main">
          <PanelSayfa>
            {baslik}
            <YalinKart>
              <PanelHata istekKimligi={istekKimligi(error)} />
            </YalinKart>
          </PanelSayfa>
        </main>
      );
    }
    // Go 403/404 (rol yok, MFA gerekli): sayfanın kendisi bu okumadır.
    if (!stats) return <OrgForbidden />;
    const data = stats.data;
    const admin = companyAdminHint(ctx.role);
    return (
      <main id="main">
        <PanelSayfa>
          {baslik}
          {stats.invalid ? <PanelBant ton="uyari">{t('sonuclar.gecersizDonem')}</PanelBant> : null}
          {hasNoInsights(data) ? (
            <YalinKart>
              <BosDurum
                kind="start"
                title={t('sonuclar.bos')}
                description={t('sonuclar.bosMetin')}
                action={
                  <Link href={p.newPost} className={buttonVariants()}>
                    {t('sonuclar.bosEylem')}
                  </Link>
                }
              />
            </YalinKart>
          ) : (
            <div className="flex flex-col gap-8">
              {data.sponsorship.events.length > 0 ? (
                <SponsorlukTablosu
                  sponsorship={data.sponsorship}
                  orders={p.company.orders}
                  admin={admin}
                />
              ) : null}
              <DuyuruEtkisi stats={data} />
              <KalanHaklar stats={data} haklar={admin ? p.company.entitlements : undefined} />
              <Ikincil className="pt-1">{t('sonuclar.gizlilik')}</Ikincil>
            </div>
          )}
        </PanelSayfa>
      </main>
    );
  });
}
