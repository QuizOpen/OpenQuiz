import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ANDROID_PACKAGES } from '../../api/src/app-links';
import { handoverStep, nativeAppInstalled, type HandoverState } from '../src/lib/app-handover';

const state = (patch: Partial<HandoverState> = {}): HandoverState => ({
  byApp: false,
  keep: false,
  off: false,
  permission: 'granted',
  ...patch,
});

describe('Benachrichtigungen an die installierte App abgeben', () => {
  it('meldet Web-Push ab, sobald die App da ist', () => {
    expect(handoverStep(true, state())).toBe('pause');
  });

  it('gilt auch, wenn im Browser noch nie gefragt wurde', () => {
    expect(handoverStep(true, state({ permission: 'default' }))).toBe('pause');
  });

  it('lässt Web-Push an, wenn der Spieler ihn trotz App eingeschaltet hat', () => {
    expect(handoverStep(true, state({ keep: true }))).toBe('none');
  });

  it('meldet Web-Push wieder an, wenn die App deinstalliert wurde', () => {
    expect(handoverStep(false, state({ byApp: true }))).toBe('resume');
  });

  it('meldet nichts an, was der Spieler selbst ausgeschaltet hat', () => {
    expect(handoverStep(false, state({ byApp: true, off: true }))).toBe('clear');
  });

  it.each(['default', 'denied'] as const)('meldet ohne Erlaubnis nichts an (%s)', (permission) => {
    expect(handoverStep(false, state({ byApp: true, permission }))).toBe('clear');
  });

  it('tut ohne App nichts', () => {
    expect(handoverStep(false, state())).toBe('none');
  });

  it('ändert nichts, wenn die Abfrage nicht möglich ist', () => {
    expect(handoverStep(null, state())).toBe('none');
    expect(handoverStep(null, state({ byApp: true }))).toBe('pause');
  });
});

describe('App erkennen', () => {
  it('erkennt eine gemeldete Android-App', async () => {
    const nav = { getInstalledRelatedApps: async () => [{ platform: 'play' }] };
    expect(await nativeAppInstalled(nav)).toBe(true);
  });

  it('zählt eine installierte PWA nicht als App', async () => {
    const nav = { getInstalledRelatedApps: async () => [{ platform: 'webapp' }] };
    expect(await nativeAppInstalled(nav)).toBe(false);
  });

  it('weiß es nicht, wenn der Browser die Abfrage nicht kennt oder sie scheitert', async () => {
    expect(await nativeAppInstalled({})).toBeNull();
    expect(await nativeAppInstalled({ getInstalledRelatedApps: () => Promise.reject(new Error('nein')) })).toBeNull();
  });

  it('fragt im Web-Manifest nach beiden Varianten der App', () => {
    const manifest = JSON.parse(readFileSync(new URL('../static/manifest.webmanifest', import.meta.url), 'utf8'));
    expect(manifest.related_applications).toEqual(ANDROID_PACKAGES.map((id) => ({ platform: 'play', id })));
  });
});
