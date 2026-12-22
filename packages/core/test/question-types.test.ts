import { describe, expect, it } from 'vitest';
import { parseQuestionTypes } from '../src';

describe('Gemeldete Fragetypen', () => {
  it('nimmt ohne Angabe nur Text an', () => {
    expect(parseQuestionTypes(undefined)).toEqual(['text']);
    expect(parseQuestionTypes('')).toEqual(['text']);
  });

  it('liest die Liste sortiert und ohne Doppelte, Text gilt immer', () => {
    expect(parseQuestionTypes('zoom,image,zoom')).toEqual(['image', 'text', 'zoom']);
  });

  it('verwirft Ungültiges und begrenzt die Zahl', () => {
    expect(parseQuestionTypes('image, zoom,BILD,{a}')).toEqual(['image', 'text']);
    const many = Array.from({ length: 100 }, (_, i) => `t_${'a'.repeat((i % 25) + 1)}`).join(',');
    expect(parseQuestionTypes(many).length).toBeLessThanOrEqual(21);
  });
});
