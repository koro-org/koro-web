import { getTranslations } from 'next-intl/server';

import { OlcerListesi } from '@/components/koro/grafik/olcer';
import { PanelBaslik, YalinKart } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/link-tabs';
import { fetchMine } from '@/features/me/server/fetch';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import {
  getGetCompanyStatsUrl,
  type getCompanyStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';

/**
 * Haklar sayfalarının ortak üstü (koro-design `haklar.html`; WEB-114): "Haklar" + "Hak satın al", "Kalan haklar"
 * ölçerleri (Go'nun `getCompanyStats.package`'ı: kullanılan / toplam / kalan, süreli hakta bitiş; kalan istemcide
 * hesaplanmaz; okunamazsa ya da boşsa kart yok) ve "Haklar | Kullanım" sekmeleri (iki rota: liste ve kullanım kaydı).
 * Okuma `guardOrgPage` içindedir (çağıran bekler).
 */
export async function loadEntitlementsHeader(ctx: OrgContext, current: 'list' | 'usage') {
  const [t, stats] = await Promise.all([
    getTranslations('entitlements'),
    fetchMine<getCompanyStatsResponse>(getGetCompanyStatsUrl(ctx.orgId), {
      missing: [403, 404, 422],
    }),
  ]);
  const meters = (stats?.package ?? []).map((p) => ({
    anahtar: p.feature,
    ad: t.has(`features.${p.feature}` as never) ? t(`features.${p.feature}` as never) : p.feature,
    kullanilan: p.used,
    toplam: p.total,
    kalan: p.remaining,
    ...(p.access_until ? { bitis: p.access_until } : {}),
  }));
  const paths = ctx.paths.company;
  return (
    <>
      <PanelBaslik
        sag={
          <>
            <Link href={ctx.paths.offerings} className={buttonVariants({ size: 'sm' })}>
              {t('buyLink')}
            </Link>
          </>
        }
      >
        {t('title')}
      </PanelBaslik>
      {meters.length > 0 ? (
        <YalinKart aria-labelledby="hak-olcer" className="flex flex-col gap-3">
          <p id="hak-olcer" className="m-0 panel-govde-kucuk font-semibold text-muted-foreground">
            {t('metersTitle')}
          </p>
          <OlcerListesi
            baslik={t('metersTitle')}
            baslikGizli
            olcerler={meters}
            tablo={{ ad: t('feature') }}
          />
        </YalinKart>
      ) : null}
      <LinkTabs
        label={t('viewLabel')}
        value={current}
        className="mb-0"
        items={[
          { value: 'list', href: paths.entitlements, label: t('tabs.list') },
          { value: 'usage', href: paths.usages, label: t('tabs.usage') },
        ]}
      />
    </>
  );
}
