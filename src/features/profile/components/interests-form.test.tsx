// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetMyStudentProfileResponseMock,
  getUpdateMyStudentProfileMockHandler,
} from '@/lib/api/generated/endpoints/students/students.msw';
import tr from '@/messages/tr.json';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { INTERESTS, INTERESTS_MAX, InterestsForm } from './interests-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeEach(() => navigationMock.router.refresh.mockReset());

const T = tr.profile.interests;
const C = tr.clubs.categories;
const group = () => screen.getByRole('group', { name: T.label });
const box = (label: string) =>
  within(group()).getByRole('checkbox', { name: label }) as HTMLInputElement;

describe('InterestsForm (BE-204)', () => {
  it('sözleşmenin dokuz değeri, kulüp kategorisi etiketleriyle; özel nitelikli kategori yok', () => {
    expect(INTERESTS).toEqual([
      'academic',
      'technology',
      'career',
      'entrepreneurship',
      'arts',
      'culture',
      'sports',
      'social_responsibility',
      'hobby',
    ]);
    expect(INTERESTS_MAX).toBe(5);
    renderWithProviders(<InterestsForm interests={['arts']} />);
    const labels = within(group())
      .getAllByRole('checkbox')
      .map((el) => (el as HTMLInputElement).labels?.[0]?.textContent);
    expect(labels).toEqual(INTERESTS.map((value) => C[value]));
    expect(within(group()).queryByRole('checkbox', { name: C.religious })).toBeNull();
    expect(box(C.arts).checked).toBe(true);
    expect(within(group()).getByText(/kimse göremez/)).toBeTruthy();
  });

  it('beşinci seçimden sonra seçilmemiş kutular kapanır; birini bırakınca açılır', async () => {
    renderWithProviders(<InterestsForm interests={['academic', 'technology', 'career', 'arts']} />);
    const user = userEvent.setup();
    expect(box(C.hobby).disabled).toBe(false);
    await user.click(box(C.sports));
    expect(box(C.hobby).disabled).toBe(true);
    expect(box(C.culture).disabled).toBe(true);
    expect(box(C.sports).disabled).toBe(false);
    await user.click(box(C.hobby));
    expect(box(C.hobby).checked).toBe(false);
    await user.click(box(C.academic));
    expect(box(C.hobby).disabled).toBe(false);
  });

  it('bütün listeyi gönderir; boş liste temizler', async () => {
    const calls = recorder();
    server.use(
      getUpdateMyStudentProfileMockHandler(
        async (info) => (await calls.record(info), getGetMyStudentProfileResponseMock()),
      ),
    );
    renderWithProviders(<InterestsForm interests={['arts', 'hobby']} />);
    const user = userEvent.setup();
    await user.click(box(C.technology));
    await user.click(screen.getByRole('button', { name: T.submit }));
    await waitFor(() => expect(calls.bodies).toHaveLength(1));
    expect(calls.bodies[0]).toEqual({ interests: ['technology', 'arts', 'hobby'] });
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());

    await user.click(box(C.technology));
    await user.click(box(C.arts));
    await user.click(box(C.hobby));
    await user.click(screen.getByRole('button', { name: T.submit }));
    await waitFor(() => expect(calls.bodies).toHaveLength(2));
    expect(calls.bodies[1]).toEqual({ interests: [] });
  });

  it('Go 422 (sınır aşımı) alan hatası olarak görünür', async () => {
    server.use(
      problem('patch', '/api/v1/me/student-profile', {
        status: 422,
        code: 'validation_failed',
        errors: [{ location: 'body.interests', message: 'expected at most 5 items' }],
      }),
    );
    renderWithProviders(<InterestsForm interests={[]} />);
    const user = userEvent.setup();
    await user.click(box(C.sports));
    await user.click(screen.getByRole('button', { name: T.submit }));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
