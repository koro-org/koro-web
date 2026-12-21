import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { CurrentInViewList } from './current-in-view';
import {
  sectionTabListClassName,
  sectionTabTriggerClassName,
  siteTabListClassName,
  siteTabTriggerClassName,
  tabListClassName,
  tabTriggerClassName,
} from './tab-styles';

/**
 * Bağlantı sekmeleri (07 §5.1 `LinkTabs` / `StatusTabs`; WEB-093): her sekme bir adres. İki kullanım:
 * - **Durum sekmeleri** (panel listesi, 07 §4.3): `Tümü 38 · Hata 3 · Duraklatıldı 2`, adres `?durum=hata`. Yalnız
 *   enum/durum adrese yazılır; kişisel arama metni ve imleç yazılmaz.
 * - **Rota sekmeleri**: kayıt ayrıntısının alt sayfaları (`/kulup/[org]/etkinlikler/[e]/katilimcilar`).
 *
 * Sunucu bileşenidir (JS'siz de çalışır; kayan şeritte seçili sekmeyi `CurrentInViewList` görünür alana getirir);
 * seçili sekmeyi çağıran bilir (`value`, adresten). Seçili bağlantı
 * `aria-current="page"`, görünüm `Tabs` ile aynı (limon nokta). Sayaç adın yanında, eş genişlikli rakam.
 */
export type LinkTabItem = {
  value: string;
  href: string;
  label: string;
  /** Sayaç (kuyruk, durum); 0 da gösterilir, `undefined` gösterilmez. */
  count?: number;
};

export function LinkTabs({
  items,
  value,
  label,
  className,
  site = false,
  section = false,
  current = 'page',
}: {
  items: readonly LinkTabItem[];
  /** Seçili sekmenin değeri. */
  value: string;
  /** Gezinmenin adı (`aria-label`): "Durum", "Kayıt bölümleri". */
  label: string;
  className?: string;
  /** Site sayfası şeridi (`koro-sekmeler--panel`: 16 px, dolgusuz, üstte çizgi, 32 px aralık); varsayılan panel. */
  site?: boolean;
  /** Panel bölüm şeridi (`p2-ust-sekmeler`: alt çizgili, noktasız; WEB-166). */
  section?: boolean;
  /** Seçili sekmenin `aria-current`'ı: sekmenin altındaki ayrıntı sayfasında `true` (sayfanın kendisi değil). */
  current?: 'page' | 'true';
}) {
  return (
    <nav aria-label={label} data-slot="link-tabs" className={cn('mb-4', className)}>
      <CurrentInViewList
        current={value}
        className={cn(
          tabListClassName,
          site && [siteTabListClassName, 'gap-8'],
          section && sectionTabListClassName,
          'm-0 list-none p-0',
        )}
      >
        {items.map((item) => (
          <li key={item.value} className="shrink-0">
            <Link
              href={item.href}
              aria-current={item.value === value ? current : undefined}
              className={cn(
                tabTriggerClassName,
                site && siteTabTriggerClassName,
                section && sectionTabTriggerClassName,
                'no-underline',
              )}
            >
              {item.label}
              {item.count !== undefined ? (
                <span className="font-medium tabular-nums">{item.count}</span>
              ) : null}
            </Link>
          </li>
        ))}
      </CurrentInViewList>
    </nav>
  );
}
