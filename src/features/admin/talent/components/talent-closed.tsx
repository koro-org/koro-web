import { useTranslations } from 'next-intl';

/**
 * Talent denetçi uçları kapalı (`talent.auditor_api_enabled = false`; Go oturumlu herkese 404, 03 §5.12 Y1): bayrağı
 * platform yapılandırması açar (kod/işletim kararı); bu ekranda okuma formu gösterilmez.
 */
export function TalentClosed() {
  const t = useTranslations('admin.talent');
  return (
    <section aria-labelledby="admin-talent-closed-title">
      <h2 id="admin-talent-closed-title">{t('closedTitle')}</h2>
      <p>{t('closedBody')}</p>
    </section>
  );
}
