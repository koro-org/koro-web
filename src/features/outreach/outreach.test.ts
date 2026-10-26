import { describe, expect, it } from 'vitest';

import { DISPATCH_CHANNELS, dispatchChannels } from './channels';
import {
  audienceEstimate,
  clubMembersDefinition,
  dispatchCount,
  failureReasonKey,
  isClubMembers,
} from './estimate';

const ORG = '0190a000-0000-7000-8000-00000000c001';
const has = (key: string) => key === 'errors.outreach.audience_too_small';

describe('kitle tahmini (Seviye 0)', () => {
  it('10’un altında sayı yok; üstünde Go’nun yuvarlanmış sayısı olduğu gibi', () => {
    expect(audienceEstimate({ below_threshold: true, count: null })).toEqual({
      key: 'belowThreshold',
    });
    expect(audienceEstimate({ below_threshold: false, count: null })).toEqual({
      key: 'belowThreshold',
    });
    expect(audienceEstimate({ below_threshold: false, count: 150 })).toEqual({
      key: 'atLeast',
      count: 150,
    });
    expect(audienceEstimate(undefined)).toEqual({ key: 'unknown' });
    expect(dispatchCount(null)).toEqual({ key: 'unknown' });
    expect(dispatchCount(40)).toEqual({ key: 'atLeast', count: 40 });
  });

  it('kulübün kitlesi yalnız kendi üyeleri', () => {
    const def = clubMembersDefinition(ORG);
    expect(def).toEqual({ club: [ORG] });
    expect(isClubMembers(def, ORG)).toBe(true);
    expect(isClubMembers({ club: [ORG], year: [1] }, ORG)).toBe(false);
    expect(isClubMembers({ uni: ['u'] }, ORG)).toBe(false);
  });
});

describe('dağıtım', () => {
  it('ticari bildirim uygulama içine gitmez', () => {
    expect(DISPATCH_CHANNELS).toEqual(['push', 'email', 'in_app']);
    expect(dispatchChannels(true)).toEqual(['push', 'email']);
    expect(dispatchChannels(false)).toEqual(DISPATCH_CHANNELS);
  });

  it('gönderilmeme nedeni: katalog kodu çevirisi, koşu nedeni kendi metni, bilinmeyen genel', () => {
    expect(failureReasonKey('outreach.audience_too_small', has)).toBe(
      'errors.outreach.audience_too_small',
    );
    expect(failureReasonKey('outreach.post_gone', has)).toBe('outreach.failureReasons.postGone');
    expect(failureReasonKey('notify.something_new', has)).toBe('outreach.failureReasons.unknown');
    expect(failureReasonKey(undefined, has)).toBeUndefined();
  });
});
