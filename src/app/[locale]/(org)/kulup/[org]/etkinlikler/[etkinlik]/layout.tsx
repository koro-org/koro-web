import type { ReactNode } from 'react';

import { doorRole } from '@/features/checkin/door';
import { EventShell } from '@/features/events-manage/components/event-shell';
import { openEventPage } from '@/features/events-manage/server/event';
import { guardOrgPage } from '@/features/org/server/guard';

type Props = {
  children: ReactNode;
  params: Promise<{ locale: string; org: string; etkinlik: string }>;
};

/** Yönetilen etkinliğin çerçevesi: başlık, durum ve yönetim sekmeleri (`getEvent`, yönetici görünümü). */
export default async function Layout({ children, params }: Props) {
  return guardOrgPage(async () => {
    const { ctx, event, paths } = await openEventPage(params, 'club');
    const { doorOnly } = doorRole(ctx.role, event.data);
    return (
      <EventShell event={event.data} paths={paths} doorOnly={doorOnly}>
        {children}
      </EventShell>
    );
  });
}
