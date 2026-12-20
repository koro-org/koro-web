import { getTranslations } from 'next-intl/server';

import { FilterNav } from '@/features/org/components/filter-nav';
import { STATUS_PARAM } from '@/features/org/list';
import type {
  ListEventRegistrationsStatusItem,
  RegistrationStatusCountsDTO,
} from '@/lib/api/generated/model';

import { isKeyRegistrationStatus, KEY_REGISTRATION_STATUSES } from '../registrations';

/**
 * Kayıt listesinin durum süzgeci (WEB-177, `kulup-katilim`): "Tümü", "Onay bekliyor", "Bekleme listesi" sayılarıyla
 * sekmede; kalan durumlar "Diğer durumlar" açılırında (yerel `<details>`: klavyeyle açılır; seçili durum oradaysa açık
 * gelir ve özet seçimi söyler). Sayılar listenin kendi yanıtından (`status_counts`, BE-284 → WEB-190): etkinliğin
 * bütün kayıtları, süzgeçten ve sayfadan bağımsız; ek okuma yok.
 */
export async function RegistrationFilters({
  path,
  current,
  statuses,
  counts,
}: {
  path: string;
  current?: ListEventRegistrationsStatusItem;
  statuses: readonly ListEventRegistrationsStatusItem[];
  counts: RegistrationStatusCountsDTO;
}) {
  const [t, tStatus] = await Promise.all([
    getTranslations('eventsManage.registrations'),
    getTranslations('myEvents.statuses'),
  ]);
  const withCount = (label: string, count: number) => t('withCount', { label, count });
  const others = statuses.filter((s) => !isKeyRegistrationStatus(s));
  const otherSelected = current !== undefined && !isKeyRegistrationStatus(current);
  return (
    <div>
      <FilterNav
        label={t('statusFilter')}
        path={path}
        name={STATUS_PARAM}
        current={current}
        options={[
          { label: withCount(t('allStatuses'), counts.total) },
          ...KEY_REGISTRATION_STATUSES.map((value) => ({
            value,
            label: withCount(t(`keyStatuses.${value}`), counts[value]),
          })),
        ]}
      />
      {/* Seçili "diğer" durumda sekmelerin hiçbiri seçili değildir (değer eşleşmez); seçim açılırın özetinde okunur. */}
      <details open={otherSelected}>
        <summary className="cursor-pointer py-3 font-medium">
          {otherSelected
            ? t('otherStatusesSelected', { status: tStatus(current) })
            : t('otherStatuses')}
        </summary>
        <FilterNav
          chips
          label={t('otherStatusesFilter')}
          path={path}
          name={STATUS_PARAM}
          current={current}
          options={others.map((value) => ({ value, label: tStatus(value) }))}
        />
      </details>
    </div>
  );
}
