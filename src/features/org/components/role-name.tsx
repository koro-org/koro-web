import { useTranslations } from 'next-intl';

/** Org rolünün adı (`org.roles.*`); sözleşmeye yeni rol gelirse kendi kodu gösterilir. */
export function RoleName({ role }: { role: string }) {
  const t = useTranslations('org.roles');
  return <>{t.has(role as never) ? t(role as never) : role}</>;
}
