import { getDatabase } from '../db/database';

const WAKE_ENABLED_KEY = 'voice_capture_wake_enabled';
const WAKE_WORD_KEY = 'voice_capture_wake_word';
export const DEFAULT_WAKE_WORD = '스탬프';
export const WAKE_WORD_MAX = 10;

export type WakeWordSetting = { enabled: boolean; word: string };

export async function getWakeWordSetting(): Promise<WakeWordSetting> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM app_settings WHERE key IN (?, ?)',
    WAKE_ENABLED_KEY,
    WAKE_WORD_KEY,
  );
  const map = new Map(rows.map((row) => [row.key, row.value]));
  return {
    enabled: map.get(WAKE_ENABLED_KEY) === 'true',
    word: map.get(WAKE_WORD_KEY) || DEFAULT_WAKE_WORD,
  };
}

export async function setWakeWordSetting(setting: WakeWordSetting): Promise<WakeWordSetting> {
  const word = setting.word.replace(/\s/g, '').slice(0, WAKE_WORD_MAX) || DEFAULT_WAKE_WORD;
  const db = await getDatabase();
  for (const [key, value] of [
    [WAKE_ENABLED_KEY, setting.enabled ? 'true' : 'false'],
    [WAKE_WORD_KEY, word],
  ]) {
    await db.runAsync(
      `INSERT INTO app_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      key,
      value,
    );
  }
  return { enabled: setting.enabled, word };
}
