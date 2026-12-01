import type { Lang } from './content/types';

interface Settings {
  lang: Lang;
  subtitles: boolean;
  leftHanded: boolean;
  sound: boolean;
}

const KEY = 'mds.settings.v1';

function defaults(): Settings {
  const nav = typeof navigator !== 'undefined' ? navigator.language : 'en';
  return { lang: nav.toLowerCase().startsWith('it') ? 'it' : 'en', subtitles: true, leftHanded: false, sound: true };
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults(), ...JSON.parse(raw) };
  } catch {
    /* storage unavailable (private mode etc.) — fall back to defaults */
  }
  return defaults();
}

export const settings: Settings = load();

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
