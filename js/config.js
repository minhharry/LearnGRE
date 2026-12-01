/**
 * Configuration Loader Module: Loads runtime parameters from scripts/config.json
 * so all operational thresholds remain centralized and synchronized with Python tools.
 * System: LearnGRE Zero-Friction Desktop-Web App
 */

const EMPTY_CONFIG_SKELETON = {
  generation: {},
  session: {
    question_modes_default: {},
  },
  storage: {},
  ui: {
    audio_defaults: {},
  },
  distractors: {
    academic_fallback_words: {},
    academic_fallback_entries: {},
    definition_stopwords: [],
  },
  srs: {
    intervals_hours: {},
  },
  paths: {},
};

export const CONFIG_LOAD_STATUS = {
  loaded: false,
  failed: false,
  error: null,
};

async function loadAppConfig() {
  try {
    const response = await fetch('scripts/config.json');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while loading scripts/config.json`);
    }
    const parsed = await response.json();
    CONFIG_LOAD_STATUS.loaded = true;
    return {
      ...EMPTY_CONFIG_SKELETON,
      ...parsed,
      generation: { ...EMPTY_CONFIG_SKELETON.generation, ...(parsed.generation || {}) },
      session: {
        ...EMPTY_CONFIG_SKELETON.session,
        ...(parsed.session || {}),
        question_modes_default: {
          ...EMPTY_CONFIG_SKELETON.session.question_modes_default,
          ...(parsed.session?.question_modes_default || {}),
        },
      },
      storage: { ...EMPTY_CONFIG_SKELETON.storage, ...(parsed.storage || {}) },
      ui: {
        ...EMPTY_CONFIG_SKELETON.ui,
        ...(parsed.ui || {}),
        audio_defaults: {
          ...EMPTY_CONFIG_SKELETON.ui.audio_defaults,
          ...(parsed.ui?.audio_defaults || {}),
        },
      },
      distractors: { ...EMPTY_CONFIG_SKELETON.distractors, ...(parsed.distractors || {}) },
      srs: {
        ...EMPTY_CONFIG_SKELETON.srs,
        ...(parsed.srs || {}),
        intervals_hours: {
          ...EMPTY_CONFIG_SKELETON.srs.intervals_hours,
          ...(parsed.srs?.intervals_hours || {}),
        },
      },
      paths: { ...EMPTY_CONFIG_SKELETON.paths, ...(parsed.paths || {}) },
    };
  } catch (error) {
    CONFIG_LOAD_STATUS.failed = true;
    CONFIG_LOAD_STATUS.error = error;
    console.warn('Could not load scripts/config.json:', error);
    return structuredClone(EMPTY_CONFIG_SKELETON);
  }
}

export const APP_CONFIG = await loadAppConfig();
