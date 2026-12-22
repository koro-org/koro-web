import { useTranslations } from 'next-intl';
import { Fragment } from 'react';

/** Go'nun işlem kodu → `audit.actions` anahtarı (`orgs.member.remove` → `orgs_member_remove`). */
export const actionKey = (action: string) => action.replace(/\./g, '_');

/** İşlemin okunur adı; sözlükte yoksa `undefined` (yeni ya da eski kod). */
export function useActionName() {
  const t = useTranslations('audit.actions');
  return (action: string): string | undefined => {
    const key = actionKey(action) as never;
    return t.has(key) ? t(key) : undefined;
  };
}

/** Ham kod; dar yerde kelimenin ortasından değil nokta ve alt çizgiden sonra bölünür. */
export function ActionCode({ action }: { action: string }) {
  return action.split(/(?<=[._])/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? <wbr /> : null}
      {part}
    </Fragment>
  ));
}

/**
 * Denetim kaydındaki işlem (WEB-212): okunur ad, yanında soluk ham kod (süzgeç ve destek için). Sözlükte olmayan kod
 * tek başına görünür. Adlar işi söyler, sonucu değil ("Üye çıkarma"): aynı kod reddedilen ve başarısız denemede de
 * yazılır.
 */
export function ActionName({ action }: { action: string }) {
  const name = useActionName()(action);
  if (!name) {
    return (
      <code>
        <ActionCode action={action} />
      </code>
    );
  }
  return (
    <>
      <span>{name}</span>{' '}
      <code className="text-xs text-muted-foreground">
        <ActionCode action={action} />
      </code>
    </>
  );
}
