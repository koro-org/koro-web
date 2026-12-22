import { getLocale, getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { bolumHatasiMi } from '@/components/koro/panel/hata';
import { BolumHatasi } from '@/components/koro/panel/bolum-hatasi';
import { KartIskeletleri, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { FROM_PARAM, TO_PARAM, todayIn } from '@/features/audit/filters';
import { KulupOzeti } from '@/features/club/home/facts';
import { nothingYet, registrationChart } from '@/features/club/home/model';
import {
  HassasKategoriNotu,
  KatilimGrafigi,
  KayitGrafigi,
  KulupBos,
  KulupSayilari,
  SiradakiEtkinlik,
  UyelikGrafigi,
} from '@/features/club/home/sections';
import {
  loadClubHomeSummary,
  loadClubStats,
  loadRegistrationTrend,
} from '@/features/club/server/home';
import { loadNextEvent } from '@/features/club/server/overview';
import { DonemCipiMetni } from '@/features/company/insights/period';
import { EVENT_PARAM, type SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { type OrgContext, openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { loadCommerceOpen } from '@/features/org/server/shell';
import { Link, permanentRedirect } from '@/i18n/navigation';

export const generateMetadata = orgTitle('overview');

/** Dönem ve etkinlik seçimi WEB-197'ye kadar bu sayfadaydı; o adresler Sonuçlar'a gider. */
const MOVED_PARAMS = [FROM_PARAM, TO_PARAM, EVENT_PARAM];

/**
 * Kulüp paneli Ana sayfa (WEB-197; tasarım `kulup-yonetim-icgoruleri-2026-12-21` §2, §5.1): sıradaki etkinlik, son 30
 * günün sayıları, iki grafik. Birinci grafik sıradaki etkinliğin kayıtlarıdır (WEB-202); öyle etkinlik yoksa ikinci
 * grafik Üyelik olur. Sayılar özetin dönemiyle (`HomeSummary.range`), grafikler Go'nun varsayılan dönemiyle
 * (son 12 takvim ayı) okunur. Ayrıntılı istatistik Sonuçlar'da, kulüp bilgileri Ayarlar'da, bekleyen işler üst
 * çubukta. Yönetici olmayan üye ve Go'nun içgörü vermediği okur kısa kulüp özetini görür.
 * Okunamayan bölüm yerinde "Yüklenemedi." der; ötekiler görünür.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  if (ctx.management) {
    const search = await searchParams;
    const query = Object.fromEntries(
      MOVED_PARAMS.flatMap((name) => {
        const value = [search[name]].flat()[0];
        return value ? [[name, value]] : [];
      }),
    );
    if (Object.keys(query).length > 0) {
      permanentRedirect({
        href: { pathname: ctx.paths.results, query },
        locale: await getLocale(),
      });
    }
  }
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

/** Okuma ya sonuç ya da Go 5xx/ağ hatası; öteki hatalar (oturum, Next sinyalleri) fırlar. */
type Okuma<T> = { veri: T } | { hata: unknown };

async function oku<T>(read: Promise<T>): Promise<Okuma<T>> {
  try {
    return { veri: await read };
  } catch (hata) {
    if (!bolumHatasiMi(hata)) throw hata;
    return { hata };
  }
}

async function AnaSayfa({ ctx }: { ctx: OrgContext }) {
  return guardOrgPage(async () => {
    const [tNav, tHome] = await Promise.all([
      getTranslations('org.nav.items'),
      getTranslations('club.home'),
    ]);
    const { orgId, paths } = ctx;
    const sayfa = (govde: ReactNode, sag?: ReactNode) => (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik sag={sag}>{tNav('home')}</PanelBaslik>
          <div className="flex flex-col gap-8">{govde}</div>
        </PanelSayfa>
      </main>
    );
    if (!ctx.management) return sayfa(<KulupOzeti ctx={ctx} />);

    const now = new Date();
    const [ozet, yil, gidis, commerce] = await Promise.all([
      // Kabuktaki bekleyenlerle aynı okuma (`cache`).
      oku(loadClubHomeSummary(orgId)),
      oku(loadClubStats(orgId)),
      oku(loadRegistrationTrend(orgId)),
      loadCommerceOpen(ctx),
    ]);
    const summary = 'veri' in ozet ? ozet.veri : null;
    const stats = 'veri' in yil ? yil.veri : null;
    const { metrics, range } = summary ?? {};
    const [next, ay] = await Promise.all([
      // Özet okunamadıysa sıradaki etkinlik "yok" diye yazılmaz, satır çizilmez.
      summary ? loadNextEvent(summary, now) : null,
      // İstatistik okunamazsa sayılar cümlesiz kalır; grafiğin kendi okuması ayrıdır.
      metrics && range ? oku(loadClubStats(orgId, range)) : null,
    ]);
    const yeni = stats !== null && nothingYet(stats);
    const kayitlar = 'veri' in gidis && gidis.veri ? registrationChart(gidis.veri) : null;
    const kayitHatasi = 'hata' in gidis ? <BolumHatasi error={gidis.hata} /> : null;
    const icgoru = Boolean(
      metrics || stats || kayitlar || kayitHatasi || 'hata' in ozet || 'hata' in yil,
    );
    return sayfa(
      <>
        {next ? <SiradakiEtkinlik next={next} paths={paths} now={now} /> : null}
        {icgoru ? null : <KulupOzeti ctx={ctx} />}
        {'hata' in ozet ? <BolumHatasi error={ozet.hata} /> : null}
        {metrics ? (
          <div className="flex flex-col gap-3">
            <KulupSayilari
              metrics={metrics}
              stats={ay && 'veri' in ay ? ay.veri : null}
              commerce={commerce}
              paths={paths}
              baglamli={!yeni}
            />
            <HassasKategoriNotu ctx={ctx} />
          </div>
        ) : null}
        {'hata' in yil ? <BolumHatasi error={yil.hata} /> : null}
        {yeni && !kayitlar ? (
          <>
            {kayitHatasi}
            <KulupBos newEventHref={paths.newEvent} />
          </>
        ) : stats || kayitlar || kayitHatasi ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
            {kayitlar ? <KayitGrafigi chart={kayitlar} paths={paths} /> : kayitHatasi}
            {stats ? <KatilimGrafigi stats={stats} paths={paths} now={now} /> : null}
            {stats && !kayitlar && !kayitHatasi ? (
              <UyelikGrafigi stats={stats} paths={paths} thisMonth={todayIn(now).slice(0, 7)} />
            ) : null}
          </div>
        ) : null}
      </>,
      <>
        {metrics && range ? (
          <span className="max-sm:hidden">
            <DonemCipiMetni period="30" range={range} />
          </span>
        ) : null}
        <Link href={paths.newEvent} className={buttonVariants()}>
          {tHome('etkinlikOlustur')}
        </Link>
      </>,
    );
  });
}
