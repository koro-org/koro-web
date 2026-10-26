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
                  field_key: 'saglik',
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

    await user.selectOptions(screen.getByLabelText('Yeni alan türü'), 'long_text');
    await user.click(screen.getByRole('button', { name: 'Alan ekle' }));
    const third = screen.getByRole('group', { name: /Alan 3: long_text_1/ });
    await user.type(within(third).getByLabelText('Alan 3 · Etiket (Türkçe)'), 'Sağlık durumun');
    await user.clear(within(third).getByLabelText('Alan 3 · Anahtar'));
    await user.type(within(third).getByLabelText('Alan 3 · Anahtar'), 'saglik');
    await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));

    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.ifMatch).toBe('"d1"');
    expect(seen[0]!.body.draft_schema.fields).toEqual([
      schema.fields[0],
      UNKNOWN,
      { key: 'saglik', type: 'long_text', required: false, label: { tr: 'Sağlık durumun' } },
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
    await user.type(screen.getByLabelText('Alan 1 · Etiket (İngilizce)'), 'Size');
    expect(screen.getByText(/Kaydedilmemiş değişiklikler var/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Yayımla' })).toBeNull();
    await user.clear(screen.getByLabelText('Alan 1 · Etiket (İngilizce)'));
    await user.type(screen.getByLabelText('Gerekçe'), 'Beden için kimlik değil, sadece ölçü.');
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    await vi.waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ lint_override_reason: 'Beden için kimlik değil, sadece ölçü.' });
    expect(navigationMock.router.refresh).toHaveBeenCalled();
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
    expect(within(summary).getByRole('link', { name: /Alan 1 · Etiket \(Türkçe\)/ })).toBeTruthy();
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
    expect(screen.queryByLabelText('Alan 1 · Anahtar')).toBeNull();
    expect(screen.getByText(/yayımlandı, değişmez/)).toBeTruthy();
    unmount();
    renderWithProviders(<FormBuilder eventId={EVENT} draft={draft()} published={null} locked />);
    expect(screen.getByText(/formu değiştirilemez/)).toBeTruthy();
  });
});
