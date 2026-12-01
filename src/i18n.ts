import { strings } from './content/registry';
import type { Lang } from './content/types';
import { settings } from './settings';

/** Translate a key into the current language. `{name}` placeholders are filled from vars. */
export function t(key: string, vars: Record<string, string | number> = {}, lang: Lang = settings.lang): string {
  const raw = strings[lang]?.[key] ?? strings.en?.[key];
  if (raw === undefined) {
    console.warn(`[i18n] missing key: ${key}`);
    return key;
  }
  return raw.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}

/** The same line in the other language, or null when subtitles are off. */
export function sub(key: string, vars: Record<string, string | number> = {}): string | null {
  if (!settings.subtitles) return null;
  return t(key, vars, settings.lang === 'it' ? 'en' : 'it');
}
