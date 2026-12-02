/**
 * Storage Module: Manages localStorage persistence, schema migration,
 * streaks, and JSON Import/Export.
 * System: LearnGRE Zero-Friction Desktop-Web App
 */

import { APP_CONFIG } from './config.js';
import { SRS_CONFIG } from './srs.js';

const storageConfig = APP_CONFIG.storage || {};
const generationConfig = APP_CONFIG.generation || {};
const uiConfig = APP_CONFIG.ui || {};
const audioDefaults = uiConfig.audio_defaults || {};
const sessionConfig = APP_CONFIG.session || {};

export const STORAGE_KEY = storageConfig.storage_key;
export const SCHEMA_VERSION = storageConfig.schema_version;
export const BACKUP_INTERVAL_MS = (storageConfig.backup_interval_days ?? 0) * 24 * 60 * 60 * 1000;

/**
 * Builds default UI preferences from scripts/config.json.
 */
function createDefaultUiPrefs() {
  const defaultModes = sessionConfig.question_modes_default || {};
  return {
    sidebar_width: uiConfig.sidebar_default_width,
    study_mode: uiConfig.default_study_mode,
    theme: uiConfig.default_theme,
    auto_audio: audioDefaults.auto_audio,
    audio_volume: audioDefaults.volume,
    audio_rate: audioDefaults.rate,
    audio_pitch: audioDefaults.pitch,
    preferred_voice_name: audioDefaults.preferred_voice_name ?? '',
    question_modes: {
      flash_recall: defaultModes.flash_recall !== false,
      reverse_flash_recall: defaultModes.reverse_flash_recall !== false,
      text_completion: defaultModes.text_completion !== false,
      speed_match: defaultModes.speed_match !== false,
    },
  };
}

/**
 * Returns today's date formatted as YYYY-MM-DD.
 */
export function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Creates default state conforming to SPEC.md section 3.3.
 */
export function createDefaultState() {
  const today = getTodayDateString();
  const defaultGroup = generationConfig.default_group;
  return {
    version: SCHEMA_VERSION,
    last_backup: new Date().toISOString(),
    progression: {
      current_group: defaultGroup,
      unlocked_groups: [defaultGroup],
      daily_streak: 1,
      last_active_date: today,
      today_sessions_count: 0,
      today_sessions_date: today,
    },
    ui_prefs: createDefaultUiPrefs(),
    words: {},
    activity: {},
  };
}

/**
 * Loads and validates progress data from localStorage, calculating streaks.
 */
export function loadProgressData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const freshState = createDefaultState();
      saveProgressData(freshState);
      return freshState;
    }

    const data = JSON.parse(raw);
    if (!data.version || data.version !== SCHEMA_VERSION) {
      // Migrate or re-initialize if version mismatch
      const migratedState = {
        ...createDefaultState(),
        ...data,
        version: SCHEMA_VERSION,
      };
      if (!migratedState.activity) {
        migratedState.activity = {};
      }
      saveProgressData(migratedState);
      return migratedState;
    }

    const defaultPrefs = createDefaultUiPrefs();
    if (!data.ui_prefs || typeof data.ui_prefs !== 'object') {
      data.ui_prefs = defaultPrefs;
    } else {
      if (data.ui_prefs.sidebar_width === undefined) {
        data.ui_prefs.sidebar_width = defaultPrefs.sidebar_width;
      }
      if (data.ui_prefs.study_mode === undefined) {
        data.ui_prefs.study_mode = defaultPrefs.study_mode;
      }
      if (data.ui_prefs.theme === undefined) {
        data.ui_prefs.theme = defaultPrefs.theme;
      }
      if (data.ui_prefs.auto_audio === undefined) {
        data.ui_prefs.auto_audio = defaultPrefs.auto_audio;
      }
      if (data.ui_prefs.audio_volume === undefined) {
        data.ui_prefs.audio_volume = defaultPrefs.audio_volume;
      }
      if (data.ui_prefs.audio_rate === undefined) {
        data.ui_prefs.audio_rate = defaultPrefs.audio_rate;
      }
      if (data.ui_prefs.audio_pitch === undefined) {
        data.ui_prefs.audio_pitch = defaultPrefs.audio_pitch;
      }
      if (data.ui_prefs.preferred_voice_name === undefined) {
        data.ui_prefs.preferred_voice_name = defaultPrefs.preferred_voice_name;
      }
      if (!data.ui_prefs.question_modes || typeof data.ui_prefs.question_modes !== 'object') {
        data.ui_prefs.question_modes = defaultPrefs.question_modes;
      } else {
        for (const modeKey of Object.keys(defaultPrefs.question_modes)) {
          if (data.ui_prefs.question_modes[modeKey] === undefined) {
            data.ui_prefs.question_modes[modeKey] = defaultPrefs.question_modes[modeKey];
          }
        }
      }
    }

    if (!data.activity || typeof data.activity !== 'object') {
      data.activity = {};
    }

    // Daily streak management
    const today = getTodayDateString();
    const lastActive = data.progression.last_active_date;
    if (lastActive && lastActive !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

      if (lastActive === yesterdayStr) {
        data.progression.daily_streak = (data.progression.daily_streak || 0) + 1;
      } else {
        data.progression.daily_streak = 1;
      }
      data.progression.last_active_date = today;
      saveProgressData(data);
    }

    // Ensure today_sessions fields are initialized and reset on new day
    if (!data.progression.today_sessions_date || data.progression.today_sessions_date !== today) {
      data.progression.today_sessions_count = 0;
      data.progression.today_sessions_date = today;
      saveProgressData(data);
    }

    return data;
  } catch (error) {
    console.error('Failed to parse progress data from storage:', error);
    const freshState = createDefaultState();
    saveProgressData(freshState);
    return freshState;
  }
}

