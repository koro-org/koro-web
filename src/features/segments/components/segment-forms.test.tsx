// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getArchiveSegmentMockHandler,
  getArchiveSegmentResponseMock,
  getCreateSegmentMockHandler,
  getCreateSegmentResponseMock,
  getUpdateSegmentMockHandler,
  getUpdateSegmentResponseMock,
} from '@/lib/api/generated/endpoints/outreach/outreach.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { ArchiveSegment, CreateSegmentForm, RenameSegmentForm } from './segment-forms';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const SEGMENT = '0190a000-0000-7000-8000-00000000b001';

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.refresh.mockClear();
});

describe('segmentler', () => {
  it('yeni segment: ad + sayfanın tanımı (kulübün üyeleri), segment sayfasına geçer', async () => {
    const created = recorder();
    server.use(
      getCreateSegmentMockHandler(async (info) => {
        await created.record(info);
        return { ...getCreateSegmentResponseMock(), segment_id: SEGMENT };
      }),
    );
    renderWithProviders(<CreateSegmentForm orgId={ORG} kind="club" definition={{ club: [ORG] }} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Segment adı'), 'Bütün üyeler');
    await user.click(screen.getByRole('button', { name: 'Segmenti kaydet' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(
        `/kulup/${ORG}/segmentler/${SEGMENT}`,
      ),
    );
    expect(created.bodies).toEqual([{ name: 'Bütün üyeler', definition: { club: [ORG] } }]);
  });

  it('kısa ad istemcide durur (sözleşme: en az 2 karakter)', async () => {
    renderWithProviders(<CreateSegmentForm orgId={ORG} kind="club" definition={{ club: [ORG] }} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Segment adı'), 'A');
    await user.click(screen.getByRole('button', { name: 'Segmenti kaydet' }));
    expect(await screen.findByText(/Segment adı: Bu değer çok kısa/)).toBeTruthy();
  });

  it('ad değişikliği If-Match taşır; arşivlenmiş segment çevrili hata', async () => {
    const ifMatch: (string | null)[] = [];
    server.use(
      getUpdateSegmentMockHandler(async (info) => {
        ifMatch.push(info.request.headers.get('if-match'));
        return { ...getUpdateSegmentResponseMock(), name: 'Yönetim kurulu' };
      }),
    );
    const { unmount } = renderWithProviders(
      <RenameSegmentForm
        orgId={ORG}
        segment={{ segment_id: SEGMENT, name: 'Yönetim' }}
        etag={'"s1"'}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Segment adı'), ' kurulu');
    await user.click(screen.getByRole('button', { name: 'Adı kaydet' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(ifMatch).toEqual(['"s1"']);
    unmount();

    server.use(
      problem('patch', '/api/v1/orgs/:orgId/segments/:segmentId', {
        status: 409,
        code: 'outreach.invalid_state',
      }),
    );
    renderWithProviders(
      <RenameSegmentForm
        orgId={ORG}
        segment={{ segment_id: SEGMENT, name: 'Yönetim' }}
        etag={'"s1"'}
      />,
    );
    await user.type(screen.getByLabelText('Segment adı'), ' 2');
    await user.click(screen.getByRole('button', { name: 'Adı kaydet' }));
    expect(await screen.findByText(/arşivlenmiş segment/)).toBeTruthy();
  });

  it('arşivleme onaylıdır', async () => {
    let archived = 0;
    server.use(
      getArchiveSegmentMockHandler(() => {
        archived += 1;
        return getArchiveSegmentResponseMock();
      }),
    );
    renderWithProviders(
      <ArchiveSegment orgId={ORG} segment={{ segment_id: SEGMENT, name: 'Yönetim' }} />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Segmenti arşivle' }));
    expect(screen.getByText('"Yönetim" arşivlensin mi?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Evet: Segmenti arşivle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(archived).toBe(1);
  });
});
