import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);

const { loadDepartments, loadSkillCatalog } = await import('./catalog');

beforeEach(resetCacheCalls);

describe('profil seçenek listeleri (public dizin)', () => {
  it('beceri kataloğu: bütün sayfalar, arayüz dilinde, cookie’siz; saatlik önbellek', async () => {
    const seen: { cursor: string | null; lang: string | null; cookie: string | null }[] = [];
    server.use(
      http.get('*/api/v1/skills', ({ request }) => {
        const url = new URL(request.url);
        const cursor = url.searchParams.get('cursor');
        seen.push({
          cursor,
          lang: request.headers.get('accept-language'),
          cookie: request.headers.get('cookie'),
        });
        return HttpResponse.json(
          cursor
            ? { items: [{ skill_id: 's2', slug: 'go', name: 'Go', category: 'technical' }] }
            : {
                items: [{ skill_id: 's1', slug: 'sql', name: 'SQL', category: 'technical' }],
                next_cursor: 'c1',
              },
        );
      }),
    );
    await expect(loadSkillCatalog('en')).resolves.toEqual([
      { skillId: 's1', name: 'SQL', category: 'technical' },
      { skillId: 's2', name: 'Go', category: 'technical' },
    ]);
    expect(seen).toEqual([
      { cursor: null, lang: 'en-US', cookie: null },
      { cursor: 'c1', lang: 'en-US', cookie: null },
    ]);
    expect(cacheCalls.life).toEqual(['hours']);
  });

  it('bölümler: üniversitenin bölümleri', async () => {
    server.use(
      http.get('*/api/v1/universities/:id/departments', ({ params }) =>
        HttpResponse.json({
          items: [
            {
              department_id: `d-${String(params.id)}`,
              name: 'Bilgisayar Mühendisliği',
              degree_level: 'bachelor',
            },
          ],
        }),
      ),
    );
    await expect(loadDepartments('u1', 'tr')).resolves.toEqual([
      { departmentId: 'd-u1', name: 'Bilgisayar Mühendisliği', degreeLevel: 'bachelor' },
    ]);
  });
});
