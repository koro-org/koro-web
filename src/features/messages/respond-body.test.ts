import { describe, expect, it } from 'vitest';

import type { NoticeDTO } from '@/lib/api/generated/model';
import { FormMessageError } from '@/lib/forms/problem-fields';

import { contactShareNotice, respondBody, respondFormSchema } from './respond-body';

const notice = {
  notice_version_id: '0192f0a4-7b1c-7d2e-8f3a-000000000009',
  kind: 'consent_text',
  purpose_code: 'contact_info_share',
  body_sha256: 'b'.repeat(64),
} as NoticeDTO;

describe('respondBody', () => {
  it('ret hiçbir şey paylaşmaz (kutu işaretli olsa da)', () => {
    expect(respondBody({ decision: 'declined', share_contact: true }, notice)).toEqual({
      decision: 'declined',
    });
  });

  it('kabul + paylaşım: gösterilen rıza metninin kanıtı', () => {
    expect(respondBody({ decision: 'accepted', share_contact: true }, notice)).toEqual({
      decision: 'accepted',
      share_contact: true,
      consent: {
        contact_info_share: {
          notice_version_id: notice.notice_version_id,
          text_sha256: notice.body_sha256,
        },
      },
    });
    expect(respondBody({ decision: 'accepted', share_contact: false }, notice)).toEqual({
      decision: 'accepted',
      share_contact: false,
    });
  });

  it('metin yoksa paylaşımlı kabul gönderilmez', () => {
    expect(() => respondBody({ decision: 'accepted', share_contact: true }, undefined)).toThrow(
      FormMessageError,
    );
  });

  it('karar seçilmeden geçmez; rıza metni amaçla bulunur', () => {
    expect(respondFormSchema.safeParse({ decision: '', share_contact: false }).success).toBe(false);
    expect(contactShareNotice([{ ...notice, purpose_code: 'marketing_email' }, notice])).toBe(
      notice,
    );
  });
});
