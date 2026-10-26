import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { CancelDispatch } from '@/features/outreach/components/cancel-dispatch';
import { DispatchSummary } from '@/features/outreach/components/dispatch-view';
import { Link } from '@/i18n/navigation';
import {
  getGetDispatchUrl,
  type getDispatchResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('dispatch');

type Props = { params: Promise<{ locale: string; org: string; dagitim: string }> };

/** Dağıtım ayrıntısı (`getDispatch`) + planlanmışsa iptal (`cancelDispatch`; WEB-011). */
export default async function Page({ params }: Props) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const { dagitim } = await params;
    if (!isUuid(dagitim)) notFound();
    const [t, dispatch] = await Promise.all([
      getTranslations('outreach'),
      fetchMine<getDispatchResponse>(getGetDispatchUrl(ctx.orgId, dagitim)),
    ]);
    return (
      <main id="main">
        <h1>{t('dispatch.title')}</h1>
        <p>
          <Link href={ctx.paths.dispatches}>{t('dispatch.backToList')}</Link>
        </p>
        <p>{t('dispatch.estimatesNote')}</p>
        <DispatchSummary orgId={ctx.orgId} kind="club" dispatch={dispatch} />
        {dispatch.status === 'scheduled' ? (
          <CancelDispatch orgId={ctx.orgId} dispatchId={dispatch.dispatch_id} />
        ) : null}
      </main>
    );
  });
}