/**
 * Records an activity count for a given date (defaults to today).
 */
export function recordDailyActivity(storageData, count = 1, targetDate = null) {
  if (!storageData) return;
  if (!storageData.activity) {
    storageData.activity = {};
  }
  const dateKey = targetDate || getTodayDateString();
  storageData.activity[dateKey] = (storageData.activity[dateKey] || 0) + count;
  saveProgressData(storageData);
}

/**
 * Records completion of a study session today and returns current count.
 */
export function recordCompletedSession(storageData) {
  const today = getTodayDateString();
  if (!storageData.progression.today_sessions_date || storageData.progression.today_sessions_date !== today) {
    storageData.progression.today_sessions_count = 1;
    storageData.progression.today_sessions_date = today;
  } else {
    storageData.progression.today_sessions_count = (storageData.progression.today_sessions_count || 0) + 1;
  }
  recordDailyActivity(storageData, 1, today);
  saveProgressData(storageData);
  return storageData.progression.today_sessions_count;
}

let pendingSaveData = null;
let pendingSaveTimerId = null;

/**
 * Flushes any deferred progress save immediately to localStorage.
 */
export function flushPendingSave() {
  if (pendingSaveTimerId !== null) {
    clearTimeout(pendingSaveTimerId);
    pendingSaveTimerId = null;
  }
  if (pendingSaveData) {
    const dataToWrite = pendingSaveData;
    pendingSaveData = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToWrite));
    } catch (error) {
      console.error('Failed to save progress to localStorage:', error);
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPendingSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushPendingSave();
    }
  });
}

/**
 * Saves state directly into localStorage (clearing any pending deferred write).
 */
export function saveProgressData(data) {
  if (pendingSaveTimerId !== null) {
    clearTimeout(pendingSaveTimerId);
    pendingSaveTimerId = null;
  }
  pendingSaveData = null;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error('Failed to save progress to localStorage:', error);
  }
}

/**
 * Schedules a non-blocking localStorage save after the current UI frame paints,
 * preventing JSON serialization from causing click/drag jank on weak CPUs.
 */
export function scheduleSaveProgressData(data, delayMs = 0) {
  pendingSaveData = data;
  if (pendingSaveTimerId !== null) {
    clearTimeout(pendingSaveTimerId);
  }
  pendingSaveTimerId = setTimeout(() => {
    flushPendingSave();
  }, delayMs);
}

/**
 * Ensures word record exists in words dictionary.
 */
export function ensureWordRecord(data, wordId) {
  if (!data.words[wordId]) {
    data.words[wordId] = {
      level: 0,
      status: 'unseen', // 'unseen' | 'learning' | 'reviewing' | 'mastered'
      next_review: null,
      avg_response_ms: 0,
      consecutive_correct: 0,
      mistake_count: 0,
      flagged_error: false,
    };
  }
  return data.words[wordId];
}

/**
 * Checks if 3-day backup reminder is due.
 */
export function isBackupDue(lastBackupIso) {
  if (!lastBackupIso) return true;
  const lastTime = Date.parse(lastBackupIso);
  if (isNaN(lastTime)) return true;
  return Date.now() - lastTime > BACKUP_INTERVAL_MS;
}

/**
 * Exports progress data as a downloadable JSON file.
 */
