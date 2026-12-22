import { useTranslations } from 'next-intl';

import { ActionCode } from './action-code';

/**
 * Denetim kaydının ilgili olduğu kaydın türü (Go `resource_type`; WEB-215): okunur ad (`audit.resources`). Sözlükte
 * olmayan tür ham koduyla görünür. `withCode`: adın yanında soluk kod; yönetim aramasının "Kayıt türü" süzgeci kodu ister.
 */
export function ResourceName({ type, withCode = false }: { type: string; withCode?: boolean }) {
  const t = useTranslations('audit.resources');
  const key = type as never;
  if (!t.has(key)) {
    return (
      <code>
        <ActionCode action={type} />
      </code>
    );
  }
  return (
    <>
      <span>{t(key)}</span>
      {withCode ? (
        <>
          {' '}
          <code className="text-xs text-muted-foreground">
            <ActionCode action={type} />
          </code>
        </>
      ) : null}
    </>
  );
}
