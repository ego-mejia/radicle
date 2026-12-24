import { beforeAll, describe, expect, it } from 'vitest';
import i18n from '../../../i18n';
import { departmentOf, roleOf } from './role';

const rayo = { builtin: true, handle: 'rayo', role: 'Estimation', department: 'Planning' };

describe('the role of an agent', () => {
  beforeAll(() => i18n.changeLanguage('es'));

  it("is in the app's language when it comes with Radicle", () => {
    expect([roleOf(i18n.t, rayo), departmentOf(i18n.t, rayo)]).toEqual([
      'Estimación',
      'Planeación',
    ]);
  });

  it('stays as someone wrote it', () => {
    expect(roleOf(i18n.t, { ...rayo, role: 'Tiempos' })).toBe('Tiempos');
    expect(roleOf(i18n.t, { ...rayo, builtin: false })).toBe('Estimation');
    expect(roleOf(i18n.t, { ...rayo, handle: 'bolt' })).toBe('Estimation');
  });
});
