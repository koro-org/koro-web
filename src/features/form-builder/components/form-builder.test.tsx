// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EventFormDraftDTO, FormSchema } from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { FormBuilder } from './form-builder';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const EVENT = '0190a000-0000-7000-8000-00000000e001';
const UNKNOWN = { key: 'face', type: 'face_scan', required: false, label: { tr: 'Yüz' }, magic: 1 };
const schema = {
  schema_version: 1,
  fields: [
    {
      key: 'tshirt',
      type: 'single_select',
      required: true,
      label: { tr: 'Beden' },
      options: [{ value: 's', label: { tr: 'S' } }],
    },
    UNKNOWN,
  ],
} as unknown as FormSchema;

const draft = (over: Partial<EventFormDraftDTO> = {}): EventFormDraftDTO => ({
  draft_schema: schema,
  lint_report: { blocked: [], warn_special: [], review_identifier: [] },
  updated_at: '2026-10-25T10:00:00Z',
  ...over,
});

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('FormBuilder', () => {
  it('taslağı If-Match ile kaydeder; bilinmeyen tür olduğu gibi gider; yeni alan eklenir; lint gösterilir', async () => {
    const seen: { ifMatch: string | null; body: { draft_schema: FormSchema } }[] = [];
    server.use(
      http.put('*/api/v1/events/:eventId/form/draft', async ({ request }) => {
        const body = (await request.json()) as { draft_schema: FormSchema };
        seen.push({ ifMatch: request.headers.get('if-match'), body });
        return HttpResponse.json(
          draft({
            draft_schema: body.draft_schema,
            lint_report: {
              blocked: [],
              warn_special: [
                {
                  field_key: 'long_text_1',
                  rule_id: '0190a000-0000-7000-8000-000000000001',
                  description_tr: 'Sağlık verisi',
                },
              ],
              review_identifier: [],
            },
          }),
          { headers: { ETag: '"d2"' } },
        );
      }),
    );
    renderWithProviders(
      <FormBuilder eventId={EVENT} draft={draft()} published={null} etag={'"d1"'} locked={false} />,
    );
    const user = userEvent.setup();
    expect(screen.getByText(/face_scan.*olduğu gibi korunur/)).toBeTruthy();

    await user.selectOptions(screen.getByLabelText('Yeni soru türü'), 'long_text');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Soru ekle' }));
    await user.keyboard('{Enter}');
    const third = screen.getByRole('group', { name: /3\. soru · Uzun metin/ });
    const question = within(third).getByLabelText('3. soru · Soru metni');
    expect(document.activeElement).toBe(question);
    expect(screen.queryByText(/long_text_1/)).toBeNull();
    await user.keyboard('Sağlık durumun');
    await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));

    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.ifMatch).toBe('"d1"');
    expect(seen[0]!.body.draft_schema.fields).toEqual([
      schema.fields[0],
      UNKNOWN,
      { key: 'long_text_1', type: 'long_text', required: false, label: { tr: 'Sağlık durumun' } },
    ]);
    expect(await screen.findByText(/Sağlık verisi/)).toBeTruthy();
    // Özel nitelikli alan: yayın gerekçe ister.
    expect(screen.getByLabelText('Gerekçe')).toBeTruthy();
  });

  it('kaydedilmemiş değişiklik varken yayın kapalı; yayın gerekçeyle gider', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post('*/api/v1/events/:eventId/form/versions', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(
          {
            form_version_id: '0190a000-0000-7000-8000-000000000f01',
            has_sensitive_fields: true,
            lint_report: { blocked: [], warn_special: [], review_identifier: [] },
            published_at: '2026-10-25T10:00:00Z',
            version_no: 2,
          },
          { status: 201 },
        );
      }),
    );
    renderWithProviders(
      <FormBuilder
        eventId={EVENT}
        draft={draft({
          current_version_no: 1,
          lint_report: {
            blocked: [],
            warn_special: [],
            review_identifier: [
              {
                field_key: 'tshirt',
                rule_id: '0190a000-0000-7000-8000-000000000002',
                description_tr: 'Kimlik',
              },
            ],
          },
        })}
        published={null}
        etag={'"d1"'}
        locked={false}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByText('Yayımlanmış sürüm: 1')).toBeTruthy();
    await user.click(screen.getByText('1. soru için İngilizce ekle'));
    await user.type(screen.getByLabelText('1. soru · İngilizce soru metni'), 'Size');
    expect(screen.getByText(/Kaydedilmemiş değişiklikler var/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Yayımla' })).toBeNull();
    await user.clear(screen.getByLabelText('1. soru · İngilizce soru metni'));
    await user.type(screen.getByLabelText('Gerekçe'), 'Beden için kimlik değil, sadece ölçü.');
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    await vi.waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ lint_override_reason: 'Beden için kimlik değil, sadece ölçü.' });
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('yayımlanmış seçeneği gizler, yeni seçenek metnine odaklanır ve değerleri korur', async () => {
    const seen: FormSchema[] = [];
    server.use(
      http.put('*/api/v1/events/:eventId/form/draft', async ({ request }) => {
        const body = (await request.json()) as { draft_schema: FormSchema };
        seen.push(body.draft_schema);
        return HttpResponse.json(draft({ draft_schema: body.draft_schema }), {
          headers: { ETag: '"d2"' },
        });
      }),
    );
    renderWithProviders(
      <FormBuilder
        eventId={EVENT}
        draft={draft()}
        published={schema}
        etag={'"d1"'}
        locked={false}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('checkbox', { name: /Yeni kayıtlarda gizle/ }));
    await user.click(screen.getByRole('button', { name: 'Seçenek ekle' }));
    expect(document.activeElement).toBe(
      screen.getByLabelText('1. soru, 2. seçenek · Seçenek metni'),
    );
    await user.keyboard('M');
    await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.fields[0]!.options).toEqual([
      { value: 's', label: { tr: 'S' }, deleted: true },
      { value: 'secenek-1', label: { tr: 'M' } },
    ]);
  });

  it('Go alan hatası ilgili girdiye bağlanır', async () => {
    server.use(
      problem('put', '/api/v1/events/:eventId/form/draft', {
        status: 422,
        code: 'validation_failed',
        errors: [{ location: 'body.draft_schema.fields[0].label.tr', message: 'too long' }],
      }),
    );
    renderWithProviders(
      <FormBuilder eventId={EVENT} draft={draft()} published={null} etag={'"d1"'} locked={false} />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    const summary = await screen.findByRole('alert');
    expect(within(summary).getByRole('link', { name: /1\. soru · Soru metni/ })).toBeTruthy();
  });

  it('yayımlanmış alanın anahtarı kilitli; kapalı etkinlikte form değişmez', () => {
    const { unmount } = renderWithProviders(
      <FormBuilder
        eventId={EVENT}
        draft={draft()}
        published={schema}
        etag={'"d1"'}
        locked={false}
      />,
    );
    expect(screen.queryByLabelText(/Anahtar/)).toBeNull();
    expect(screen.queryByText(/tshirt/)).toBeNull();
    expect(screen.getAllByText(/Yayımlanmış seçenekleri/)).toHaveLength(1);
    unmount();
    renderWithProviders(<FormBuilder eventId={EVENT} draft={draft()} published={null} locked />);
    expect(screen.getByText(/formu değiştirilemez/)).toBeTruthy();
  });
});
