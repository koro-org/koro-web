// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { getGetEventResponseMock } from '@/lib/api/generated/endpoints/events/events.msw';
import tr from '@/messages/tr.json';
import { orgPanelPaths } from '@/lib/routes';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

/** Etkinlik yönetimi sekmeleri: yalnız kapı görevlisine yalnız Kapı (WEB-176, K10). */
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => '/kulup/k1/etkinlikler/e1/kapi',
}));
vi.mock('next/navigation', () => ({ useSelectedLayoutSegment: () => 'kapi' }));
vi.mock('next-intl/server', () => ({
  getTimeZone: async () => 'Europe/Istanbul',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { EventShell } = await import('./event-shell');

const EVENT = '0190a000-0000-7000-8000-00000000e001';
const paths = orgPanelPaths('club', '0190a000-0000-7000-8000-0000000000c1').event(EVENT);

async function tabs(doorOnly: boolean) {
  const event = { ...getGetEventResponseMock(), event_id: EVENT, status: 'published' as const };
  const tree = await resolveServerTree(
    await EventShell({ event, paths, doorOnly, children: null }),
  );
  renderWithProviders(tree as ReactElement);
  return within(screen.getByRole('navigation'))
    .getAllByRole('link')
    .map((a) => a.getAttribute('href'));
}

describe('EventShell sekmeleri', () => {
  it('yalnız kapı görevlisi: yalnız Kapı sekmesi', async () => {
    expect(await tabs(true)).toEqual([paths.door]);
  });
  it('yönetici ya da bilinmeyen: bütün sekmeler', async () => {
    expect(await tabs(false)).toEqual([
      paths.home,
      paths.form,
      paths.registrations,
      paths.staff,
      paths.door,
      paths.exports,
    ]);
  });
});
