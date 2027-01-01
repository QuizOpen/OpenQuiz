import { describe, expect, it } from 'vitest';
import { bump, fromDescribe, levelFromLabels, versionProperties } from '../version.ts';

describe('bump', () => {
  it('beginnt ohne bisherige Version bei 1.1.0', () => {
    expect(bump(null, 'patch')).toBe('1.1.0');
    expect(bump(null, 'major')).toBe('1.1.0');
  });
  it('erhöht die gewählte Stelle und setzt die kleineren zurück', () => {
    expect(bump('1.2.3', 'patch')).toBe('1.2.4');
    expect(bump('1.2.3', 'minor')).toBe('1.3.0');
    expect(bump('1.2.3', 'major')).toBe('2.0.0');
  });
  it('weist Unsinn zurück', () => {
    expect(() => bump('1.2', 'patch')).toThrow();
  });
});

describe('versionProperties', () => {
  it('nennt Version und versionCode', () => {
    expect(versionProperties('1.38.0')).toBe('versionName=1.38.0\nversionCode=13800\n');
    expect(versionProperties('2.0.7')).toBe('versionName=2.0.7\nversionCode=20007\n');
  });
  it('weist Versionen zurück, die die Reihenfolge brechen', () => {
    expect(() => versionProperties('1.100.0')).toThrow();
    expect(() => versionProperties('1.2.3+4.gabc1234')).toThrow();
  });
});

describe('levelFromLabels', () => {
  it('nimmt ohne passendes Label patch', () => {
    expect(levelFromLabels([])).toBe('patch');
    expect(levelFromLabels(['bug', 'documentation'])).toBe('patch');
  });
  it('nimmt die höchste Stufe', () => {
    expect(levelFromLabels(['enhancement'])).toBe('minor');
    expect(levelFromLabels(['enhancement', 'breaking', 'bug'])).toBe('major');
  });
});

describe('fromDescribe', () => {
  it('zeigt auf dem Tag nur die Version', () => {
    expect(fromDescribe('v0.3.1-0-gabc1234')).toBe('0.3.1');
  });
  it('hängt den Abstand zum Tag an', () => {
    expect(fromDescribe('v0.3.1-4-gabc1234\n')).toBe('0.3.1+4.gabc1234');
  });
  it('markiert ungesicherte Änderungen, auch direkt auf dem Tag', () => {
    expect(fromDescribe('v0.3.1-0-gabc1234-dirty')).toBe('0.3.1+0.gabc1234.dirty');
  });
  it('fällt ohne Tag auf 0.0.0 zurück', () => {
    expect(fromDescribe('')).toBe('0.0.0');
  });
});
