import { describe, expect, it } from 'vitest';

import { etagOf, ifMatchHeaders, isPreconditionFailed } from './etag';
import { ApiError } from './http';

describe('ETag / If-Match', () => {
  it('yanıtın ETag’i opak taşınır', () => {
    expect(etagOf({ headers: new Headers({ ETag: 'W/"v7"' }) })).toBe('W/"v7"');
    expect(etagOf({ headers: new Headers() })).toBeUndefined();
    expect(etagOf(null)).toBeUndefined();
  });

  it('If-Match yalnız ETag varsa', () => {
    expect(ifMatchHeaders('"v1"')).toEqual({ 'If-Match': '"v1"' });
    expect(ifMatchHeaders(undefined)).toEqual({});
  });

  it('412 bayat formdur; 428 değil', () => {
    expect(isPreconditionFailed(new ApiError(412, { code: 'precondition_failed' }))).toBe(true);
    expect(isPreconditionFailed(new ApiError(428, { code: 'precondition_required' }))).toBe(false);
    expect(isPreconditionFailed(new Error('x'))).toBe(false);
  });
});
