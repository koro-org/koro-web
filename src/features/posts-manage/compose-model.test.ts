import { describe, expect, it } from 'vitest';

import {
  COMPANY_CHANNELS,
  composeDefaults,
  composePostBody,
  composeSchema,
  composeTargetedBody,
  stepOfField,
} from './compose-model';

const parse = (overrides: Record<string, unknown>) =>
  composeSchema.parse({ ...composeDefaults('public'), ...overrides });

describe('Duyuru yaz sihirbazı modeli (WEB-114)', () => {
  it('varsayılan: fırsat çağrısı, ticari; kitle başlangıcı sayfanın verdiği', () => {
    expect(composeDefaults('targeted')).toMatchObject({
      kind: 'opportunity_call',
      commercial_flag: true,
      reach: 'targeted',
      segment_id: '',
      channels: [],
    });
  });

  it('hata alanının adımı: içerik 1, kitle 2, bildirim 3', () => {
    expect(stepOfField('title')).toBe(1);
    expect(stepOfField('opportunity.city')).toBe(1);
    expect(stepOfField('media.0.file')).toBe(1);
    expect(stepOfField('segment_id')).toBe(2);
    expect(stepOfField('channels')).toBe(3);
    expect(stepOfField('bilinmeyen')).toBe(3);
  });

  it('hedefli kitlede kayıtlı kitle zorunlu', () => {
    const result = composeSchema.safeParse({ ...composeDefaults('targeted'), kind: 'text' });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join('.'))).toEqual(['segment_id']);
  });

  it('herkese açık / takipçiler: createPost gövdesi, kanal yok sayılır', () => {
    const values = parse({
      kind: 'text',
      body_json: 'Merhaba',
      reach: 'followers',
      channels: ['push'],
    });
    expect(composePostBody(values)).toEqual({
      kind: 'text',
      body_json: expect.anything(),
      commercial_flag: true,
      audience_kind: 'followers',
      publish: true,
    });
  });

  it('hedefli: segment + seçilen kanallarla bildirim; kanal yoksa dağıtım yok', () => {
    const values = parse({
      kind: 'text',
      body_json: 'Merhaba',
      reach: 'targeted',
      segment_id: 'seg-1',
      channels: ['push', 'email'],
    });
    expect(composeTargetedBody(values)).toMatchObject({
      audience: { segment_id: 'seg-1' },
      dispatch: { channels: ['push', 'email'] },
      publish: true,
    });
    const silent = parse({ kind: 'text', body_json: 'x', reach: 'targeted', segment_id: 's' });
    expect(composeTargetedBody(silent)).not.toHaveProperty('dispatch');
  });

  it('ticari ileti: uygulama içi kanal yok', () => {
    expect(COMPANY_CHANNELS).not.toContain('in_app');
  });
});
