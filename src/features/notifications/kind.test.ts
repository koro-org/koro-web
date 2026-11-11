import { describe, expect, it } from 'vitest';

import { isSecurityNotification } from './kind';

describe('isSecurityNotification', () => {
  it('yalnız identity.security_ önekli türler (BE-205)', () => {
    expect(isSecurityNotification('identity.security_password_changed')).toBe(true);
    expect(isSecurityNotification('identity.security_new_login')).toBe(true);
    expect(isSecurityNotification('identity.email_verified')).toBe(false);
    expect(isSecurityNotification('events.registration_confirmed')).toBe(false);
    expect(isSecurityNotification('x.identity.security_y')).toBe(false);
  });
});
