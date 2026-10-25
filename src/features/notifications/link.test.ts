import { describe, expect, it } from 'vitest';

import { notificationHref } from './link';

const E = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
const R = '0192f0a4-1111-7000-8000-000000000001';

describe('notificationHref', () => {
  it.each([
    [`/events/${E}/registrations/${R}`, `/etkinliklerim/kayit/${R}`],
    ['/me/club-claims', '/uyeliklerim/kulup-talepleri'],
  ])('%s → %s', (path, href) => expect(notificationHref(path)).toBe(href));

  it.each([
    undefined,
    '',
    '/admin/club-claims/x',
    `/events/${E}/registrations/${R}/../../x`,
    '//evil.example',
    '/me/access-grants',
  ])('bilinmeyen ya da biçim dışı yol bağlantı olmaz: %s', (path) =>
    expect(notificationHref(path)).toBeUndefined(),
  );
});
