// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { inquiry, INQUIRY_CLUB, INQUIRY_COMPANY } from '@/test/fixtures/inquiry';
import { problem, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { BlockedCompanies } from './blocked-companies';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const T = tr.clubInquiries;
const PATH = `/api/v1/orgs/${INQUIRY_CLUB}/club-inquiry-blocks/${INQUIRY_COMPANY}`;
const first = { items: [{ company: inquiry().company, created_at: '2026-12-02T09:00:00Z' }] };

it('talep almadığın şirketler (WEB-203): onaysız yeniden açılır, odak listeye gider', async () => {
  const opened: string[] = [];
  server.use(
    http.delete(`*${PATH}`, ({ request }) => {
      opened.push(new URL(request.url).pathname);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const user = userEvent.setup();
  renderWithProviders(<BlockedCompanies orgId={INQUIRY_CLUB} first={first} />);
  const list = screen.getByRole('list', { name: T.blocks.title });
  expect(within(list).getByText('Örnek Teknoloji')).toBeTruthy();
  expect(within(list).getByText('2 Aralık 2026 gününden beri')).toBeTruthy();
  await user.click(within(list).getByRole('button', { name: T.thread.unblock }));
  await waitFor(() => expect(opened).toEqual([PATH]));
  await waitFor(() => expect(document.activeElement).toBe(list));
  expect(navigationMock.router.refresh).toHaveBeenCalled();
});

it('açılamazsa hata satırda, şirket listede kalır', async () => {
  server.use(problem('delete', PATH, { code: 'internal_error', status: 500 }));
  const user = userEvent.setup();
  renderWithProviders(<BlockedCompanies orgId={INQUIRY_CLUB} first={first} />);
  await user.click(screen.getByRole('button', { name: T.thread.unblock }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByText('Örnek Teknoloji')).toBeTruthy();
});
