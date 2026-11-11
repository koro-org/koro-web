import { describe, expect, it } from 'vitest';

import { FAILURE_REASONS } from '@/lib/api/generated/contract-rules';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';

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
  it('10’un altında sayı yok; üstünde Go’nun sayısı olduğu gibi, "yaklaşık" (BE-203 sapma); dağıtım "en az"', () => {
    expect(audienceEstimate({ below_threshold: true, count: null })).toEqual({
      key: 'belowThreshold',
    });
    expect(audienceEstimate({ below_threshold: false, count: null })).toEqual({
      key: 'belowThreshold',
    });
    expect(audienceEstimate({ below_threshold: false, count: 150 })).toEqual({
      key: 'approx',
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
    expect(isClubMembers({ club: [ORG], event: ['e'] }, ORG)).toBe(false);
    expect(isClubMembers({ club: [ORG], club_category: ['technology'] }, ORG)).toBe(false);
  });
});

describe('dağıtım', () => {
  it('ticari bildirim uygulama içine gitmez', () => {
    expect(DISPATCH_CHANNELS).toEqual(['push', 'email', 'in_app']);
    expect(dispatchChannels(true)).toEqual(['push', 'email']);
    expect(dispatchChannels(false)).toEqual(DISPATCH_CHANNELS);
  });

  it('gönderilmeme nedeni: katalog kodu çevirisi, bilinmeyen genel', () => {
    expect(failureReasonKey('outreach.audience_too_small', has)).toBe(
      'errors.outreach.audience_too_small',
    );
    expect(failureReasonKey('outreach.post_gone', has)).toBe('outreach.failureReasons.unknown');
    expect(failureReasonKey('notify.something_new', () => true)).toBe(
      'outreach.failureReasons.unknown',
    );
    expect(failureReasonKey(undefined, has)).toBeUndefined();
  });
});

describe('sözleşmenin dağıtım nedenleri (x-koro-failure-reasons)', () => {
  const lookup = (messages: unknown, key: string) =>
    key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        messages,
      );

  it.each(FAILURE_REASONS)('%s: tr ve en çevirisi var', (code) => {
    for (const messages of [tr, en]) {
      const has = (key: string) => typeof lookup(messages, key) === 'string';
      expect(failureReasonKey(code, has)).toBe(`errors.${code}`);
    }
  });
});
