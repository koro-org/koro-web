import { describe, expect, it } from 'vitest';

import { skillName } from './skills';

describe('skillName', () => {
  const name = skillName(
    [{ skillId: 's1', name: 'Go programming' }],
    [
      { skill_id: 's1', name: 'Go programlama' },
      { skill_id: 's2', name: 'Veri analizi' },
      { skill_id: 's3', name: '' },
    ],
  );

  it('katalog (okurun dili) önce, sonra profildeki ad (BE-123), sonra kimlik', () => {
    expect(name('s1')).toBe('Go programming');
    expect(name('s2')).toBe('Veri analizi');
    expect(name('s3')).toBe('s3');
    expect(name('yok')).toBe('yok');
  });
});
