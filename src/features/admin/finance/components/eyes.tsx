import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';

import { ActorRef } from '../../components/actor-ref';
import { DateTime } from '../../components/date-time';
import type { Waiting } from '../four-eyes';

/**
 * Dört göz adımlarının gösterimi (WEB-017): adımı kimin ne zaman attığı ("sen" ya da hesap özetine bağlantı) ve
 * bekleyen adımın kimde olduğu. Kimlik Go'nun alanıdır; ad için ayrı okuma yapılmaz.
 */
export function Eye({
  label,
  by,
  at,
  me,
}: {
  label: string;
  by?: string;
  at?: string;
  me: string;
}) {
  if (!by && !at) return null;
  return (
    <>
      <dt>{label}</dt>
      <dd className="flex flex-wrap items-center gap-2">
        {by ? (
          <Badge variant="success">
            <ActorRef userId={by} me={me} />
          </Badge>
        ) : null}
        {at ? (
          <span className="text-sm text-muted-foreground">
            <DateTime iso={at} />
          </span>
        ) : null}
      </dd>
    </>
  );
}

export function WaitingNote({ waiting }: { waiting?: Waiting }) {
  const t = useTranslations('admin.finance.common.waiting');
  return waiting ? (
    <p>
      <Badge variant="warning">{t(waiting)}</Badge>
    </p>
  ) : null;
}

/** Tanım listesinde isteğe bağlı satır (değer yoksa hiç çizilmez). */
export function Field({ label, value }: { label: string; value?: ReactNode }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}
