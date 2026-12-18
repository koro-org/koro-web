// @vitest-environment jsdom
import { createHash } from 'node:crypto';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  getCompleteUploadMockHandler,
  getCreateUploadMockHandler,
  getDeleteMyFileMockHandler,
} from '@/lib/api/generated/endpoints/files/files.msw';
import { ApiError } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';
import {
  ensureWebCrypto,
  FILE_ID,
  fileList,
  pdf,
  storagePut,
  UPLOAD_URL,
  uploadHandlers,
} from '@/test/files';
import { problem, server } from '@/test/msw';

import {
  fileSchema,
  maxMegabytes,
  SCAN_POLL_DELAYS_MS,
  UPLOAD_ERROR_KEYS,
  UPLOAD_RULES,
  uploadAndAttach,
  uploadFile,
} from './upload';
import { uploadKeeper } from './upload-keeper';

beforeAll(ensureWebCrypto);

const MB = 1024 * 1024;

describe('fileSchema (istemci ön denetimi)', () => {
  const messages = (value: unknown) => {
    const r = fileSchema('cv').safeParse(value);
    return r.success ? [] : r.error.issues.map((i) => i.message);
  };

  it('tek, uygun dosyayı File olarak döndürür', () => {
    const file = { name: 'cv.pdf', type: 'application/pdf', size: 1000 };
    expect(fileSchema('cv').parse(fileList(file))).toBe(file);
  });

  it.each([
    ['dosya yok', fileList(), UPLOAD_ERROR_KEYS.required],
    ['boş değer', undefined, UPLOAD_ERROR_KEYS.required],
    [
      'CV için görsel',
      fileList({ name: 'a.png', type: 'image/png', size: 10 }),
      UPLOAD_ERROR_KEYS.type,
    ],
    ['SVG', fileList({ name: 'a.svg', type: 'image/svg+xml', size: 10 }), UPLOAD_ERROR_KEYS.type],
    [
      '10 MB üstü',
      fileList({ name: 'a.pdf', type: 'application/pdf', size: 10 * MB + 1 }),
      UPLOAD_ERROR_KEYS.size,
    ],
    [
      'boş dosya',
      fileList({ name: 'a.pdf', type: 'application/pdf', size: 0 }),
      UPLOAD_ERROR_KEYS.size,
    ],
  ])('%s → %s', (_, value, key) => expect(messages(value)).toEqual([key]));

  it('kurallar sözleşmeden (x-koro-upload-rules): amaç sınırı genel sınırdan dar olabilir', () => {
    expect(UPLOAD_RULES.cv.mime_types).toEqual(['application/pdf']);
    const avatar = (size: number) =>
      fileSchema('avatar').safeParse(fileList({ name: 'a.webp', type: 'image/webp', size }))
        .success;
    expect(avatar(UPLOAD_RULES.avatar.max_bytes)).toBe(true);
    expect(avatar(UPLOAD_RULES.avatar.max_bytes + 1)).toBe(false);
    expect(UPLOAD_RULES.avatar.max_bytes).toBeLessThan(10 * MB);
    expect(maxMegabytes('avatar')).toBe(5);
  });

  it('öğrenci belgesi görsel de olabilir', () => {
    const png = { name: 'belge.png', type: 'image/png', size: 10 };
    expect(fileSchema('edu_document').parse(fileList(png))).toBe(png);
  });
});