export function exportProgressJson(data) {
  data.last_backup = new Date().toISOString();
  saveProgressData(data);

  const jsonString = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const dateStr = getTodayDateString();

  anchor.href = url;
  anchor.download = `LearnGRE_Progress_Backup_${dateStr}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Encodes progress data to a compact base64-encoded gzip string.
 * Data -> JSON -> Gzip (CompressionStream) -> Base64
 */
export async function encodeProgressCode(data) {
  data.last_backup = new Date().toISOString();
  saveProgressData(data);

  const jsonString = JSON.stringify(data);
  const stream = new Blob([jsonString]).stream().pipeThrough(new CompressionStream('gzip'));
  const compressedBuffer = await new Response(stream).arrayBuffer();
  const bytes = new Uint8Array(compressedBuffer);

  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

/**
 * Decodes progress data from a base64-encoded gzip string.
 * Base64 -> Gzip bytes -> Decompress (DecompressionStream) -> JSON -> Data
 */
export async function decodeProgressCode(base64Code) {
  try {
    const cleanCode = (base64Code || '').trim();
    if (!cleanCode) {
      throw new Error('Mã chia sẻ không được để trống.');
    }
    const binary = atob(cleanCode);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const decompressedText = await new Response(stream).text();
    const parsed = JSON.parse(decompressedText);
    if (!parsed || typeof parsed !== 'object' || !parsed.words) {
      throw new Error('Dữ liệu không đúng định dạng: thiếu danh sách từ.');
    }
    parsed.version = SCHEMA_VERSION;
    parsed.last_backup = new Date().toISOString();
    saveProgressData(parsed);
    return { success: true, data: parsed };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Imports progress data from JSON file content.
 */
export function importProgressJson(jsonString) {
  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object' || !parsed.words) {
      throw new Error('Invalid JSON format: missing words property.');
    }
    parsed.version = SCHEMA_VERSION;
    parsed.last_backup = new Date().toISOString();
    saveProgressData(parsed);
    return { success: true, data: parsed };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Returns all word items from vocabList that are currently due for SRS review across all groups,
 * including words arriving within the lookahead window (default: 15 minutes).
 */
export function getDueWordsAcrossAllGroups(vocabList, storageData, lookaheadMs = SRS_CONFIG.due_lookahead_ms) {
  const cutoff = Date.now() + (lookaheadMs || 0);
  if (!storageData || !storageData.words || !Array.isArray(vocabList)) return [];
  return vocabList.filter((word) => {
    const record = storageData.words[word.id];
    if (!record || !record.level || record.level <= 0 || !record.next_review) return false;
    const reviewTime = Date.parse(record.next_review);
    return !isNaN(reviewTime) && reviewTime <= cutoff;
  });
}

/**
 * Counts total words due for SRS review across all groups within the lookahead window (default: 15 minutes).
 */
export function countDueWords(storageData, lookaheadMs = SRS_CONFIG.due_lookahead_ms) {
  const cutoff = Date.now() + (lookaheadMs || 0);
  let count = 0;
  if (!storageData || !storageData.words) return 0;
  for (const wordId of Object.keys(storageData.words)) {
    const record = storageData.words[wordId];
    if (record && record.level > 0 && record.next_review) {
      const reviewTime = Date.parse(record.next_review);
      if (!isNaN(reviewTime) && reviewTime <= cutoff) {
        count++;
      }
    }
  }
  return count;
}

/**
 * Returns a concise human-readable summary of active question modes.
 * @param {Object} questionModes
 * @returns {string}
 */
export function getQuestionModesSummary(questionModes) {
  if (!questionModes) return 'Mặc định (Tất cả)';
  const flash = questionModes.flash_recall !== false;
  const rev = questionModes.reverse_flash_recall !== false;
  const tc = questionModes.text_completion !== false;
  const speed = questionModes.speed_match !== false;

  const count = [flash, rev, tc, speed].filter(Boolean).length;
  if (flash && rev && tc && speed) return 'Tất cả (4/4)';
  if (flash && rev && tc && !speed) return '3 dạng trắc nghiệm';
  if (flash && !rev && !tc) return speed ? 'Flash Recall & Ghép từ' : 'Chỉ Flash Recall';
  if (!flash && rev && !tc) return speed ? 'Reverse Flash & Ghép từ' : 'Chỉ Reverse Flash';
  if (!flash && !rev && tc) return speed ? 'Text Completion & Ghép từ' : 'Chỉ Text Completion';
  if (flash && rev && !tc) return speed ? 'Flash, Reverse & Ghép từ' : 'Flash & Reverse Flash';
  if (flash && !rev && tc) return speed ? 'Flash, TC & Ghép từ' : 'Flash & Text Completion';
  if (!flash && rev && tc) return speed ? 'Reverse, TC & Ghép từ' : 'Reverse & Text Completion';

  return `${count}/4 dạng`;
}

