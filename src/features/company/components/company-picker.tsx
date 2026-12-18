import { getLocale, getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { DurumCipi, PanelBant } from '@/components/koro/panel/panel-p2';
import { HataKutusu, ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import { RoleName } from '@/features/org/components/role-name';
import { soleOrg } from '@/features/org/roles';
import { Link, redirect } from '@/i18n/navigation';
import { COMPANY_CREATE_PATH, MEMBERSHIPS_PATH, orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import type { CompanyTaxIdState } from '../tax-id-status';

/** Seçicideki şirket: üyelikten ad + rol, `getOrg`'dan durum (okunamazsa yok) ve vergi kimliği hâli. */
export type PickerCompany = {
  orgId: string;
  name: string;
  role: string;
  status?: string;
  taxId?: CompanyTaxIdState;
};

/**
 * Şirket seçici `/sirket` (koro-design `basvuru.html` `durum=onay-bekliyor|vergi-red|bos`; WEB-013/096 → WEB-114):
 * "Şirketlerin", kurum kartları (amblem, ad, rol, durum çipi: "Onay bekliyor" / "Vergi kimliği reddedildi", "Paneli
 * aç"), incelemede şirket varsa bant, vergi reddinde hata kutusu + "Vergi kimliğini düzelt" (gerekçe Go'nun; WEB-091
 * `CompanyTaxIdNotice` panelde aynen), "Yeni şirket ekle". Tek şirketli kullanıcı doğrudan paneline gider (`soleOrg`).
 * Durum yalnız ipucu: erişim kararı Go'nun.
 */
export async function CompanyPicker({
  items,
  more,
}: {
  items: readonly PickerCompany[];
  more: boolean;
}) {
  const sole = soleOrg(items, more);
  if (sole)
    redirect({ href: orgPanelPaths('company', sole.orgId).home, locale: await getLocale() });
  const [t, tInsights] = await Promise.all([
    getTranslations('company.picker'),
    getTranslations('company.insights'),
  ]);
  const pending = items.some((i) => i.status === 'pending_review');
  const rejected = items.find((i) => i.taxId?.kind === 'rejected');
  const rejectedReason = rejected?.taxId?.kind === 'rejected' ? rejected.taxId.reason : undefined;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 panel-baslik-1">{t('title')}</h1>
      {items.length === 0 ? (
        <BosDurum
          kind="start"
          title={t('empty')}
          description={t('emptyBody')}
          action={
            <Link href={COMPANY_CREATE_PATH} className={buttonVariants({ size: 'sm' })}>
              {t('create')}
            </Link>
          }
        />
      ) : (
        <>
          {pending ? <PanelBant ton="uyari">{tInsights('onay.bant')}</PanelBant> : null}
          {rejected ? (
            <HataKutusu
              title={t('taxRejectedTitle')}
              body={
                rejectedReason
                  ? t('taxRejectedReason', { reason: rejectedReason })
                  : t('taxRejectedBody')
              }
              action={
                <Link
                  href={orgPanelPaths('company', rejected.orgId).profile}
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  {t('fixTaxId')}
                </Link>
              }
            />
          ) : null}
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {items.map((item) => (
              <li
                key={item.orgId}
                className="flex flex-wrap items-center gap-4 rounded-2xl bg-card px-5 py-4 ring-1 ring-border ring-inset"
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-koro-derin-mavi font-bold text-koro-derin-mavi-ustu"
                >
                  {item.name.trim().charAt(0).toLocaleUpperCase('tr')}
                </span>
                <div className="flex min-w-0 flex-[1_1_12rem] flex-col gap-0.5">
                  <h2 className="m-0 panel-baslik-3">{item.name}</h2>
                  <p className={ikincilClassName}>
                    <RoleName role={item.role} />
                  </p>
                </div>
                {item.taxId?.kind === 'rejected' ? (
                  <DurumCipi ton="hata" simge="hata">
                    {t('taxRejectedChip')}
                  </DurumCipi>
                ) : item.status === 'pending_review' ? (
                  <DurumCipi ton="uyari" simge="saat">
                    {t('pendingChip')}
                  </DurumCipi>
                ) : null}
                <Link
                  href={orgPanelPaths('company', item.orgId).home}
                  className={cn(buttonVariants({ size: 'sm' }))}
                >
                  {t('open')}
                  <span className="sr-only">: {item.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          {more ? (
            <LinkRow className="m-0">
              <Link href={MEMBERSHIPS_PATH}>{t('more')}</Link>
            </LinkRow>
          ) : null}
          <p className="m-0">
            <Link href={COMPANY_CREATE_PATH} className="font-semibold">
              {t('add')}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
