// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AUDIT_RESOURCE_TYPES } from '@/lib/api/generated/audit-resource-types';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { ResourceName } from './resource-name';

describe('ilgili kaydın adı (WEB-215)', () => {
  it('sözleşmedeki her türün iki dilde adı var; fazlası yok', () => {
    const types = [...AUDIT_RESOURCE_TYPES].sort();
    for (const names of [tr.audit.resources, en.audit.resources]) {
      expect(Object.keys(names).sort()).toEqual(types);
      const values = Object.values(names);
      expect(values.filter((name, i) => !name.trim() || values.indexOf(name) !== i)).toEqual([]);
    }
  });

  it('okunur ad; kod yalnız istenince, soluk', () => {
    const { container, unmount } = renderWithProviders(<ResourceName type="org_member" />, {
      locale: 'en',
    });
    expect(container.textContent).toBe('Membership');
    unmount();
    renderWithProviders(<ResourceName type="org_member" withCode />);
    expect(screen.getByText('Üyelik')).toBeTruthy();
    const code = document.querySelector('code')!;
    expect(code.textContent).toBe('org_member');
    expect(code.className).toContain('text-muted-foreground');
  });

  it('sözlükte olmayan tür ham hâliyle, bir kez görünür', () => {
    const { container } = renderWithProviders(<ResourceName type="future_thing" withCode />);
    expect(container.textContent).toBe('future_thing');
    expect(container.querySelectorAll('code')).toHaveLength(1);
  });
});
