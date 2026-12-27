import { describe, expect, it } from 'vitest';
import { imageLicenseUrl, imageNeedsCredit, imageNeedsTitle, isImageLicense } from '../src';

describe('Bildlizenzen', () => {
  it.each([
    ['PD', null, false],
    ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', false],
    ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', true],
    ['CC BY-SA 3.0 de', 'https://creativecommons.org/licenses/by-sa/3.0/de/', true],
    ['ODbL 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/', true],
  ])('%s ist erlaubt, mit Lizenztext und Nennung nach Lizenz', (license, url, credit) => {
    expect(isImageLicense(license)).toBe(true);
    expect(imageLicenseUrl(license)).toBe(url);
    expect(imageNeedsCredit(license)).toBe(credit);
  });

  it.each([
    ['PD', false],
    ['CC0 1.0', false],
    ['CC BY 4.0', false],
    ['CC BY-SA 4.0', false],
    ['CC BY 2.5', true],
    ['CC BY-SA 3.0 de', true],
    ['ODbL 1.0', true],
  ])('%s verlangt den Werktitel: %s', (license, title) => {
    expect(imageNeedsTitle(license)).toBe(title);
  });

  it.each(['CC BY-NC 4.0', 'CC BY-ND 4.0', 'CC BY-NC-SA 3.0', 'CC BY 5.0', 'GFDL', 'fair use', ''])('lehnt %j ab', (license) => {
    expect(isImageLicense(license)).toBe(false);
  });
});
