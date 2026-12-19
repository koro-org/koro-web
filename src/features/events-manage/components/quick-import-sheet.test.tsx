// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import type { QuickImportDraftDTO } from '@/lib/api/generated/model';
import { ensureWebCrypto, FILE_ID, fileList, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { draftFields, quickImportSchema, readDrafts } from '../quick-import';
import { CreateEventForm } from './event-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeAll(ensureWebCrypto);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const PATH = `/api/v1/orgs/${ORG}/quick-import`;
const draft: QuickImportDraftDTO = {
  title: 'Yazılım atölyesi',
  category: 'workshop',
  format: 'in_person',
  summary: 'İlk programını yaz.',
  location_name: 'Amfi',
  starts_at: '2027-02-01T10:00:00Z',
  ends_at: '2027-02-01T11:00:00Z',
  all_day: false,
  evidence: 'deneme',
  verified: false,
  confidence: { title: 1, summary: 1, category: 1, location: 1, starts_at: 1, ends_at: 1 },
};

const dateOnly = {
  ...draft,
  all_day: true,
  starts_at: '2027-02-01T00:00:00+03:00',
  ends_at: '2027-02-03T23:59:00+03:00',
};

const testWarning = 'Test uyarısı';

function setup() {
  renderWithProviders(
    <CreateEventForm
      orgId={ORG}
      kind="club"
      quickImport={{ approved: true, warning: testWarning }}
    />,
  );
  return userEvent.setup();
}

const button = (name: string) => screen.getByRole('button', { name });
const poster = () => new File(['test'], 'afis.png', { type: 'image/png' });

describe('Afişle doldur', () => {
  it('varsayılan olarak kapalı, elle oluşturma açık', () => {
    renderWithProviders(<CreateEventForm orgId={ORG} kind="club" />);
    expect(screen.queryByText('Afişle doldur')).toBeNull();
    expect(button('Taslağı oluştur')).toBeTruthy();
  });

  it.each([
    { approved: false, warning: testWarning },
    { approved: true, warning: '  ' },
  ])('onay ve uyarı birlikte yoksa kapalı kalır', (quickImport) => {
    renderWithProviders(<CreateEventForm orgId={ORG} kind="club" quickImport={quickImport} />);
    expect(screen.queryByText('Afişle doldur')).toBeNull();
  });

  it('saatsiz öneride gün sınırlarını etkinlik saati olarak almaz', () => {
    const fields = draftFields(dateOnly);
    expect(fields.starts_at).toBeUndefined();
    expect(fields.ends_at).toBeUndefined();
  });

  it('saatsiz önerinin iki günü önizlemede ve aktarım sonrası görünür, saatler boş kalır', async () => {
    server.use(
      http.post(`*${PATH}`, () => HttpResponse.json({ drafts: [dateOnly], images_read: true })),
    );
    const user = setup();
    await user.click(button('Afişle doldur'));
    await user.click(screen.getByLabelText('Gönderi metni'));
    await user.type(screen.getByLabelText('Gönderi metnini yapıştır'), 'Duyuru');
    await user.click(button('Öneri al'));
    const date = new Intl.DateTimeFormat('tr', {
      timeZone: 'Europe/Istanbul',
      dateStyle: 'medium',
    });
    const range = [dateOnly.starts_at, dateOnly.ends_at]
      .map((iso) => date.format(new Date(iso)))
      .join(' – ');
    const apply = await screen.findByRole('button', { name: `Forma aktar (${dateOnly.title})` });
    expect(screen.getByText(range)).toBeTruthy();
    await user.click(apply);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(range)).toBeTruthy();
    expect((screen.getByLabelText('Başlangıç') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Bitiş') as HTMLInputElement).value).toBe('');
  });

  it('boş ve uzun metni, 5 MB üstü afişi yüklemeden reddeder', () => {
    for (const text of ['   ', 'a'.repeat(5001)]) {
      expect(quickImportSchema.safeParse({ source: 'text', text }).success).toBe(false);
    }
    const large = fileList({ name: 'a.png', type: 'image/png', size: 5 * 1024 * 1024 + 1 });
    expect(quickImportSchema.safeParse({ source: 'poster', poster: large }).success).toBe(false);
  });

  it('uyarı seçimden önce gelir, istek yalnız düğmeyle gider ve seçili öneri elle düzenlenebilir', async () => {
    const upload = uploadHandlers(['clean']);
    const sent = recorder();
    const created = recorder();
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null)),
      ...upload.handlers,
      http.post(`*${PATH}`, async (info) => {
        await sent.record(info);
        return HttpResponse.json({
          drafts: [{ ...draft, title: 'Başka etkinlik' }, draft],
          images_read: true,
        });
      }),
      http.post(`*/api/v1/orgs/${ORG}/events`, async (info) => {
        await created.record(info);
        return HttpResponse.json({ event_id: 'event' }, { status: 201 });
      }),
    );
    const user = setup();
    await user.type(screen.getByLabelText('Mekân'), 'Kütüphane');
    await user.click(button('Afişle doldur'));
    const warning = screen.getByText(testWarning);
    const file = screen.getByLabelText('Afiş dosyası');
    expect(warning.compareDocumentPosition(file) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ayrıntılar' }).getAttribute('href')).toBe(
      '/aydinlatma-metni',
    );
    await user.upload(file, poster());
    expect(upload.create.bodies).toEqual([]);
    await user.click(button('Öneri al'));
    const apply = await screen.findByRole('button', { name: 'Forma aktar (Yazılım atölyesi)' });
    expect(upload.create.bodies[0]).toMatchObject({ purpose: 'event_cover', org_id: ORG });
    expect(sent.bodies).toEqual([{ file_ids: [FILE_ID] }]);
    expect(created.bodies).toEqual([]);
    await user.click(apply);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(created.bodies).toEqual([]);
    expect(screen.getByDisplayValue('2027-02-01T13:00')).toBeTruthy();
    expect(screen.getByDisplayValue('Kütüphane')).toBeTruthy();
    await user.type(screen.getByLabelText('Başlık'), ' 2');
    await user.click(button('Taslağı oluştur'));
    await waitFor(() => expect(created.bodies).toHaveLength(1));
    expect(created.bodies[0]).toMatchObject({
      title: 'Yazılım atölyesi 2',
      category: 'workshop',
      location_name: 'Kütüphane',
    });
    expect(created.bodies[0]).not.toHaveProperty('cover_file_id');
    expect(created.bodies[0]).not.toHaveProperty('evidence');
  });

  it('metne geçişte dosyayı göndermez, boş öneride elle girişe döner', async () => {
    const sent = recorder();
    server.use(
      http.post(`*${PATH}`, async (info) => {
        await sent.record(info);
        return HttpResponse.json({ drafts: [], images_read: true });
      }),
    );
    const user = setup();
    await user.click(button('Afişle doldur'));
    await user.upload(screen.getByLabelText('Afiş dosyası'), poster());
    await user.click(screen.getByLabelText('Gönderi metni'));
    await user.type(screen.getByLabelText('Gönderi metnini yapıştır'), 'Kulüp buluşması');
    await user.click(button('Öneri al'));
    expect(await screen.findByText(/Etkinlik bilgisi bulunamadı/)).toBeTruthy();
    expect(sent.bodies).toEqual([{ text: 'Kulüp buluşması' }]);
    await user.click(button('Kendim dolduracağım'));
    await waitFor(() => expect(button('Taslağı oluştur')).toBeTruthy());
  });

  it('sonraki saatsiz öneride önceki saatler kalmaz, elle yapılan değişiklik kalır', async () => {
    const next = {
      ...draft,
      title: 'Söyleşi',
      all_day: true,
      ends_at: undefined,
      location_name: undefined,
    };
    server.use(
      http.post(`*${PATH}`, () => HttpResponse.json({ drafts: [draft, next], images_read: true })),
    );
    const user = setup();
    const choose = async (title: string) => {
      await user.click(button('Afişle doldur'));
      await user.click(screen.getByLabelText('Gönderi metni'));
      await user.type(screen.getByLabelText('Gönderi metnini yapıştır'), 'Duyuru');
      await user.click(button('Öneri al'));
      await user.click(await screen.findByRole('button', { name: `Forma aktar (${title})` }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await choose(draft.title);
    expect(screen.getByDisplayValue('2027-02-01T13:00')).toBeTruthy();
    await user.type(screen.getByLabelText('Mekân'), ' 2');
    expect(screen.getByDisplayValue(draft.summary!)).toBeTruthy();
    await user.clear(screen.getByLabelText('Kısa özet'));
    await choose(next.title);
    expect(screen.getByDisplayValue(next.title)).toBeTruthy();
    expect((screen.getByLabelText('Kısa özet') as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByLabelText('Başlangıç') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Bitiş') as HTMLInputElement).value).toBe('');
    expect(screen.getByDisplayValue('Amfi 2')).toBeTruthy();
  });

  it('409 files.not_clean sonrasında aynı afiş kimliğiyle bir kez daha dener', async () => {
    const upload = uploadHandlers(['clean']);
    const sent = recorder();
    server.use(
      ...upload.handlers,
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null)),
      http.post(`*${PATH}`, async (info) => {
        await sent.record(info);
        if (sent.bodies.length === 1) {
          return HttpResponse.json({ code: 'files.not_clean' }, { status: 409 });
        }
        return HttpResponse.json({ drafts: [draft], images_read: true });
      }),
    );
    const result = await readDrafts(
      ORG,
      { source: 'poster', poster: poster() },
      new AbortController().signal,
    );
    expect(result.drafts).toHaveLength(1);
    expect(upload.create.bodies).toHaveLength(1);
    expect(sent.bodies).toEqual([{ file_ids: [FILE_ID] }, { file_ids: [FILE_ID] }]);
  });

  it('tarama bitmeden kapatılırsa afişi okumaya göndermez', async () => {
    const controller = new AbortController();
    const sent = recorder();
    server.use(
      http.post(`*/api/v1/files/${FILE_ID}/complete`, () => {
        controller.abort();
        return HttpResponse.json({ file_id: FILE_ID, status: 'active', scan_status: 'clean' });
      }),
      ...uploadHandlers().handlers,
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null)),
      http.post(`*${PATH}`, async (info) => {
        await sent.record(info);
        return HttpResponse.json({ drafts: [draft], images_read: true });
      }),
    );
    await expect(
      readDrafts(ORG, { source: 'poster', poster: poster() }, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(sent.bodies).toEqual([]);
  });

  it.each([
    [403, 'forbidden', 'Bu işlem için yetkiniz yok.'],
    [422, 'ingest.quick_import_images_off', 'Afiş okuma kapalı.'],
    [429, 'rate_limited', 'öneri sınırına ulaşıldı'],
    [503, 'unavailable', 'Şu anda öneri alamıyoruz.'],
  ] as const)('Go %i yanıtını gösterir', async (status, code, message) => {
    server.use(
      ...uploadHandlers(['clean']).handlers,
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null)),
      http.delete(`*/api/v1/files/${FILE_ID}`, () => new HttpResponse(null, { status: 204 })),
      problem('post', PATH, { status, code }, { headers: { 'Retry-After': '90' } }),
    );
    const user = setup();
    await user.click(button('Afişle doldur'));
    await user.upload(screen.getByLabelText('Afiş dosyası'), poster());
    await user.click(button('Öneri al'));
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    if (status === 422) {
      expect(screen.queryByLabelText('Afiş dosyası')).toBeNull();
      expect(screen.getByLabelText('Gönderi metnini yapıştır')).toBeTruthy();
    }
    if (status === 429) expect(button('Öneri al').getAttribute('aria-disabled')).toBe('true');
  });
});
