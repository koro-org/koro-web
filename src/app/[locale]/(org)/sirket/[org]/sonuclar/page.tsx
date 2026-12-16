import { getLocale, getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { bolumHatasiMi, istekKimligi } from '@/components/koro/panel/hata';
import { PanelHata } from '@/components/koro/panel/panel-hata';
import {
  KartAkisi,
  KartIskeletleri,
  PanelBant,
  PanelBaslik,
  PanelSayfa,
  TabloIskeleti,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { todayIn } from '@/features/audit/filters';
import {
  DuyuruKarti,
  FiltreBosKarti,
  GonderimKarti,
  KitleKarti,
  PaketKarti,
  TalepKarti,
} from '@/features/company/insights/cards';
import { hasNoInsights } from '@/features/company/insights/model';
import { SonucFiltreleri } from '@/features/company/insights/results-filters';
import { SponsorlukSonuclari } from '@/features/company/insights/sponsorship';
import { companyAdminHint } from '@/features/company/roles';
import { OrgForbidden } from '@/features/org/components/org-forbidden';
import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { type OrgContext, openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { isFiltered, statsFilters } from '@/features/stats/filters';
import { DEFAULT_PERIOD, PERIOD_PARAM, statsPeriod } from '@/features/stats/range';
import { companyFilterOptions, companyFilterSet } from '@/features/stats/server/panel-filters';
import { readStats } from '@/features/stats/server/read';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import {
  getGetCompanyStatsUrl,
  type getCompanyStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';
import type { GetCompanyStatsParams } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('results');

/**
 * Şirket paneli Sonuçlar (WEB-113, Q-99: ayrı sayfa; prototip P2 `sonuclar.html`, brief 04 §4.20–4.21). `getCompanyStats`
 * (WEB-049/085, BE-163/189/190): dönem (Son 7/30/90 gün, `donem`) bütün kartlara, demografik filtre (üniversite,
 * bölüm, sınıf, kulüp kategorisi) yalnız Kitleler ve Bildirim gönderimleri kartlarına uygulanır (kartta kapsam
 * rozeti). Filtrelenmiş kart boşsa "Bu filtreyle kayıt yok." + Filtreleri temizle. Sponsorluk sonuçları kart ya da
 * tablo görünümünde. Sayılar Go'nun; eşik ve yuvarlama sunucudan.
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
        <main id="main">
          <PanelSayfa>
            <PanelBaslik>{t('sonuclar.baslik')}</PanelBaslik>
            <KartIskeletleri adet={2} label={t('yukleniyor')} />
            <TabloIskeleti satir={4} label={t('yukleniyor')} />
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
    const today = todayIn(new Date());
    const range = statsPeriod(search, today);
    const path = ctx.paths.company.results;
    const p = ctx.paths;
    const baslik = <PanelBaslik>{t('sonuclar.baslik')}</PanelBaslik>;
    let options, stats;
    try {
      // Filtre seçenekleri önce (önbellekli public dizin): listede olmayan değer Go'ya gitmez.
      options = await companyFilterOptions(
        statsFilters(search, 'company'),
        (await getLocale()) as Locale,
      );
      stats = await readStats<getCompanyStatsResponse>(
        // Filtre değerleri `statsFilters`'ta sözleşmenin listesiyle denetlendi.
        (query) => getGetCompanyStatsUrl(ctx.orgId, query as GetCompanyStatsParams),
        range,
        options.filters,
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
    const filterSet = await companyFilterSet(options, stats, range);
    const filtered = isFiltered(stats.applied);
    const keepPeriod = range.period !== 'ozel' && range.period !== DEFAULT_PERIOD;
    const temizle = keepPeriod ? `${path}?${PERIOD_PARAM}=${range.period}` : path;
    const admin = companyAdminHint(ctx.role);
    const sp = data.sponsorship;
    const bos = hasNoInsights(data) && !filtered;
    return (
      <main id="main">
        <PanelSayfa>
          {baslik}
          <SonucFiltreleri temizle={temizle} period={range.period} filters={filterSet} />
          {stats.invalid ? <PanelBant ton="uyari">{t('sonuclar.gecersizDonem')}</PanelBant> : null}
          {bos ? (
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
            <>
              {sp.orders > 0 || sp.events.length > 0 ? (
                <SponsorlukSonuclari sponsorship={sp} orders={p.company.orders} admin={admin} />
              ) : null}
              <KartAkisi>
                <DuyuruKarti on="sonuc" kapsam={false} stats={data} href={p.posts} />
                {filtered && data.dispatches.count === 0 ? (
                  <FiltreBosKarti
                    on="sonuc"
                    ad="gonderim"
                    etiket={t('gonderim.etiket')}
                    temizle={temizle}
                  />
                ) : (
                  <GonderimKarti on="sonuc" kapsam stats={data} href={p.dispatches} durumlar />
                )}
                <TalepKarti
                  on="sonuc"
                  kapsam={false}
                  stats={data}
                  href={p.company.contactRequests}
                />
                {filtered && data.audience.segments.length === 0 ? (
                  <FiltreBosKarti
                    on="sonuc"
                    ad="kitle"
                    etiket={t('kitle.etiket')}
                    temizle={temizle}
                  />
                ) : (
                  <KitleKarti on="sonuc" kapsam stats={data} href={p.segments} />
                )}
                <PaketKarti
                  on="sonuc"
                  kapsam={false}
                  stats={data}
                  href={admin ? p.offerings : undefined}
                />
              </KartAkisi>
            </>
          )}
        </PanelSayfa>
      </main>
    );
  });
}
