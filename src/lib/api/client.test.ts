// @vitest-environment jsdom
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { getGetMeUrl } from '@/lib/api/generated/endpoints/identity/identity';
import { problem, server } from '@/test/msw';

import { apiClient } from './client';
import { SESSION_PROBE_PATH } from './session-alive';

/** WEB-208: ikinci adım değişirken eski çerezle gitmiş istek bir kez 401 alır. */
const LIST = '/api/v1/me/deneme';

/** Oturum denetimi: kaç kez soruldu, ne yanıt aldı. */
function probe(status: number) {
  const seen = { count: 0 };
  server.use(
    http.get(`*${SESSION_PROBE_PATH}`, () => {
      seen.count += 1;
      return new HttpResponse(status === 200 ? '{}' : null, { status });
    }),
  );
  return seen;
}

/** İlk `refused` istek 401 alır, sonrası 200. */
function flaky(method: 'get' | 'post', path: string, refused: number) {
  const seen = { count: 0 };
  server.use(
    http[method](`*${path}`, () => {
      seen.count += 1;
      return seen.count <= refused
        ? HttpResponse.json({ code: 'unauthenticated', status: 401 }, { status: 401 })
        : HttpResponse.json({ ok: true });
    }),
  );
  return seen;
}

const UNAUTHENTICATED = { status: 401, code: 'unauthenticated' };

describe('apiClient: 401’den sonra oturum denetimi', () => {
  it('denetim adresi getMe’nin adresidir', () => {
    expect(SESSION_PROBE_PATH).toBe(getGetMeUrl());
  });

  it('oturum açıksa okuma bir kez yinelenir', async () => {
    const list = flaky('get', LIST, 1);
    const me = probe(200);
    await expect(apiClient(LIST)).resolves.toMatchObject({ status: 200, data: { ok: true } });
    expect([list.count, me.count]).toEqual([2, 1]);
  });

  it('oturum kapanmışsa yinelenmez, 401 çağırana gider', async () => {
    const list = flaky('get', LIST, 1);
    const me = probe(401);
    await expect(apiClient(LIST)).rejects.toMatchObject(UNAUTHENTICATED);
    expect([list.count, me.count]).toEqual([1, 1]);
  });

  it('getMe hata verirse ya da ulaşılamazsa ilk 401 çağırana gider', async () => {
    const list = flaky('get', LIST, 9);
    const me = probe(503);
    await expect(apiClient(LIST)).rejects.toMatchObject(UNAUTHENTICATED);
    expect([list.count, me.count]).toEqual([1, 1]);

    server.use(http.get(`*${SESSION_PROBE_PATH}`, () => HttpResponse.error()));
    await expect(apiClient(LIST)).rejects.toMatchObject(UNAUTHENTICATED);
    expect(list.count).toBe(2);
  });

  it('oturum açık ama uç hep 401 veriyorsa tek yinelemeden sonra durur', async () => {
    const list = flaky('get', LIST, Infinity);
    const me = probe(200);
    await expect(apiClient(LIST)).rejects.toMatchObject(UNAUTHENTICATED);
    expect([list.count, me.count]).toEqual([2, 1]);
  });

  it('aynı anda düşen okumalar tek denetimi paylaşır; sonraki 401 yeniden denetlenir', async () => {
    const paths = ['a', 'b', 'c'].map((name) => `${LIST}/${name}`);
    const lists = paths.map((path) => flaky('get', path, 1));
    const me = probe(200);
    await Promise.all(paths.map((path) => apiClient(path)));
    expect(lists.map((list) => list.count)).toEqual([2, 2, 2]);
    expect(me.count).toBe(1);

    flaky('get', LIST, 1);
    await apiClient(LIST);
    expect(me.count).toBe(2);
  });

  it('yazma isteği yinelenmez ve denetim yapılmaz', async () => {
    const write = flaky('post', LIST, 1);
    const me = probe(200);
    await expect(apiClient(LIST, { method: 'POST' })).rejects.toMatchObject(UNAUTHENTICATED);
    expect([write.count, me.count]).toEqual([1, 0]);
  });

  it('401 dışındaki hatada denetim yok', async () => {
    server.use(problem('get', LIST, { code: 'forbidden', status: 403 }));
    const me = probe(200);
    await expect(apiClient(LIST)).rejects.toMatchObject({ status: 403 });
    expect(me.count).toBe(0);
  });
});
