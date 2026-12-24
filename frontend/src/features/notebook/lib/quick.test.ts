import { describe, expect, it } from 'vitest';
import { parseQuick } from './quick';

const TUE = '2026-12-22';

describe('parseQuick', () => {
  it('reads the day at the start or at the end, in Spanish and English', () => {
    expect(parseQuick('mañana revisar RAD-171', TUE)).toEqual({
      text: 'Revisar RAD-171',
      due_date: '2026-12-23',
      links: [],
    });
    expect(parseQuick('call Mónica on Friday', TUE).due_date).toBe('2026-12-25');
    expect(parseQuick('para el lunes: subir el binario', TUE)).toMatchObject({
      text: 'Subir el binario',
      due_date: '2026-12-28',
    });
    expect(parseQuick('martes revisar', TUE).due_date).toBe('2026-12-29');
  });

  it('keeps a day inside the sentence, or alone, as text', () => {
    expect(parseQuick('Repasar la mañana del release', TUE)).toMatchObject({
      text: 'Repasar la mañana del release',
      due_date: null,
    });
    expect(parseQuick('mañana', TUE)).toMatchObject({ text: 'Mañana', due_date: null });
  });

  it('takes the links out, and names the entry by its link when there is nothing else', () => {
    expect(parseQuick('ver la charla https://example.com/charla, hoy', TUE)).toEqual({
      text: 'Ver la charla',
      due_date: TUE,
      links: ['https://example.com/charla'],
    });
    expect(parseQuick('https://example.com/a', TUE).text).toBe('https://example.com/a');
  });
});
