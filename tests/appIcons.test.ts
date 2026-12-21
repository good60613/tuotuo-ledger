import { describe, expect, it } from 'vitest';
import { APP_ICONS, appIconLabel, resolveAppIcon } from '../src/appIcons';
import { FACE, coinSrc } from '../src/coins';

describe('desktop icon picker', () => {
  it('keeps the existing default entry ID and handles an unknown saved id', () => {
    expect(resolveAppIcon()).toBe('original');
    expect(resolveAppIcon('unknown')).toBe('original');
    expect(appIconLabel()).toBe('木頭臉（預設）');
  });

  it('keeps smile and blue coin separate from the wooden default and moods', () => {
    expect(APP_ICONS.map((x) => x.id)).toEqual(['original', 'smile', 'blue', 'cry', 'happy', 'shock', 'cool', 'love', 'note']);
    expect(new Set(APP_ICONS.map((x) => x.src)).size).toBe(APP_ICONS.length);
    for (const key of ['smile', 'blue', 'cry']) expect(resolveAppIcon(key)).toBe(key);
    expect(FACE.default).toBe(coinSrc('original'));
  });
});
