import { useTranslations } from 'next-intl';

/** Platform rolünün adı (`admin.roles.*`); sözleşmeye yeni rol gelirse kendi kodu gösterilir. */
export function PlatformRoleName({ role }: { role: string }) {
  const t = useTranslations('admin.roles');
  return <>{t.has(role as never) ? t(role as never) : role}</>;
}
