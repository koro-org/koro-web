// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDownloadCompanyStudentCvMockHandler,
  getQueryCompanyGrantedStudentsMockHandler,
  getRevokeCompanyAccessGrantMockHandler,
} from '@/lib/api/generated/endpoints/students/students.msw';
import type { StudentL3CardDTO } from '@/lib/api/generated/model';
import { ProblemBoundary } from '@/lib/api/problem-boundary';
import { hardNavigate } from '@/lib/hard-navigate';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CvDownload, RevokeAccessForm } from './student-actions';
import { StudentListView } from './student-list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const ORG = '0190a000-0000-7000-8000-00000000c001';
const STUDENT = '0190a000-0000-7000-8000-0000000000d1';

const card = (over: Partial<StudentL3CardDTO>): StudentL3CardDTO => ({
  user_id: STUDENT,
  first_name: 'Deniz',
  last_name: 'Yılmaz',
  university: { name: 'Boğaziçi Üniversitesi' },
  department: { name: 'Endüstri Mühendisliği' },
  class_year: 4,
  granted_at: '2026-10-20T10:00:00Z',
  ...over,
});

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.replace.mockClear();
  vi.mocked(hardNavigate).mockReset();
});

describe('erişim izni veren öğrenciler', () => {
  it('ada ya da e-postaya göre arama yalnız POST gövdesinde (q), adres çubuğuna ve istek dizgisine yazılmaz', async () => {
    const queries: unknown[] = [];
    server.use(
      getQueryCompanyGrantedStudentsMockHandler(async ({ request }) => {
        expect(new URL(request.url).search).toBe('');
        queries.push(await request.json());
        return {
          items: [card({ first_name: 'Ece', user_id: '0190a000-0000-7000-8000-0000000000d2' })],
        };
      }),
    );
    const before = window.location.href;
    renderWithProviders(<StudentListView orgId={ORG} first={{ items: [card({})] }} />);
    expect(screen.getByRole('link', { name: 'Deniz Yılmaz' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/kesif/erisim-verenler/${STUDENT}`,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Ad veya e-postaya göre ara'), 'Ece');
    await user.click(screen.getByRole('button', { name: 'Ara' }));
    expect(await screen.findByRole('link', { name: 'Ece Yılmaz' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Deniz Yılmaz' })).toBeNull();
    expect(queries).toEqual([{ q: 'Ece', limit: 25 }]);
    expect(window.location.href).toBe(before);
    expect(navigationMock.router.push).not.toHaveBeenCalled();
  });

  it.each(['Ara', 'Daha fazla göster'])(
    '%s sırasında askı 403’ü eski öğrenci satırlarını da kaldırır',
    async (button) => {
      server.use(
        problem('post', `/api/v1/orgs/${ORG}/students/search`, {
          code: 'orgs.org_suspended',
          status: 403,
        }),
      );
      renderWithProviders(
        <ProblemBoundary
          status={403}
          code="orgs.org_suspended"
          fallback={<p role="alert">Askıda</p>}
        >
          <StudentListView orgId={ORG} first={{ items: [card({})], next_cursor: 'next' }} />
        </ProblemBoundary>,
      );
      expect(screen.getByRole('link', { name: 'Deniz Yılmaz' })).toBeTruthy();
      await userEvent.setup().click(screen.getByRole('button', { name: button }));
      expect(await screen.findByText('Askıda')).toBeTruthy();
      expect(screen.queryByRole('link', { name: 'Deniz Yılmaz' })).toBeNull();
    },
  );

  it('CV adresi yalnız tıklanınca ve önbelleksiz alınır', async () => {
    server.use(
      getDownloadCompanyStudentCvMockHandler({
        url: 'https://s3.koro.example/cv.pdf?X-Amz-Signature=x',
        expires_at: '2026-10-26T10:01:00Z',
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<CvDownload orgId={ORG} userId={STUDENT} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'CV’yi indir' }));
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith('https://s3.koro.example/cv.pdf?X-Amz-Signature=x'),
    );
    const call = fetchSpy.mock.calls.find(([url]) => String(url).endsWith('/cv'));
    expect(call?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });

  it('erişimi bırakma onay penceresi ister; gövde boş; sonra listeye dönülür', async () => {
    const bodies: unknown[] = [];
    server.use(
      getRevokeCompanyAccessGrantMockHandler(async ({ request }) => {
        bodies.push(await request.clone().json());
      }),
    );
    renderWithProviders(<RevokeAccessForm orgId={ORG} userId={STUDENT} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Erişimi bırak' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Erişimi bırakmak istiyor musun?' }),
    ).toBeTruthy();
    expect(bodies).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Erişimi bırak' }));
    await vi.waitFor(() =>
      expect(navigationMock.router.replace).toHaveBeenCalledWith(
        `/sirket/${ORG}/kesif/erisim-verenler`,
      ),
    );
    expect(bodies).toEqual([{}]);
  });
});
