import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { bolumHatasiMi, istekKimligi } from '@/components/koro/panel/hata';
import { PanelHata } from '@/components/koro/panel/panel-hata';
import {
  Ikincil,
  KartIskeletleri,
  PanelBaslik,
  PanelSayfa,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import {
  AnaSayfaBos,
  GirisGrafigi,
  SonOtuzGun,
  TalepGrafigi,
} from '@/features/company/home/home-sections';
import { loadCompanyHomeStats, loadCompanyHomeSummary } from '@/features/company/home/summary';
import { DonemCipiMetni } from '@/features/company/insights/period';
import { hasNoInsights, visibleMetrics } from '@/features/company/insights/model';
import { orgTitle } from '@/features/org/metadata';
import { type OrgContext, openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('overview');

/**
 * Şirket paneli Ana sayfa (WEB-168; koro-design v1.2 `prototipler/panel/genel-bakis.html`, rota `/sirket/[org]`).
 * (a) "Son 30 gün": `getOrgHomeSummary.metrics`'in dört sayısı, her birinin altında `getCompanyStats`'tan bağlam
 * cümlesi; (b) iki grafik: Etkinliklere giriş, İletişim talepleri. İstatistik özetin dönemiyle (`HomeSummary.range`)
 * okunur: iki kaynak aynı günleri sayar. Bekleyenler üst çubukta (WEB-167); teslim, gönderim, duyuru, kitle ve paket
 * kartları kalktı (ayrıntı Sonuçlar'da). İncelemedeki şirkette sayı yok, kapalı "Duyuru yaz" (A22; bant kabukta).
 * Yükleniyor: iskelet (`Suspense`); özet okunamazsa sayfa yerinde "Yüklenemedi."; yalnız istatistik okunamazsa
 * sayılar bağlamsız kalır, grafiklerin yerinde "Yüklenemedi.".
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
        <main id="main" aria-busy="true">
          <PanelSayfa>
            <PanelBaslik>{tNav('home')}</PanelBaslik>
            <KartIskeletleri adet={3} label={t('yukleniyor')} />
          </PanelSayfa>
        </main>
      }
    >
      <AnaSayfa ctx={ctx} />
    </Suspense>
  );
}

function hataKarti(error: unknown) {
  return (
    <YalinKart>
      <PanelHata istekKimligi={istekKimligi(error)} />
    </YalinKart>
  );
}

async function AnaSayfa({ ctx }: { ctx: OrgContext }) {
  return guardOrgPage(async () => {
    const [tNav, tHome] = await Promise.all([
      getTranslations('org.nav.items'),
      getTranslations('company.home'),
    ]);
    const p = ctx.paths;
    const sayfa = (cip: ReactNode, govde: ReactNode) => (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik sag={cip}>{tNav('home')}</PanelBaslik>
          <div className="flex flex-col gap-8">{govde}</div>
        </PanelSayfa>
      </main>
    );
    let summary;
    try {
      // Kabuktaki bekleyenlerle aynı okuma (`cache`). 403 → `null`: sayı yok.
      summary = await loadCompanyHomeSummary(ctx.orgId);
    } catch (error) {
      if (!bolumHatasiMi(error)) throw error;
      return sayfa(null, hataKarti(error));
    }
    const range = summary?.range;
    const cip = range ? <DonemCipiMetni period="30" range={range} /> : null;
    if (ctx.org.status === 'pending_review') {
      return sayfa(cip, <AnaSayfaBos on="ana-onay" yazHref={p.newPost} incelemede />);
    }
    let stats = null;
    let statsError: unknown;
    if (ctx.management && range) {
      try {
        stats = await loadCompanyHomeStats(ctx.orgId, range.from, range.to);
      } catch (error) {
        if (!bolumHatasiMi(error)) throw error;
        statsError = error;
      }
    }
    const metrics = visibleMetrics(summary?.metrics);
    if (stats && hasNoInsights(stats)) {
      return sayfa(
        cip,
        <>
          <SonOtuzGun
            on="ana-bos"
            metrics={metrics}
            stats={stats}
            sonuclarHref={p.company.results}
            baglamli={false}
          />
          <AnaSayfaBos on="ana-bos" yazHref={p.newPost} />
        </>,
      );
    }
    return sayfa(
      cip,
      <>
        <SonOtuzGun on="ana" metrics={metrics} stats={stats} sonuclarHref={p.company.results} />
        {statsError ? hataKarti(statsError) : null}
        {stats ? (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
              <GirisGrafigi on="ana" events={stats.sponsorship.events} href={p.company.results} />
              <TalepGrafigi on="ana" stats={stats} href={p.company.contactRequests} />
            </div>
            <Ikincil>{tHome('gizlilik')}</Ikincil>
          </>
        ) : null}
      </>,
    );
  });
}