describe('uploadFile', () => {
  it('Go’dan imzalı adres alır, dosyayı cookie’siz ve yalnız verilen başlıklarla PUT eder, özetle tamamlar', async () => {
    const api = uploadHandlers();
    server.use(...api.handlers);
    const put = storagePut();
    const file = pdf('Özgeçmiş.pdf', '%PDF-1.7 içerik');

    await expect(uploadFile(file, 'cv', { fetchImpl: put })).resolves.toBe(FILE_ID);

    expect(api.create.bodies).toEqual([
      {
        purpose: 'cv',
        filename: 'Özgeçmiş.pdf',
        content_type: 'application/pdf',
        size_bytes: file.size,
      },
    ]);
    expect(put).toHaveBeenCalledTimes(1);
    const [url, init] = put.mock.calls[0]!;
    expect(url).toBe(UPLOAD_URL);
    expect(init).toMatchObject({
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf' },
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    expect(new TextDecoder().decode(init?.body as Uint8Array)).toBe('%PDF-1.7 içerik');
    const sha256 = createHash('sha256').update('%PDF-1.7 içerik').digest('hex');
    expect(api.complete.bodies).toEqual([{ sha256 }]);
  });

  it('depolama yüklemeyi reddederse form iletisi; tamamlama çağrılmaz', async () => {
    const api = uploadHandlers();
    server.use(...api.handlers);
    const err = await uploadFile(pdf(), 'cv', { fetchImpl: storagePut(403) }).catch((e) => e);
    expect(err).toBeInstanceOf(FormMessageError);
    expect((err as FormMessageError).messageKey).toBe(UPLOAD_ERROR_KEYS.transfer);
    expect(api.complete.bodies).toEqual([]);
  });

  it('Go’nun doğrulama hatası (ör. içerik türü) olduğu gibi fırlar', async () => {
    const api = uploadHandlers();
    server.use(
      api.handlers[0]!,
      problem('post', '/api/v1/files/:id/complete', {
        code: 'files.content_mismatch',
        status: 422,
      }),
    );
    const err = await uploadFile(pdf(), 'cv', { fetchImpl: storagePut() }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('files.content_mismatch');
  });
});

describe('uploadAndAttach', () => {
  it('bağlama başarısızsa bağlanmamış dosyayı siler ve ilk hatayı fırlatır', async () => {
    const api = uploadHandlers();
    const deleted: string[] = [];
    server.use(
      ...api.handlers,
      getDeleteMyFileMockHandler(({ params }) => void deleted.push(String(params.fileId))),
    );
    const failure = new ApiError(409, { code: 'students.cv_limit', status: 409 });
    await expect(
      uploadAndAttach(pdf(), 'cv', () => Promise.reject(failure), { fetchImpl: storagePut() }),
    ).rejects.toBe(failure);
    expect(deleted).toEqual([FILE_ID]);
  });

  it('başarıda bağlamanın sonucunu döndürür, dosyayı silmez', async () => {
    const api = uploadHandlers();
    server.use(...api.handlers);
    await expect(
      uploadAndAttach(pdf(), 'cv', async (id) => ({ attached: id }), { fetchImpl: storagePut() }),
    ).resolves.toEqual({ attached: FILE_ID });
  });
});

describe('uploadAndAttach: sonucu belirsiz deneme (WEB-136)', () => {
  const unknown = [
    ['ağ hatası', new TypeError('Failed to fetch')],
    ['5xx', new ApiError(502, null)],
    ['ilk deneme sürüyor', new ApiError(409, { code: 'idempotency.in_progress' })],
  ] as const;

  function backend() {
    const ids: string[] = [];
    const deleted: string[] = [];
    server.use(
      getCreateUploadMockHandler(() => {
        ids.push(`dosya-${ids.length + 1}`);
        return {
          file_id: ids.at(-1)!,
          upload_url: UPLOAD_URL,
          upload_headers: {},
          expires_at: '2026-10-25T10:10:00Z',
        };
      }),
      getCompleteUploadMockHandler(({ params }) => ({
        file_id: String(params.fileId),
        status: 'active',
        scan_status: 'clean',
      })),
      getDeleteMyFileMockHandler(({ params }) => void deleted.push(String(params.fileId))),
    );
    return { ids, deleted };
  }

  /** Aynı tutucuyla bir deneme; `attach` gördüğü kimliği kaydeder, hata verilirse fırlatır. */
  const attempt =
    (keeper: ReturnType<typeof uploadKeeper>, seen: string[]) =>
    async (content: unknown, file: File, error?: unknown) =>
      uploadAndAttach(
        file,
        'cv',
        async (id) => {
          seen.push(id);
          if (error) throw error;
          return id;
        },
        { fetchImpl: storagePut(), keeper: keeper.begin(content, [file]) },
      ).catch((e: unknown) => e);

  it.each(unknown)('%s: dosya silinmez', async (_, error) => {
    const api = backend();
    await expect(
      uploadAndAttach(pdf(), 'cv', () => Promise.reject(error), { fetchImpl: storagePut() }),
    ).rejects.toBe(error);
    expect(api.deleted).toEqual([]);
  });

  it('aynı içerik + aynı dosya aynı yüklemeyle gider; araya giren 429 bunu bozmaz', async () => {
    const api = backend();
    const seen: string[] = [];
    const send = attempt(uploadKeeper(), seen);
    const file = pdf();
    await send({ a: 1 }, file, new TypeError('Failed to fetch'));
    await send({ a: 1 }, file, new ApiError(429, { code: 'rate_limited' }));
    expect(await send({ a: 1 }, file)).toBe('dosya-1');
    expect(seen).toEqual(['dosya-1', 'dosya-1', 'dosya-1']);
    expect(api.ids).toHaveLength(1);
    expect(api.deleted).toEqual([]);
    // Sonuçlanan gönderimin dosyası bir sonraki kayıtta kullanılmaz.
    expect(await send({ a: 1 }, file)).toBe('dosya-2');
  });

  it('içerik ya da dosya değişince yeni yükleme', async () => {
    backend();
    const seen: string[] = [];
    const send = attempt(uploadKeeper(), seen);
    const file = pdf();
    const lost = new TypeError('Failed to fetch');
    await send({ a: 1 }, file, lost);
    await send({ a: 2 }, file, lost);
    await send({ a: 2 }, pdf('baska.pdf', '%PDF-1.7 başka'), lost);
    expect(seen).toEqual(['dosya-1', 'dosya-2', 'dosya-3']);
  });

  it('Go tutulan dosyayı reddederse silinir, sonraki deneme yeniden yükler', async () => {
    const api = backend();
    const seen: string[] = [];
    const send = attempt(uploadKeeper(), seen);
    const file = pdf();
    await send(null, file, new TypeError('Failed to fetch'));
    await send(null, file, new ApiError(409, { code: 'files.not_clean' }));
    expect(api.deleted).toEqual(['dosya-1']);
    expect(await send(null, file)).toBe('dosya-2');
  });
});

describe('uploadAndAttach awaitScan (BE-158: yenileme taranmış dosya ister)', () => {
  const noSleep = () => Promise.resolve();

  it('tarama bitene dek completeUpload aynı özetle yeniden sorulur, sonra bağlanır', async () => {
    const api = uploadHandlers(['pending', 'pending', 'clean']);
    server.use(...api.handlers);
    const waits: number[] = [];
    const attach = vi.fn(async (id: string) => ({ attached: id }));
    await expect(
      uploadAndAttach(pdf(), 'cv', attach, {
        fetchImpl: storagePut(),
        awaitScan: true,
        sleep: async (ms) => void waits.push(ms),
      }),
    ).resolves.toEqual({ attached: FILE_ID });
    expect(api.complete.bodies).toHaveLength(3);
    expect(new Set(api.complete.bodies.map((b) => JSON.stringify(b))).size).toBe(1);
    expect(waits).toEqual(SCAN_POLL_DELAYS_MS.slice(0, 2));
    expect(attach).toHaveBeenCalledTimes(1);
  });

  it('atlanan tarama (skipped) temiz sayılır; beklemesiz', async () => {
    const api = uploadHandlers(['skipped']);
    server.use(...api.handlers);
    await expect(
      uploadAndAttach(pdf(), 'cv', async (id) => id, {
        fetchImpl: storagePut(),
        awaitScan: true,
        sleep: () => Promise.reject(new Error('beklememeli')),
      }),
    ).resolves.toBe(FILE_ID);
    expect(api.complete.bodies).toHaveLength(1);
  });

  it.each([
    [['pending', 'infected'], UPLOAD_ERROR_KEYS.infected],
    [['pending'], UPLOAD_ERROR_KEYS.scanTimeout],
  ] as const)('%j → form iletisi, bağlanmaz, dosya silinir', async (scan, key) => {
    const api = uploadHandlers(scan);
    const deleted: string[] = [];
    server.use(
      ...api.handlers,
      getDeleteMyFileMockHandler(({ params }) => void deleted.push(String(params.fileId))),
    );
    const attach = vi.fn(async () => 'x');
    const err = await uploadAndAttach(pdf(), 'cv', attach, {
      fetchImpl: storagePut(),
      awaitScan: true,
      sleep: noSleep,
    }).catch((e) => e);
    expect(err).toBeInstanceOf(FormMessageError);
    expect((err as FormMessageError).messageKey).toBe(key);
    expect(attach).not.toHaveBeenCalled();
    expect(deleted).toEqual([FILE_ID]);
  });

  it('awaitScan olmadan tarama beklenmez (teslim işareti, gönderi görselleri)', async () => {
    const api = uploadHandlers(['pending']);
    server.use(...api.handlers);
    await expect(
      uploadAndAttach(pdf(), 'cv', async (id) => id, { fetchImpl: storagePut() }),
    ).resolves.toBe(FILE_ID);
    expect(api.complete.bodies).toHaveLength(1);
  });
});
