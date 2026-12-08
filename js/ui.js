/**
 * UI Module: DOM Rendering, Zero-Click Instant Feedback,
 * Web Speech Audio Pronunciation, and Modals.
 * System: LearnGRE Zero-Friction Desktop-Web App
 */

import { APP_CONFIG } from './config.js';
import { countDueWords, getQuestionModesSummary } from './storage.js';
import { SRS_CONFIG } from './srs.js';

const uiConfig = APP_CONFIG.ui || {};
const generationConfig = APP_CONFIG.generation || {};
const audioDefaults = uiConfig.audio_defaults || {};

/**
 * Escapes HTML special characters to safely interpolate dataset text into templates.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders target word extra English definitions, synonyms, and antonyms for feedback panels.
 */
function renderWordRelationsHtml(targetWord) {
  if (!targetWord) return '';
  const extraDefs = Array.isArray(targetWord.definitions) ? targetWord.definitions.slice(1) : [];
  const synonyms = Array.isArray(targetWord.synonyms) ? targetWord.synonyms : [];
  const antonyms = Array.isArray(targetWord.antonyms) ? targetWord.antonyms : [];

  if (extraDefs.length === 0 && synonyms.length === 0 && antonyms.length === 0) {
    return '';
  }

  return `
    <div class="flashcard-tags-row" style="margin-top: 10px; margin-bottom: 10px;">
      ${extraDefs.length > 0 ? `
        <div class="flashcard-tag-group">
          <span class="flashcard-tag-label">Nghĩa phụ:</span>
          <span style="font-size: 12.5px; color: var(--text-muted);">${extraDefs.map((d) => escapeHtml(d)).join(' &bull; ')}</span>
        </div>
      ` : ''}
      ${synonyms.length > 0 ? `
        <div class="flashcard-tag-group">
          <span class="flashcard-tag-label">Đồng nghĩa:</span>
          <div class="flashcard-tag-pills">
            ${synonyms.map((s) => `<span class="tag-pill tag-syn">${escapeHtml(s)}</span>`).join('')}
          </div>
        </div>
      ` : ''}
      ${antonyms.length > 0 ? `
        <div class="flashcard-tag-group">
          <span class="flashcard-tag-label">Trái nghĩa:</span>
          <div class="flashcard-tag-pills">
            ${antonyms.map((a) => `<span class="tag-pill tag-ant">${escapeHtml(a)}</span>`).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

// Clean SVG icon definitions (Strictly no emojis)
export const ICONS = {
  streak: `<svg class="svg-icon streak-icon" viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
  audio: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  audioMuted: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
  flag: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
  lock: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  check: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>`,
  close: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  keyboard: `<svg class="svg-icon" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2" ry="2"/><line x1="6" y1="8" x2="6.01" y2="8"/><line x1="10" y1="8" x2="10.01" y2="8"/><line x1="14" y1="8" x2="14.01" y2="8"/><line x1="18" y1="8" x2="18.01" y2="8"/><line x1="6" y1="12" x2="6.01" y2="12"/><line x1="10" y1="12" x2="10.01" y2="12"/><line x1="14" y1="12" x2="14.01" y2="12"/><line x1="18" y1="12" x2="18.01" y2="12"/><line x1="7" y1="16" x2="17" y2="16"/></svg>`,
  database: `<svg class="svg-icon" viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>`,
  search: `<svg class="svg-icon svg-icon-sm sidebar-search-icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  arrowRight: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
  book: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  menu: `<svg class="svg-icon" viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
  sun: `<svg class="svg-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  moon: `<svg class="svg-icon" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  clock: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  checkCircle: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
  bolt: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  chart: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  activity: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  layers: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  target: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="6" r="6"/><circle cx="12" cy="2" r="2"/></svg>`,
  grid: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`,
  settings: `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
};

/**
 * SpeechSynthesis state, voice caching, and configuration.
 */
let cachedSpeechVoices = [];
let preferredSpeechVoice = null;
let activeSpeechUtterance = null;
let speechQueueTimeoutId = null;
let autoAudioTimerId = null;

export function cancelPendingAutoAudio() {
  if (autoAudioTimerId !== null) {
    clearTimeout(autoAudioTimerId);
    autoAudioTimerId = null;
  }
}

function scheduleAutoAudio(word, delayMs) {
  cancelPendingAutoAudio();
  if (!word) return;
  autoAudioTimerId = setTimeout(() => {
    autoAudioTimerId = null;
    playPronunciation(word);
  }, delayMs);
}

let activeSpeechConfig = {
  volume: audioDefaults.volume,
  rate: audioDefaults.rate,
  pitch: audioDefaults.pitch,
  preferredVoiceName: audioDefaults.preferred_voice_name ?? '',
};

/**
 * Updates runtime speech configuration preferences (volume, rate, pitch, preferred voice).
 */
export function updateSpeechPreferences(newPreferences = {}) {
  activeSpeechConfig = {
    ...activeSpeechConfig,
    ...newPreferences,
  };
  preferredSpeechVoice = getOrSelectPreferredVoice(activeSpeechConfig.preferredVoiceName);
}

/**
 * Returns list of available English voices registered with the browser.
 */
export function getAvailableEnglishVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  if (!cachedSpeechVoices || cachedSpeechVoices.length === 0) {
    cachedSpeechVoices = window.speechSynthesis.getVoices() || [];
  }
  return cachedSpeechVoices.filter(
    (voice) => voice.lang && voice.lang.toLowerCase().startsWith('en')
  );
}

/**
 * Selects optimal English voice prioritizing high-clarity and maximum perceived loudness:
 * 1. Explicit user-chosen voice.
 * 2. High-fidelity Neural/Natural voices (Edge: Microsoft Aria / Jenny / Guy Natural).
 * 3. High-gain Google voices (Chrome: Google US English / Google UK English).
 * 4. Crisp high-projection OS voices (Zira, Samantha, Jenny, Aria, Karen, Victoria).
 * 5. Other US English voices (excluding muffled David if alternatives exist).
 * 6. Fallback English voices.
 */
export function getOrSelectPreferredVoice(preferredVoiceName = '') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;

  if (!cachedSpeechVoices || cachedSpeechVoices.length === 0) {
    cachedSpeechVoices = window.speechSynthesis.getVoices() || [];
  }

  if (cachedSpeechVoices.length === 0) return null;

  // 1. Explicitly chosen voice
  const targetVoiceName = preferredVoiceName || activeSpeechConfig.preferredVoiceName;
  if (targetVoiceName) {
    const explicitVoice = cachedSpeechVoices.find((v) => v.name === targetVoiceName);
    if (explicitVoice) return explicitVoice;
  }

  // 2. High-fidelity Natural / Neural online voices (Edge: Microsoft Aria / Jenny / Guy Natural)
  const naturalVoice = cachedSpeechVoices.find(
    (voice) =>
      voice.lang &&
      voice.lang.toLowerCase().startsWith('en') &&
      (voice.name.includes('Natural') || voice.name.includes('Neural'))
  );
  if (naturalVoice) return naturalVoice;

  // 3. Google High-Clarity voices (Chrome: Google US English / Google UK English)
  const googleVoice = cachedSpeechVoices.find(
    (voice) =>
      voice.lang &&
      voice.lang.toLowerCase().startsWith('en') &&
      voice.name.includes('Google')
  );
  if (googleVoice) return googleVoice;

  // 4. Crisp, high-clarity OS voices with high acoustic projection (Zira, Samantha, Jenny, Aria, Karen, Victoria)
  const loudOsVoice = cachedSpeechVoices.find(
    (voice) =>
      voice.lang &&
      voice.lang.toLowerCase().startsWith('en') &&
      (voice.name.includes('Zira') ||
        voice.name.includes('Samantha') ||
        voice.name.includes('Jenny') ||
        voice.name.includes('Aria') ||
        voice.name.includes('Karen') ||
        voice.name.includes('Victoria'))
  );
  if (loudOsVoice) return loudOsVoice;

  // 5. Standard US English voices (excluding David if another exists)
  const standardUsVoice = cachedSpeechVoices.find(
    (voice) =>
      voice.lang &&
      voice.lang.toLowerCase().replace('_', '-') === 'en-us' &&
      !voice.name.includes('David')
  );
  if (standardUsVoice) return standardUsVoice;

  // 6. Any standard US English voice
  const anyUsVoice = cachedSpeechVoices.find(
    (voice) => voice.lang && voice.lang.toLowerCase().replace('_', '-') === 'en-us'
  );
  if (anyUsVoice) return anyUsVoice;

  // 7. Any English voice
  const anyEnglishVoice = cachedSpeechVoices.find(
    (voice) => voice.lang && voice.lang.toLowerCase().startsWith('en')
  );
  if (anyEnglishVoice) return anyEnglishVoice;

  return cachedSpeechVoices[0] || null;
}

// Pre-warm and listen to voice availability changes in Chromium / WebKit
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  cachedSpeechVoices = window.speechSynthesis.getVoices() || [];
  preferredSpeechVoice = getOrSelectPreferredVoice();

  window.speechSynthesis.onvoiceschanged = () => {
    cachedSpeechVoices = window.speechSynthesis.getVoices() || [];
    preferredSpeechVoice = getOrSelectPreferredVoice(activeSpeechConfig.preferredVoiceName);
  };
}

/**
 * Text-To-Speech Pronunciation using native Web Speech API with resilient queue & GC protection.
 * Enforces maximum hardware volume (1.0 = 100%), acoustic formant projection, and optimal voice routing.
 */
export function playPronunciation(word, customOverrides = null) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !word) return;

  cancelPendingAutoAudio();
  if (speechQueueTimeoutId !== null) {
    clearTimeout(speechQueueTimeoutId);
    speechQueueTimeoutId = null;
  }

  try {
    // Unstick paused / frozen speech engine queue
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    // Cancel previous utterance cleanly
    window.speechSynthesis.cancel();
  } catch (cancelError) {
    console.warn('SpeechSynthesis cancel warning:', cancelError);
  }

  const effectiveConfig = {
    ...activeSpeechConfig,
    ...(customOverrides || {}),
  };

  // 40ms debounce buffer allows Chromium IPC audio channel to reset cleanly before speaking new text
  speechQueueTimeoutId = setTimeout(() => {
    try {
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';

      // Enforce 100% full scale volume output
      utterance.volume =
        typeof effectiveConfig.volume === 'number'
          ? Math.max(0, Math.min(1.0, effectiveConfig.volume))
          : audioDefaults.volume;

      // Clear articulation rate
      utterance.rate =
        typeof effectiveConfig.rate === 'number'
          ? Math.max(0.5, Math.min(2.0, effectiveConfig.rate))
          : audioDefaults.rate;

      // Formant pitch optimization for acoustic clarity
      utterance.pitch =
        typeof effectiveConfig.pitch === 'number'
          ? Math.max(0.5, Math.min(2.0, effectiveConfig.pitch))
          : audioDefaults.pitch;

      const voice =
        (effectiveConfig.preferredVoiceName
          ? getOrSelectPreferredVoice(effectiveConfig.preferredVoiceName)
          : null) ||
        preferredSpeechVoice ||
        getOrSelectPreferredVoice();

      if (voice) {
        utterance.voice = voice;
      }

      utterance.onend = () => {
        activeSpeechUtterance = null;
      };

      utterance.onerror = (event) => {
        activeSpeechUtterance = null;
        if (event.error !== 'canceled' && event.error !== 'interrupted') {
          console.warn('SpeechSynthesis error:', event.error);
        }
      };

      // Retain reference globally to protect from V8 Garbage Collection mid-speech termination bug
      activeSpeechUtterance = utterance;

      window.speechSynthesis.speak(utterance);
    } catch (speakError) {
      console.warn('Failed to synthesize speech:', speakError);
      activeSpeechUtterance = null;
    }
  }, 40);
}

/**
 * Updates top bar UI items (streak, backup reminder, mode).
 */
export function renderTopBar(data, isBackupDue) {
  const streakChip = document.getElementById('topbar-streak');
  const streakCount = document.getElementById('streak-count');
  const backupBtn = document.getElementById('topbar-backup-btn');
  const modeGuidedBtn = document.getElementById('mode-guided-btn');
  const modeCramBtn = document.getElementById('mode-cram-btn');
  const errorBadge = document.getElementById('error-nav-count');
  const dueBadge = document.getElementById('due-nav-count');

  const streak = data.progression.daily_streak || 1;
  streakCount.textContent = streak;
  applyStreakAccent(streak);

  if (streak >= uiConfig.streak_highlight_threshold) {
    streakChip.classList.add('streak-active');
  } else {
    streakChip.classList.remove('streak-active');
  }

  // Count flagged words
  let flaggedCount = 0;
  for (const wId of Object.keys(data.words)) {
    if (data.words[wId] && data.words[wId].flagged_error) {
      flaggedCount++;
    }
  }
  if (errorBadge) {
    errorBadge.textContent = flaggedCount;
    errorBadge.style.display = flaggedCount > 0 ? 'inline-flex' : 'none';
  }

  // Count words due for review across all groups
  const dueCount = countDueWords(data);
  if (dueBadge) {
    dueBadge.textContent = dueCount;
    dueBadge.style.display = dueCount > 0 ? 'inline-flex' : 'none';
  }

  if (backupBtn) {
    if (isBackupDue) {
      backupBtn.classList.add('backup-alert-badge');
      backupBtn.title = 'Sao lưu dữ liệu định kỳ (hơn 3 ngày chưa sao lưu)';
    } else {
      backupBtn.classList.remove('backup-alert-badge');
      backupBtn.title = 'Quản lý Dữ liệu và Sao lưu';
    }
  }

  const mode = data.ui_prefs.study_mode || 'guided';
  if (modeGuidedBtn && modeCramBtn) {
    if (mode === 'cram') {
      modeCramBtn.classList.add('active');
      modeGuidedBtn.classList.remove('active');
    } else {
      modeGuidedBtn.classList.add('active');
      modeCramBtn.classList.remove('active');
    }
  }

  // Update theme toggle icon
  renderThemeButton(data.ui_prefs.theme || 'dark');

  // Update audio toggle icon
  renderAudioButton(data.ui_prefs.auto_audio !== false);
}

/**
 * Updates Audio Toggle Button Icon across topbar and session header.
 */
export function renderAudioButton(autoAudio) {
  const isAuto = autoAudio !== false;
  const iconHtml = isAuto ? ICONS.audio : ICONS.audioMuted;
  const tooltip = isAuto ? 'Tắt tự động phát âm từ vựng' : 'Bật tự động phát âm từ vựng';

  const topbarBtn = document.getElementById('topbar-audio-btn');
  if (topbarBtn) {
    topbarBtn.innerHTML = iconHtml;
    topbarBtn.title = tooltip;
  }

  const sessionBtn = document.getElementById('session-audio-btn');
  if (sessionBtn) {
    sessionBtn.innerHTML = iconHtml;
    sessionBtn.title = tooltip;
  }
}

/**
 * Updates Theme Toggle Button Icon based on current theme.
 */
export function renderThemeButton(theme) {
  const isDark = theme === 'dark';
  const iconHtml = isDark ? ICONS.sun : ICONS.moon;
  const tooltip = isDark ? 'Chuyển sang giao diện Sáng (Xanh Trắng)' : 'Chuyển sang giao diện Tối (Xanh Đen)';

  const topbarBtn = document.getElementById('topbar-theme-btn');
  if (topbarBtn) {
    topbarBtn.innerHTML = iconHtml;
    topbarBtn.title = tooltip;
  }

  const sessionBtn = document.getElementById('session-theme-btn');
  if (sessionBtn) {
    sessionBtn.innerHTML = iconHtml;
    sessionBtn.title = tooltip;
  }
}

/**
 * Scrolls the sidebar group list vertically so the target group card is centered in view.
 */
export function scrollSidebarToGroup(targetGroup) {
  const container = document.getElementById('groups-list-container');
  if (!container) return;

  const targetCard =
    container.querySelector(`.group-item-card[data-group="${targetGroup}"]`) ||
    container.querySelector('.group-item-card.active');
  if (!targetCard) return;

  const containerRect = container.getBoundingClientRect();
  const targetCardRect = targetCard.getBoundingClientRect();
  if (containerRect.height <= 0 || targetCardRect.height <= 0) return;

  const offsetInsideContainer = targetCardRect.top - containerRect.top;
  const centeredScrollTop =
    container.scrollTop +
    offsetInsideContainer -
    (container.clientHeight - targetCardRect.height) / 2;

  container.scrollTop = Math.max(0, centeredScrollTop);
}

/**
 * Renders the 32 Groups in the left sidebar.
 */
export function renderSidebarGroups({
  vocabList,
  vocabByGroup = null,
  storageData,
  currentGroup,
  currentView = 'dashboard',
  onSelectGroup,
  searchQuery = '',
  activeOnly = false,
  scrollToActive = false,
}) {
  const container = document.getElementById('groups-list-container');
  if (!container) return;

  container.__onSelectGroup = onSelectGroup;
  if (!container.dataset.delegated) {
    container.dataset.delegated = '1';
    container.addEventListener('click', (e) => {
      const card = e.target.closest('.group-item-card');
      if (!card || card.classList.contains('locked')) return;
      const g = parseInt(card.dataset.group, 10);
      if (!isNaN(g) && typeof container.__onSelectGroup === 'function') {
        container.__onSelectGroup(g);
      }
    });
  }

  const totalGroups = generationConfig.total_groups;
  const wordsPerGroup = generationConfig.words_per_group;
  const masteryThreshold = generationConfig.mastery_threshold_percent;
  const trimmedQuery = searchQuery.trim();

  // Fast path: only update active group highlight without rebuilding 32 DOM cards
  if (activeOnly && !trimmedQuery && container.children.length === totalGroups) {
    const cards = container.children;
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const g = parseInt(card.dataset.group, 10);
      const shouldBeActive = currentView === 'dashboard' && g === currentGroup;
      card.classList.toggle('active', shouldBeActive);
    }
    if (scrollToActive) {
      scrollSidebarToGroup(currentGroup);
    }
    return;
  }

  const isCramMode = storageData.ui_prefs.study_mode === 'cram';
  const unlocked = new Set(storageData.progression.unlocked_groups || [generationConfig.default_group]);
  const q = trimmedQuery.toLowerCase();

  let html = '';

  for (let g = 1; g <= totalGroups; g++) {
    const groupWords = vocabByGroup ? (vocabByGroup.get(g) || []) : vocabList.filter((w) => w.group === g);
    const hasData = groupWords.length > 0;

    // Filter by search query if present
    if (q) {
      const matches = groupWords.some(
        (w) => w.word.toLowerCase().includes(q) || (w.vi_gloss && w.vi_gloss.toLowerCase().includes(q))
      );
      if (!matches) continue;
    }

    const isLocked = !isCramMode && !unlocked.has(g);
    const isActive = currentView === 'dashboard' && g === currentGroup;

    // Calculate mastery % for group
    let masteredCount = 0;
    for (let i = 0; i < groupWords.length; i++) {
      const rec = storageData.words[groupWords[i].id];
      if (rec && rec.level >= 3) {
        masteredCount++;
      }
    }
    const totalCount = groupWords.length || wordsPerGroup;
    const masteryPercent = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;

    html += `
      <div class="group-item-card ${isActive ? 'active' : ''} ${isLocked ? 'locked' : ''}" data-group="${g}">
        <div class="group-item-header">
          <div class="group-item-name">
            ${isLocked ? ICONS.lock : ''}
            <span>Group ${g}</span>
            ${!hasData ? '<span class="brand-tag">Đang nạp</span>' : ''}
          </div>
          <span class="group-item-mastery">${masteryPercent}%</span>
        </div>
        <div class="group-progress-track">
          <div class="group-progress-fill" style="width: ${masteryPercent}%; background-color: ${
      masteryPercent >= masteryThreshold ? 'var(--accent-hover)' : 'var(--accent-color)'
    };"></div>
        </div>
        <div class="group-item-meta">
          <span class="group-item-mastery-count">${masteredCount}/${totalCount} thành thạo</span>
        </div>
      </div>
    `;
  }

  container.innerHTML = html;

  if (scrollToActive) {
    scrollSidebarToGroup(currentGroup);
  }
}

let countdownInterval = null;

/**
 * Stops any active countdown timer.
 */
export function stopCountdownTimer() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

/**
 * Formats remaining milliseconds into HH:MM:SS or Xd HH:MM:SS.
 */
export function formatCountdownTime(remainingMs) {
  if (remainingMs <= 0) return '00:00:00';
  const totalSec = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const hStr = String(hours).padStart(2, '0');
  const mStr = String(minutes).padStart(2, '0');
  const sStr = String(seconds).padStart(2, '0');

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${String(remHours).padStart(2, '0')}:${mStr}:${sStr}`;
  }
  return `${hStr}:${mStr}:${sStr}`;
}

/**
 * Formats timestamp for human-friendly deadline description.
 */
export function formatTargetDateTime(timestamp) {
  const targetDate = new Date(timestamp);
  const today = new Date();
  const isToday =
    targetDate.getDate() === today.getDate() &&
    targetDate.getMonth() === today.getMonth() &&
    targetDate.getFullYear() === today.getFullYear();

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    targetDate.getDate() === tomorrow.getDate() &&
    targetDate.getMonth() === tomorrow.getMonth() &&
    targetDate.getFullYear() === tomorrow.getFullYear();

  const hours = String(targetDate.getHours()).padStart(2, '0');
  const minutes = String(targetDate.getMinutes()).padStart(2, '0');
  const timeStr = `${hours}:${minutes}`;

  if (isToday) return `Hôm nay lúc ${timeStr}`;
  if (isTomorrow) return `Ngày mai lúc ${timeStr}`;
  const day = String(targetDate.getDate()).padStart(2, '0');
  const month = String(targetDate.getMonth() + 1).padStart(2, '0');
  return `${day}/${month} lúc ${timeStr}`;
}

/**
 * Inspects storageData to calculate SRS review deadlines,
 * distinguishing strictly overdue words from upcoming words that can be reviewed early (15-min lookahead).
 */
export function getNextReviewInfo(storageData, currentGroup, vocabList, lookaheadMs = SRS_CONFIG.due_lookahead_ms, vocabById = null) {
  const now = Date.now();
  const cutoff = now + (lookaheadMs || 0);
  const wordsWithReview = [];

  if (vocabById && storageData && storageData.words) {
    for (const wordId of Object.keys(storageData.words)) {
      const rec = storageData.words[wordId];
      if (!rec || !rec.next_review) continue;
      const w = vocabById.get(wordId);
      if (!w) continue;
      const reviewTime = Date.parse(rec.next_review);
      if (!isNaN(reviewTime)) {
        wordsWithReview.push({
          id: w.id,
          word: w.word,
          group: w.group,
          level: rec.level,
          reviewTime,
        });
      }
    }
  } else {
    for (const w of vocabList) {
      const rec = storageData.words[w.id];
      if (rec && rec.next_review) {
        const reviewTime = Date.parse(rec.next_review);
        if (!isNaN(reviewTime)) {
          wordsWithReview.push({
            id: w.id,
            word: w.word,
            group: w.group,
            level: rec.level,
            reviewTime,
          });
        }
      }
    }
  }

  // Strictly overdue words (deadline already passed)
  const strictlyDueWords = wordsWithReview.filter((item) => item.reviewTime <= now);
  // Early review words (in next 15 minutes)
  const lookaheadWords = wordsWithReview.filter((item) => item.reviewTime > now && item.reviewTime <= cutoff);
  // All upcoming words in future
  const upcomingWords = wordsWithReview.filter((item) => item.reviewTime > now);
  upcomingWords.sort((a, b) => a.reviewTime - b.reviewTime);

  const groupStrictlyDue = strictlyDueWords.filter((item) => item.group === currentGroup);
  const totalSessionDue = strictlyDueWords.length + lookaheadWords.length;

  // Status is 'due' only if there are words that have strictly passed their deadline
  if (strictlyDueWords.length > 0) {
    return {
      status: 'due',
      dueCount: totalSessionDue,
      strictlyDueCount: strictlyDueWords.length,
      groupDueCount: groupStrictlyDue.length,
      nearestTimestamp: null,
      upcomingWordsCount: 0,
      nearestGroup: null,
      canEarlyReview: false,
      earlyReviewCount: lookaheadWords.length,
    };
  }

  if (upcomingWords.length > 0) {
    const nearest = upcomingWords[0];
    const batchWords = upcomingWords.filter(
      (item) => Math.abs(item.reviewTime - nearest.reviewTime) < 60000
    );
    return {
      status: 'upcoming',
      dueCount: lookaheadWords.length,
      strictlyDueCount: 0,
      groupDueCount: 0,
      nearestTimestamp: nearest.reviewTime,
      upcomingWordsCount: batchWords.length,
      nearestGroup: nearest.group,
      totalScheduledCount: upcomingWords.length,
      canEarlyReview: lookaheadWords.length > 0,
      earlyReviewCount: lookaheadWords.length,
    };
  }

  return {
    status: 'none',
    dueCount: 0,
    strictlyDueCount: 0,
    groupDueCount: 0,
    nearestTimestamp: null,
    upcomingWordsCount: 0,
    nearestGroup: null,
    canEarlyReview: false,
    earlyReviewCount: 0,
  };
}

function startCountdownTimer(targetTimestamp, onTick, onComplete) {
  stopCountdownTimer();
  if (!targetTimestamp) return;

  function tick() {
    const remaining = targetTimestamp - Date.now();
    if (remaining <= 0) {
      stopCountdownTimer();
      onComplete();
    } else if (!document.hidden) {
      onTick(remaining);
    }
  }

  tick();
  countdownInterval = setInterval(tick, 1000);
}

/**
 * Builds consistent presentation state for the Next Review dashboard widget
 * across both initial renders and live timer/visibility updates.
 */
function buildNextReviewWidgetState(reviewInfo, group) {
  if (reviewInfo.status === 'due') {
    const groupNote = reviewInfo.groupDueCount > 0
      ? ` (Group ${group} có ${reviewInfo.groupDueCount} từ)`
      : ` (Group ${group} hiện chưa có từ tới hạn)`;
    return {
      countdownVal: 'Đến hạn ôn!',
      countdownValClass: 'widget-metric-val font-mono text-accent',
      badgeClass: 'widget-badge badge-due',
      badgeText: 'Đến hạn ngay',
      subtextHtml: `Có <strong>${reviewInfo.dueCount} từ</strong> đến hạn ôn toàn hệ thống${groupNote}.`,
      ctaHtml: `<button id="btn-widget-review-due" class="btn-widget-cta">${ICONS.arrowRight} <span>Ôn tập ngay ${reviewInfo.dueCount} từ tới hạn</span></button>`,
      stateSignature: `due:${reviewInfo.dueCount}:${reviewInfo.groupDueCount}:${group}`,
    };
  }

  if (reviewInfo.status === 'upcoming') {
    const formattedTarget = formatTargetDateTime(reviewInfo.nearestTimestamp);
    const groupNote = reviewInfo.nearestGroup === group ? 'Group này' : `Group ${reviewInfo.nearestGroup}`;
    const earlyNote = reviewInfo.canEarlyReview
      ? ` &bull; <em>Có ${reviewInfo.earlyReviewCount} từ có thể ôn sớm</em>`
      : '';
    return {
      countdownVal: formatCountdownTime(reviewInfo.nearestTimestamp - Date.now()),
      countdownValClass: 'widget-metric-val font-mono',
      badgeClass: 'widget-badge badge-countdown',
      badgeText: reviewInfo.canEarlyReview ? 'Sắp đến hạn' : 'Đang đếm ngược',
      subtextHtml: `Hạn ôn tiếp theo: <strong>${formattedTarget}</strong> (${reviewInfo.upcomingWordsCount} từ ${groupNote})${earlyNote}.`,
      ctaHtml: reviewInfo.canEarlyReview
        ? `<button id="btn-widget-review-due" class="btn-widget-cta">${ICONS.arrowRight} <span>Ôn sớm ngay ${reviewInfo.earlyReviewCount} từ (trong 15p tới)</span></button>`
        : '',
      stateSignature: `upcoming:${reviewInfo.nearestTimestamp}:${reviewInfo.earlyReviewCount}:${reviewInfo.canEarlyReview}:${group}`,
    };
  }

  return {
    countdownVal: '--:--:--',
    countdownValClass: 'widget-metric-val font-mono',
    badgeClass: 'widget-badge badge-idle',
    badgeText: 'Chưa có lịch',
    subtextHtml: 'Chưa có từ trong chu kỳ SRS. Hãy hoàn thành 1 phiên học.',
    ctaHtml: '',
    stateSignature: 'none',
  };
}

/**
 * Synchronizes all visible due-review badges, counts, and CTA buttons in the DOM
 * so tabs left open update automatically when words cross lookahead or deadline thresholds.
 */
export function syncDueReviewDisplays({
  group,
  vocabList,
  vocabById = null,
  storageData,
  onStartAllDueSession,
}) {
  if (!storageData || !Array.isArray(vocabList)) return;

  const totalDueCount = countDueWords(storageData);

  const sidebarDueBadge = document.getElementById('due-nav-count');
  if (sidebarDueBadge) {
    sidebarDueBadge.textContent = totalDueCount;
    sidebarDueBadge.style.display = totalDueCount > 0 ? 'inline-flex' : 'none';
  }

  const overviewDueBtn = document.getElementById('btn-overview-all-due');
  if (overviewDueBtn) {
    overviewDueBtn.classList.toggle('has-due', totalDueCount > 0);
    const pill = overviewDueBtn.querySelector('.due-badge-pill');
    if (pill) {
      pill.textContent = totalDueCount;
    }
  }

  const allDueBtn = document.getElementById('btn-start-all-due');
  if (allDueBtn) {
    allDueBtn.classList.toggle('has-due', totalDueCount > 0);
    const pill = allDueBtn.querySelector('.due-badge-pill');
    if (pill) {
      pill.textContent = totalDueCount;
    }
  }

  const widgetCard = document.getElementById('widget-next-review');
  if (!widgetCard) return;

  const reviewInfo = getNextReviewInfo(storageData, group, vocabList, SRS_CONFIG.due_lookahead_ms, vocabById);
  const widgetState = buildNextReviewWidgetState(reviewInfo, group);

  const valEl = document.getElementById('widget-countdown-val');
  if (valEl) {
    valEl.textContent = widgetState.countdownVal;
    valEl.className = widgetState.countdownValClass;
  }

  const badgeEl = document.getElementById('widget-review-badge');
  if (badgeEl) {
    badgeEl.className = widgetState.badgeClass;
    badgeEl.textContent = widgetState.badgeText;
  }

  const subtextEl = document.getElementById('widget-countdown-subtext');
  if (subtextEl && subtextEl.dataset.stateSignature !== widgetState.stateSignature) {
    subtextEl.dataset.stateSignature = widgetState.stateSignature;
    subtextEl.innerHTML = widgetState.subtextHtml;
  }

  const ctaEl = document.getElementById('widget-cta-container');
  if (ctaEl && ctaEl.dataset.stateSignature !== widgetState.stateSignature) {
    ctaEl.dataset.stateSignature = widgetState.stateSignature;
    ctaEl.innerHTML = widgetState.ctaHtml;
    if (widgetState.ctaHtml && typeof onStartAllDueSession === 'function') {
      document.getElementById('btn-widget-review-due')?.addEventListener('click', onStartAllDueSession);
    }
  }

  if (reviewInfo.status !== 'upcoming') {
    stopCountdownTimer();
  }
}

/**
 * Renders the Comprehensive System Dashboard with Aggregated Metrics,
 * Leitner SRS Distribution, 32 Groups Matrix, and GitHub-like Activity Heatmap.
 */
export function renderOverviewDashboard({
  vocabList,
  vocabByGroup = null,
  storageData,
  onSelectGroup,
  onStartGroupSession,
  onStartSpeedMatch,
  onStartAllDueSession,
  onViewErrorNotebook,
  onReturnGroups,
}) {
  stopCountdownTimer();

  const stage = document.getElementById('main-stage');
  if (!stage) return;

  const totalGroups = generationConfig.total_groups;
  const wordsPerGroup = generationConfig.words_per_group;
  const masteryThreshold = generationConfig.mastery_threshold_percent;
  const totalWords = vocabList.length || (totalGroups * wordsPerGroup);
  let level0Count = 0;
  let level1Count = 0;
  let level2Count = 0;
  let level3Count = 0;
  let level4Count = 0;
  let flaggedCount = 0;

  for (const w of vocabList) {
    const rec = storageData.words[w.id];
    const lvl = rec ? (rec.level || 0) : 0;
    if (lvl === 4) level4Count++;
    else if (lvl === 3) level3Count++;
    else if (lvl === 2) level2Count++;
    else if (lvl === 1) level1Count++;
    else level0Count++;

    if (rec && rec.flagged_error) {
      flaggedCount++;
    }
  }

  const masteredCount = level3Count + level4Count;
  const learningCount = level1Count + level2Count;
  const masteredPercent = totalWords > 0 ? Math.round((masteredCount / totalWords) * 100) : 0;
  const learningPercent = totalWords > 0 ? Math.round((learningCount / totalWords) * 100) : 0;
  const unseenPercent = totalWords > 0 ? Math.round((level0Count / totalWords) * 100) : 0;
  const dueCount = countDueWords(storageData);
  const todaySessions = storageData.progression.today_sessions_count || 0;
  const streak = storageData.progression.daily_streak || 1;
  const currentGroup = storageData.progression.current_group || 1;
  const unlockedGroups = new Set(storageData.progression.unlocked_groups || [1]);
  const isCramMode = storageData.ui_prefs?.study_mode === 'cram';

  // --------------------------------------------------------------------------
  // GitHub-Style Activity Heatmap Calculations (Past 52 Weeks / 364 Days)
  // --------------------------------------------------------------------------
  const today = new Date();
  const endDayOfWeek = today.getDay(); // 0 is Sunday, 6 is Saturday
  const daysUntilSaturday = 6 - endDayOfWeek;
  const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + daysUntilSaturday);

  const totalWeeks = uiConfig.heatmap_total_weeks;
  const startDate = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - (totalWeeks * 7 - 1));

  const activityMap = storageData.activity || {};
  let annualTotalActivity = 0;
  let activeDaysCount = 0;
  let maxDayActivity = 0;
  let maxDayDateStr = '';
  let longestStreak = streak;
  let rollingStreak = 0;

  const VI_MONTH_NAMES = [
    'Thg 1', 'Thg 2', 'Thg 3', 'Thg 4', 'Thg 5', 'Thg 6',
    'Thg 7', 'Thg 8', 'Thg 9', 'Thg 10', 'Thg 11', 'Thg 12'
  ];

  const VI_DAY_NAMES = [
    'Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'
  ];

  const weeksData = [];
  const monthLabels = [];
  let lastMonth = -1;
  const todayTime = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const cursorDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

  for (let w = 0; w < totalWeeks; w++) {
    const daysInWeek = [];
    for (let d = 0; d < 7; d++) {
      const cellTime = cursorDate.getTime();
      const isFuture = cellTime > todayTime;

      const year = cursorDate.getFullYear();
      const month = String(cursorDate.getMonth() + 1).padStart(2, '0');
      const day = String(cursorDate.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      const count = isFuture ? 0 : (activityMap[dateStr] || 0);

      if (!isFuture) {
        annualTotalActivity += count;
        if (count > 0) {
          activeDaysCount++;
          rollingStreak++;
          if (rollingStreak > longestStreak) longestStreak = rollingStreak;
          if (count > maxDayActivity) {
            maxDayActivity = count;
            maxDayDateStr = dateStr;
          }
        } else {
          rollingStreak = 0;
        }
      }

      // Record month label at start of each month or week 0
      if (d === 0) {
        const m = cursorDate.getMonth();
        if (m !== lastMonth) {
          monthLabels.push({ weekIndex: w, label: VI_MONTH_NAMES[m] });
          lastMonth = m;
        }
      }

      let level = 0;
      if (!isFuture) {
        if (count >= 4) level = 4;
        else if (count >= 3) level = 3;
        else if (count >= 2) level = 2;
        else if (count >= 1) level = 1;
      }

      daysInWeek.push({
        dateStr,
        count,
        level,
        isFuture,
        dayOfWeek: d,
      });

      cursorDate.setDate(cursorDate.getDate() + 1);
    }
    weeksData.push(daysInWeek);
  }

  // --------------------------------------------------------------------------
  // Build Heatmap HTML
  // --------------------------------------------------------------------------
  let monthLabelsHtml = '';
  monthLabels.forEach((m) => {
    monthLabelsHtml += `<span class="heatmap-month-label" style="left: ${m.weekIndex * 14}px;">${m.label}</span>`;
  });

  let columnsHtml = '';
  weeksData.forEach((week) => {
    let weekCellsHtml = '';
    week.forEach((day) => {
      weekCellsHtml += `
        <div class="heatmap-cell level-${day.level} ${day.isFuture ? 'is-future' : ''}"
             data-date="${day.dateStr}"
             data-count="${day.count}"
             data-future="${day.isFuture}"></div>
      `;
    });
    columnsHtml += `<div class="heatmap-week-column">${weekCellsHtml}</div>`;
  });

  // --------------------------------------------------------------------------
  // Build 32 Groups Matrix HTML
  // --------------------------------------------------------------------------
  let groupsMatrixHtml = '';
  for (let g = 1; g <= totalGroups; g++) {
    const groupWords = vocabByGroup ? (vocabByGroup.get(g) || []) : vocabList.filter((w) => w.group === g);
    let gMastered = 0;
    for (const w of groupWords) {
      const rec = storageData.words[w.id];
      if (rec && rec.level >= 3) gMastered++;
    }
    const gTotal = groupWords.length || wordsPerGroup;
    const gPct = gTotal > 0 ? Math.round((gMastered / gTotal) * 100) : 0;
    const isLocked = !isCramMode && !unlockedGroups.has(g);
    const isCurrent = g === currentGroup;
    const isMastered = gPct >= masteryThreshold;

    groupsMatrixHtml += `
      <div class="matrix-group-btn ${isCurrent ? 'is-current' : ''} ${isLocked ? 'is-locked' : ''} ${isMastered ? 'is-mastered' : ''}" data-group="${g}" title="Group ${g}: ${gMastered}/${gTotal} từ thành thạo (${gPct}%)">
        <div class="matrix-group-top">
          <span>G${String(g).padStart(2, '0')}</span>
          <span class="matrix-group-pct">${gPct}%</span>
        </div>
        <div class="matrix-group-bar">
          <div class="matrix-group-bar-fill" style="width: ${gPct}%;"></div>
        </div>
        <div class="matrix-group-meta">
          ${isLocked ? 'Đang khóa' : `${gMastered}/${gTotal} từ`}
        </div>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // Full Dashboard Assembly
  // --------------------------------------------------------------------------
  stage.innerHTML = `
    <div class="overview-container animate-fade-in">
      <!-- Dashboard Header -->
      <div class="overview-header">
        <div class="overview-title-group">
          <div class="overview-tag">
            ${ICONS.chart}
            <span>Hệ thống Báo cáo Tổng hợp &bull; LearnGRE</span>
          </div>
          <h1 class="overview-title">Dashboard Thống kê Học tập</h1>
          <p class="overview-subtitle">
            Tổng quan tiến độ 960 từ vựng GRE, chu kỳ Leitner SRS và lịch sử đóng góp hoạt động thời gian thực.
          </p>
        </div>

        <div class="overview-actions">
          <button id="btn-overview-groups" class="btn-secondary" title="Về Danh sách Groups (Trang chủ)">
            ${ICONS.grid} <span>Danh sách Groups</span>
          </button>
          <button id="btn-overview-continue-group" class="btn-primary" title="Vào học tiếp Group ${currentGroup}">
            ${ICONS.arrowRight} <span>Tiếp tục Group ${currentGroup}</span>
          </button>
          <button id="btn-overview-all-due" class="btn-due-review ${dueCount > 0 ? 'has-due' : ''}" title="Tổng ôn toàn bộ các từ đã đến hạn (Phím tắt: R)">
            ${ICONS.clock} <span>Tổng ôn tới hạn</span>
            <span class="due-badge-pill">${dueCount}</span>
          </button>
          <button id="btn-overview-speed-match" class="btn-secondary" title="Luyện phản xạ nghĩa từ">
            ${ICONS.bolt} <span>Speed Match</span>
          </button>
        </div>
      </div>

      <!-- KPI Summary Cards Grid -->
      <div class="overview-kpi-grid">
        <div class="kpi-card">
          <div class="kpi-header">
            <span class="kpi-label">Tổng từ đã học</span>
            <span class="kpi-icon">${ICONS.book}</span>
          </div>
          <div class="kpi-value-row">
            <span class="kpi-value">${totalWords - level0Count}</span>
            <span class="kpi-subval">/ ${totalWords}</span>
          </div>
          <div class="kpi-subtext">Đã tiếp cận ${100 - unseenPercent}% kho từ vựng</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-header">
            <span class="kpi-label">Thành thạo (L3 - L4)</span>
            <span class="kpi-badge kpi-badge-green">${masteredPercent}%</span>
          </div>
          <div class="kpi-value-row">
            <span class="kpi-value" style="color: var(--success-border);">${masteredCount}</span>
            <span class="kpi-subval">từ vựng</span>
          </div>
          <div class="kpi-subtext">Chu kỳ nhớ dài hạn (2 - 7 ngày)</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-header">
            <span class="kpi-label">Đang ghi nhớ (L1 - L2)</span>
            <span class="kpi-badge kpi-badge-blue">${learningPercent}%</span>
          </div>
          <div class="kpi-value-row">
            <span class="kpi-value" style="color: var(--accent-color);">${learningCount}</span>
            <span class="kpi-subval">từ vựng</span>
          </div>
          <div class="kpi-subtext">Chu kỳ nhớ ngắn hạn (4 - 24 giờ)</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-header">
            <span class="kpi-label">Chuỗi Streak</span>
            <span class="kpi-badge kpi-badge-blue">${streak} ngày</span>
          </div>
          <div class="kpi-value-row">
            <span class="kpi-value" style="color: var(--streak-color);">${streak}</span>
            <span class="kpi-subval">ngày liên tục</span>
          </div>
          <div class="kpi-subtext">Chuỗi dài nhất: ${longestStreak} ngày</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-header">
            <span class="kpi-label">Phiên hôm nay</span>
            <span class="kpi-icon">${ICONS.checkCircle}</span>
          </div>
          <div class="kpi-value-row">
            <span class="kpi-value">${todaySessions}</span>
            <span class="kpi-subval">phiên</span>
          </div>
          <div class="kpi-subtext">${todaySessions > 0 ? 'Đã đạt chỉ tiêu học tập hôm nay' : 'Chưa hoàn thành phiên nào'}</div>
        </div>

        <div class="kpi-card" id="kpi-card-errors" style="cursor: pointer;" title="Bấm để xem Sổ tay câu sai">
          <div class="kpi-header">
            <span class="kpi-label">Sổ tay câu sai</span>
            <span class="kpi-badge kpi-badge-red">${flaggedCount} từ</span>
          </div>
          <div class="kpi-value-row">
            <span class="kpi-value" style="color: #f87171;">${flaggedCount}</span>
            <span class="kpi-subval">cần củng cố</span>
          </div>
          <div class="kpi-subtext">Từ bị gắn cờ hoặc trả lời sai</div>
        </div>
      </div>

      <!-- GitHub-like Activity Heatmap Card -->
      <div class="github-heatmap-card">
        <div class="heatmap-card-header">
          <div class="heatmap-card-title-group">
            <h2 class="heatmap-card-title">
              ${ICONS.activity}
              <span>Biểu đồ Hoạt động & Đóng góp (52 tuần gần nhất)</span>
            </h2>
          </div>
          <div class="heatmap-card-stats">
            <div class="heatmap-stat-item">
              <span>Tổng phiên học:</span>
              <strong>${annualTotalActivity} phiên</strong>
            </div>
            <div class="heatmap-stat-item">
              <span>Ngày học tập:</span>
              <strong>${activeDaysCount} ngày</strong>
            </div>
            <div class="heatmap-stat-item">
              <span>Chuỗi hiện tại:</span>
              <strong>${streak} ngày</strong>
            </div>
          </div>
        </div>

        <!-- Mobile Horizontal Scroll Hint -->
        <div class="heatmap-mobile-swipe-hint">
          <span>Vuốt ngang để xem toàn bộ 52 tuần &bull; Chạm vào ô để xem chi tiết</span>
        </div>

        <!-- Heatmap Board Container -->
        <div class="heatmap-scroll-area">
          <div class="heatmap-board">
            <!-- Day of Week Labels (T2, T4, T6) -->
            <div class="heatmap-days-legend">
              <span class="heatmap-day-label"></span>
              <span class="heatmap-day-label">T2</span>
              <span class="heatmap-day-label"></span>
              <span class="heatmap-day-label">T4</span>
              <span class="heatmap-day-label"></span>
              <span class="heatmap-day-label">T6</span>
              <span class="heatmap-day-label"></span>
            </div>

            <!-- Heatmap Columns Matrix -->
            <div class="heatmap-matrix">
              <!-- Month Labels Along the Top -->
              <div class="heatmap-months-row">
                ${monthLabelsHtml}
              </div>

              <!-- 52 Week Columns -->
              <div class="heatmap-grid-columns" id="heatmap-cells-container">
                ${columnsHtml}
              </div>
            </div>
          </div>
        </div>

        <!-- Mobile Touch Info Bar -->
        <div id="heatmap-selected-info" class="heatmap-selected-info">
          <span>Chạm vào ô ngày bất kỳ để xem chi tiết phiên học</span>
        </div>

        <!-- Heatmap Footer with Legend -->
        <div class="heatmap-card-footer">
          <div style="font-size: 12px; color: var(--text-muted);">
            Mỗi ô đại diện cho 1 ngày; hiển thị theo số phiên học hoàn thành trong ngày.
          </div>
          <div class="heatmap-legend">
            <span>Ít</span>
            <div class="heatmap-legend-cells">
              <div class="heatmap-cell level-0" title="0 phiên"></div>
              <div class="heatmap-cell level-1" title="1 phiên"></div>
              <div class="heatmap-cell level-2" title="2 phiên"></div>
              <div class="heatmap-cell level-3" title="3 phiên"></div>
              <div class="heatmap-cell level-4" title="4+ phiên"></div>
            </div>
            <span>Nhiều</span>
          </div>
        </div>
      </div>

      <!-- Floating Tooltip Element for Heatmap -->
      <div id="heatmap-floating-tooltip" class="heatmap-floating-tooltip"></div>

      <!-- Leitner SRS Level Breakdown Card -->
      <div class="leitner-distribution-card">
        <div class="leitner-card-header">
          <h2 class="leitner-card-title">
            ${ICONS.layers}
            <span>Phân bổ 5 Cấp độ Spaced Repetition (Leitner SRS)</span>
          </h2>
          <span style="font-size: 12px; color: var(--text-muted);">Tổng cộng: <strong>${totalWords} từ vựng GRE</strong></span>
        </div>

        <!-- Stacked Multi-Segment Progress Bar -->
        <div class="mastery-stacked-bar" title="L0: ${level0Count} | L1: ${level1Count} | L2: ${level2Count} | L3: ${level3Count} | L4: ${level4Count}">
          <div class="mastery-segment seg-l0" style="width: ${(level0Count / totalWords) * 100}%;"></div>
          <div class="mastery-segment seg-l1" style="width: ${(level1Count / totalWords) * 100}%;"></div>
          <div class="mastery-segment seg-l2" style="width: ${(level2Count / totalWords) * 100}%;"></div>
          <div class="mastery-segment seg-l3" style="width: ${(level3Count / totalWords) * 100}%;"></div>
          <div class="mastery-segment seg-l4" style="width: ${(level4Count / totalWords) * 100}%;"></div>
        </div>

        <!-- 5 Level Cards Grid -->
        <div class="leitner-levels-grid">
          <div class="leitner-level-card card-l0">
            <div class="leitner-level-title">
              <span>Level 0 &bull; Chưa học</span>
              <span class="leitner-level-interval">Kho dự trữ</span>
            </div>
            <div class="leitner-level-count">${level0Count} <span style="font-size: 12px; font-weight: 500; color: var(--text-muted);">(${unseenPercent}%)</span></div>
            <div class="leitner-level-desc">Từ vựng chưa từng xuất hiện trong phiên làm bài.</div>
          </div>

          <div class="leitner-level-card card-l1">
            <div class="leitner-level-title">
              <span>Level 1 &bull; Khởi động</span>
              <span class="leitner-level-interval">SRS: 4 giờ</span>
            </div>
            <div class="leitner-level-count">${level1Count} <span style="font-size: 12px; font-weight: 500; color: var(--text-muted);">(${Math.round((level1Count / totalWords) * 100)}%)</span></div>
            <div class="leitner-level-desc">Vừa tiếp cận hoặc vừa làm sai, cần ôn lại ngay sau 4h.</div>
          </div>

          <div class="leitner-level-card card-l2">
            <div class="leitner-level-title">
              <span>Level 2 &bull; Đang nhớ</span>
              <span class="leitner-level-interval">SRS: 24 giờ</span>
            </div>
            <div class="leitner-level-count">${level2Count} <span style="font-size: 12px; font-weight: 500; color: var(--text-muted);">(${Math.round((level2Count / totalWords) * 100)}%)</span></div>
            <div class="leitner-level-desc">Đã trả lời đúng 1 lần liên tiếp, chu kỳ ôn 1 ngày.</div>
          </div>

          <div class="leitner-level-card card-l3">
            <div class="leitner-level-title">
              <span>Level 3 &bull; Củng cố sâu</span>
              <span class="leitner-level-interval">SRS: 48 giờ</span>
            </div>
            <div class="leitner-level-count">${level3Count} <span style="font-size: 12px; font-weight: 500; color: var(--text-muted);">(${Math.round((level3Count / totalWords) * 100)}%)</span></div>
            <div class="leitner-level-desc">Chu kỳ ôn 48 giờ (2 ngày); đạt 3 lần đúng liên tiếp Fluent để lên Level 4.</div>
          </div>

          <div class="leitner-level-card card-l4">
            <div class="leitner-level-title">
              <span>Level 4 &bull; Thành thạo</span>
              <span class="leitner-level-interval">SRS: 96h / 7 ngày</span>
            </div>
            <div class="leitner-level-count">${level4Count} <span style="font-size: 12px; font-weight: 500; color: var(--text-muted);">(${Math.round((level4Count / totalWords) * 100)}%)</span></div>
            <div class="leitner-level-desc">Trí nhớ dài hạn (96 giờ đầu, gia hạn 168 giờ / 7 ngày sau mỗi lần ôn đúng).</div>
          </div>
        </div>
      </div>

      <!-- 32 Groups Overview Matrix -->
      <div class="groups-matrix-card">
        <div class="groups-matrix-header">
          <h2 class="groups-matrix-title">
            ${ICONS.grid}
            <span>Ma trận Tiến độ 32 Groups Từ vựng</span>
          </h2>
          <span style="font-size: 12px; color: var(--text-muted);">Bấm vào bất kỳ Group nào để chuyển đến chi tiết học tập</span>
        </div>

        <div class="groups-matrix-grid">
          ${groupsMatrixHtml}
        </div>
      </div>
    </div>
  `;

  // --------------------------------------------------------------------------
  // Attach Event Handlers
  // --------------------------------------------------------------------------
  document.getElementById('btn-overview-groups')?.addEventListener('click', () => {
    onReturnGroups?.();
  });

  document.getElementById('btn-overview-continue-group')?.addEventListener('click', () => {
    onStartGroupSession(currentGroup);
  });

  document.getElementById('btn-overview-all-due')?.addEventListener('click', () => {
    onStartAllDueSession();
  });

  document.getElementById('btn-overview-speed-match')?.addEventListener('click', () => {
    onStartSpeedMatch(currentGroup);
  });

  document.getElementById('kpi-card-errors')?.addEventListener('click', () => {
    onViewErrorNotebook();
  });

  // Group matrix click handler (single delegated listener instead of 32 closures)
  stage.querySelector('.groups-matrix-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.matrix-group-btn');
    if (!btn || btn.classList.contains('is-locked')) return;
    const g = parseInt(btn.dataset.group, 10);
    if (!isNaN(g)) {
      onSelectGroup(g);
    }
  });

  // Auto-scroll heatmap to the right so latest activity (today) is immediately visible on mobile
  const scrollArea = stage.querySelector('.heatmap-scroll-area');
  if (scrollArea) {
    requestAnimationFrame(() => {
      scrollArea.scrollLeft = scrollArea.scrollWidth;
    });
  }

  // Heatmap Tooltip & Touch Event Delegation (3 listeners on container instead of 1,092 per-cell listeners)
  const tooltip = document.getElementById('heatmap-floating-tooltip');
  const infoEl = document.getElementById('heatmap-selected-info');
  const heatmapGrid = document.getElementById('heatmap-cells-container');
  let selectedCell = null;
  let hoveredCell = null;

  if (heatmapGrid) {
    heatmapGrid.addEventListener('click', (e) => {
      const cell = e.target.closest('.heatmap-cell');
      if (!cell || cell.dataset.future === 'true') return;

      const dateStr = cell.dataset.date;
      const count = parseInt(cell.dataset.count, 10) || 0;
      const [y, m, d] = dateStr.split('-').map(Number);
      const cellDate = new Date(y, m - 1, d);
      const dayName = VI_DAY_NAMES[cellDate.getDay()];
      const formattedDate = `${dayName}, ${d}/${m}/${y}`;

      const countText = count === 0
        ? 'Chưa có phiên học nào'
        : `<strong>${count}</strong> phiên học đã hoàn thành`;

      if (selectedCell && selectedCell !== cell) {
        selectedCell.classList.remove('is-selected');
      }
      cell.classList.add('is-selected');
      selectedCell = cell;

      if (infoEl) {
        infoEl.innerHTML = `<span class="heatmap-info-date">${formattedDate}:</span> <span class="heatmap-info-count">${countText}</span>`;
        infoEl.classList.add('has-data');
      }
    });

    if (tooltip) {
      heatmapGrid.addEventListener('mouseover', (e) => {
        const cell = e.target.closest('.heatmap-cell');
        if (!cell || cell === hoveredCell) return;
        hoveredCell = cell;

        if (cell.dataset.future === 'true') {
          tooltip.classList.remove('visible');
          return;
        }

        const dateStr = cell.dataset.date;
        const count = parseInt(cell.dataset.count, 10) || 0;
        const [y, m, d] = dateStr.split('-').map(Number);
        const cellDate = new Date(y, m - 1, d);
        const dayName = VI_DAY_NAMES[cellDate.getDay()];
        const formattedDate = `${dayName}, ngày ${d}/${m}/${y}`;

        const countText = count === 0
          ? 'Chưa có phiên học nào'
          : `<strong>${count}</strong> phiên học hoàn thành`;

        tooltip.innerHTML = `<div>${countText}</div><div style="font-size: 11px; opacity: 0.8; margin-top: 2px;">${formattedDate}</div>`;

        const rect = cell.getBoundingClientRect();
        tooltip.style.left = `${rect.left + rect.width / 2}px`;
        tooltip.style.top = `${rect.top}px`;
        tooltip.classList.add('visible');
      });

      heatmapGrid.addEventListener('mouseout', (e) => {
        if (!e.relatedTarget || !heatmapGrid.contains(e.relatedTarget)) {
          hoveredCell = null;
          tooltip.classList.remove('visible');
        } else {
          const nextCell = e.relatedTarget.closest('.heatmap-cell');
          if (!nextCell) {
            hoveredCell = null;
            tooltip.classList.remove('visible');
          }
        }
      });
    }
  }
}

/**
 * Renders the Group Overview / Dashboard screen.
 */
export function renderGroupDashboard({
  group,
  vocabList,
  vocabByGroup = null,
  vocabById = null,
  storageData,
  onStartSession,
  onStartSpeedMatch,
  onToggleFlag,
  onStartAllDueSession,
  onViewOverview,
  onOpenQuestionSettings,
}) {
  stopCountdownTimer();

  const stage = document.getElementById('main-stage');
  const groupWords = vocabByGroup ? (vocabByGroup.get(group) || []) : vocabList.filter((w) => w.group === group);

  let masteredCount = 0;
  let learningCount = 0;
  let unseenCount = 0;

  for (const w of groupWords) {
    const rec = storageData.words[w.id];
    const lvl = rec ? rec.level : 0;
    if (lvl >= 3) masteredCount++;
    else if (lvl > 0) learningCount++;
    else unseenCount++;
  }

  const groupWordCount = groupWords.length || generationConfig.words_per_group;
  const dailyGoal = uiConfig.daily_sessions_goal;
  const masteryPercent = groupWords.length > 0 ? Math.round((masteredCount / groupWords.length) * 100) : 0;
  const reviewInfo = getNextReviewInfo(storageData, group, vocabList, SRS_CONFIG.due_lookahead_ms, vocabById);
  const totalDueCount = countDueWords(storageData);
  const todaySessionsCount = storageData.progression.today_sessions_count || 0;
  const widgetState = buildNextReviewWidgetState(reviewInfo, group);

  stage.innerHTML = `
    <div class="dashboard-container animate-fade-in">
      <div class="dashboard-header">
        <div class="dashboard-title-group">
          <div class="dashboard-group-tag">Học thuật GRE &bull; Luyện cấp tốc</div>
          <h1 class="dashboard-title">Group ${group} Vocabulary</h1>
          <div class="dashboard-metrics-row">
            <div class="metric-pill">
              <span class="metric-label">Quy mô:</span>
              <span class="metric-value">${groupWordCount} từ</span>
            </div>
            <div class="metric-pill">
              <span class="metric-label">Thành thạo (L3-L4):</span>
              <span class="metric-value text-accent">${masteryPercent}% (${masteredCount}/${groupWordCount})</span>
            </div>
            <div class="metric-pill">
              <span class="metric-label">Đang học:</span>
              <span class="metric-value">${learningCount}</span>
            </div>
            ${unseenCount > 0 ? `<div class="metric-pill"><span class="metric-label">Chưa học:</span><span class="metric-value">${unseenCount}</span></div>` : ''}
            <div class="metric-pill metric-pill-clickable" id="pill-question-modes" title="Nhấp để tùy chỉnh dạng câu hỏi (Phím tắt: O)">
              <span class="metric-label">Dạng câu:</span>
              <span class="metric-value text-accent" id="dashboard-modes-text">${getQuestionModesSummary(storageData.ui_prefs?.question_modes)}</span>
            </div>
          </div>
        </div>
        <div class="dashboard-actions">
          <button id="btn-goto-overview" class="btn-secondary" title="Xem Dashboard Thống kê & Biểu đồ Heatmap (Phím tắt: D)">
            ${ICONS.chart} <span>Thống kê</span>
          </button>
          <button id="btn-dashboard-question-settings" class="btn-secondary" title="Cài đặt dạng câu hỏi (Phím tắt: O)">
            ${ICONS.settings} <span>Dạng câu</span>
          </button>
          <button id="btn-start-all-due" class="btn-due-review ${totalDueCount > 0 ? 'has-due' : ''}" title="Tổng ôn tập toàn bộ từ đã đến hạn ôn của tất cả các group (Phím tắt: R)">
            ${ICONS.clock} <span>Tổng ôn tới hạn</span>
            <span class="due-badge-pill">${totalDueCount}</span>
          </button>
          <button id="btn-start-speed-drill" class="btn-secondary" title="Luyện phản xạ nghĩa từ (Phím tắt: M)">
            ${ICONS.bolt} <span>Speed Match</span>
          </button>
          <button id="btn-start-adaptive" class="btn-primary" title="Bắt đầu phiên học thích ứng (Phím tắt: Space)">
            ${ICONS.arrowRight} <span>Vào Phiên học</span>
          </button>
        </div>
      </div>

      <!-- Overview Metric Cards: Next Review Countdown & Today Sessions -->
      <div class="dashboard-widgets-grid">
        <div class="dashboard-widget-card" id="widget-next-review">
          <div class="widget-header">
            <div class="widget-title">
              ${ICONS.clock}
              <span>Lần ôn tiếp theo</span>
            </div>
            <span class="${widgetState.badgeClass}" id="widget-review-badge">${widgetState.badgeText}</span>
          </div>
          <div class="widget-body">
            <div class="${widgetState.countdownValClass}" id="widget-countdown-val">${widgetState.countdownVal}</div>
          </div>
          <div class="widget-info-row" id="widget-countdown-subtext" data-state-signature="${escapeHtml(widgetState.stateSignature)}">
            ${widgetState.subtextHtml}
          </div>
          <div class="widget-cta-row" id="widget-cta-container" data-state-signature="${escapeHtml(widgetState.stateSignature)}">
            ${widgetState.ctaHtml}
          </div>
        </div>

        <div class="dashboard-widget-card" id="widget-today-sessions">
          <div class="widget-header">
            <div class="widget-title">
              ${ICONS.checkCircle}
              <span>Phiên học hôm nay</span>
            </div>
            <span class="widget-badge ${todaySessionsCount >= dailyGoal ? 'badge-success' : todaySessionsCount > 0 ? 'badge-active' : 'badge-idle'}">
              ${todaySessionsCount >= dailyGoal ? 'Đạt mục tiêu' : todaySessionsCount > 0 ? 'Đang học tốt' : `Mục tiêu: ${Math.max(1, dailyGoal - 1)}-${dailyGoal}`}
            </span>
          </div>
          <div class="widget-body">
            <div class="widget-metric-val font-mono">
              <span class="widget-number">${todaySessionsCount}</span>
              <span class="widget-unit">/ ${dailyGoal} phiên</span>
            </div>
          </div>
          <div class="widget-session-tracker">
            ${Array.from({ length: dailyGoal }, (_, idx) => {
              const stepNum = idx + 1;
              const stepHtml = `<div class="session-step-dot ${todaySessionsCount >= stepNum ? 'completed' : 'pending'}" title="Phiên ${stepNum}"><span class="step-num">${stepNum}</span></div>`;
              const lineHtml = stepNum < dailyGoal ? `<div class="session-step-line ${todaySessionsCount >= stepNum + 1 ? 'completed' : ''}"></div>` : '';
              return stepHtml + lineHtml;
            }).join('')}
          </div>
          <div class="widget-info-row">
            <span>${todaySessionsCount >= dailyGoal ? 'Xuất sắc! Bạn đã hoàn thành chỉ tiêu ôn luyện hôm nay.' : todaySessionsCount > 0 ? `Đã hoàn thành ${todaySessionsCount}/${dailyGoal} phiên. Hãy tiếp tục phát huy!` : 'Chưa có phiên nào hôm nay. Hãy bắt đầu ngay để duy trì chuỗi học!'}</span>
          </div>
        </div>
      </div>

      <div class="word-table-container">
        <table class="word-table">
          <thead>
            <tr>
              <th style="width: 25%;">Từ vựng</th>
              <th style="width: 10%;">Từ loại</th>
              <th style="width: 36%;">Nghĩa tiếng Việt</th>
              <th style="width: 16%;">Cấp độ SRS</th>
              <th style="width: 13%; text-align: right;">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${groupWords
              .map((w) => {
                const rec = storageData.words[w.id] || { level: 0, flagged_error: false };
                const lvl = rec.level;
                return `
                <tr>
                  <td>
                    <div class="table-word-cell">
                      <span class="word-primary-text">${escapeHtml(w.word)}</span>
                      <button class="icon-btn audio-btn" data-word="${escapeHtml(w.word)}" title="Phát âm (P)">
                        ${ICONS.audio}
                      </button>
                    </div>
                  </td>
                  <td><span class="pos-badge">${escapeHtml(w.pos)}</span></td>
                  <td>
                    <span class="gloss-text">${escapeHtml(w.vi_gloss || (w.definitions && w.definitions[0]) || '')}</span>
                    ${w.mnemonic ? `
                      <div class="table-mnemonic-subtext" title="Mẹo nhớ & Gốc từ">
                        <span class="mnemonic-bullet">Gợi ý:</span> <span>${escapeHtml(w.mnemonic)}</span>
                      </div>
                    ` : ''}
                  </td>
                  <td>
                    <span class="level-pill level-pill-${lvl}">
                      <span class="level-dot"></span>
                      <span>Level ${lvl}</span>
                    </span>
                  </td>
                  <td style="text-align: right;">
                    <button class="action-chip-btn flag-btn ${rec.flagged_error ? 'flagged' : ''}" data-id="${w.id}">
                      ${ICONS.flag} <span>${rec.flagged_error ? 'Đã ghim' : 'Ghim'}</span>
                    </button>
                  </td>
                </tr>
              `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // Start live countdown timer if review is upcoming
  if (reviewInfo.status === 'upcoming') {
    let lastSyncedDueCount = totalDueCount;
    startCountdownTimer(
      reviewInfo.nearestTimestamp,
      (remainingMs) => {
        const valEl = document.getElementById('widget-countdown-val');
        if (valEl) {
          valEl.textContent = formatCountdownTime(remainingMs);
        }
        const currentDueCount = countDueWords(storageData);
        if (currentDueCount !== lastSyncedDueCount) {
          lastSyncedDueCount = currentDueCount;
          syncDueReviewDisplays({
            group,
            vocabList,
            vocabById,
            storageData,
            onStartAllDueSession,
          });
        }
      },
      () => {
        syncDueReviewDisplays({
          group,
          vocabList,
          vocabById,
          storageData,
          onStartAllDueSession,
        });
      }
    );
  }

  // Bind Buttons
  document.getElementById('btn-goto-overview')?.addEventListener('click', onViewOverview);
  document.getElementById('btn-dashboard-question-settings')?.addEventListener('click', onOpenQuestionSettings);
  document.getElementById('pill-question-modes')?.addEventListener('click', onOpenQuestionSettings);
  document.getElementById('btn-start-adaptive')?.addEventListener('click', onStartSession);
  document.getElementById('btn-start-speed-drill')?.addEventListener('click', onStartSpeedMatch);
  document.getElementById('btn-start-all-due')?.addEventListener('click', onStartAllDueSession);
  document.getElementById('btn-widget-review-due')?.addEventListener('click', onStartAllDueSession);

  // Delegated Audio & Flag handlers on table (2 listeners instead of 60)
  stage.querySelector('.word-table')?.addEventListener('click', (e) => {
    const audioBtn = e.target.closest('.audio-btn');
    if (audioBtn) {
      e.stopPropagation();
      playPronunciation(audioBtn.dataset.word);
      return;
    }
    const flagBtn = e.target.closest('.flag-btn');
    if (flagBtn) {
      e.stopPropagation();
      onToggleFlag(flagBtn.dataset.id);
    }
  });
}

/**
 * Renders the Error Notebook View.
 */
export function renderErrorNotebook({ vocabList, storageData, onStartErrorSession, onToggleFlag, onReturnGroups }) {
  const stage = document.getElementById('main-stage');
  const flaggedWords = vocabList.filter((w) => {
    const rec = storageData.words[w.id];
    return rec && rec.flagged_error;
  });

  stage.innerHTML = `
    <div class="dashboard-container animate-fade-in">
      <div class="dashboard-header">
        <div class="dashboard-title-group">
          <h1>Sổ tay Câu sai (Error Notebook)</h1>
          <p>Tập hợp các từ bị nhớ nhầm hoặc thao tác sai tốc độ cao cần củng cố phản xạ.</p>
        </div>
        <div class="dashboard-actions">
          <button id="btn-error-return-groups" class="btn-secondary" title="Về Danh sách Groups (Trang chủ)">
            ${ICONS.grid} <span>Danh sách Groups</span>
          </button>
          <button id="btn-practice-errors" class="btn-primary" ${flaggedWords.length === 0 ? 'disabled' : ''}>
            ${ICONS.arrowRight} Luyện tập các câu sai (${flaggedWords.length})
          </button>
        </div>
      </div>

      ${
        flaggedWords.length === 0
          ? `
        <div style="text-align: center; padding: 60px 20px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: var(--radius-lg);">
          <div style="font-size: 16px; font-weight: 600; color: var(--text-title); margin-bottom: 8px;">Không có từ nào trong Sổ tay Câu sai!</div>
          <div style="font-size: 14px; color: var(--text-muted);">Các từ chọn sai hoặc bấm phím 'S' trong phiên học sẽ tự động được lưu vào đây.</div>
        </div>
      `
          : `
        <div class="word-table-container">
          <table class="word-table">
            <thead>
              <tr>
                <th style="width: 25%;">Từ vựng</th>
                <th style="width: 12%;">Group</th>
                <th style="width: 10%;">Từ loại</th>
                <th style="width: 33%;">Nghĩa tiếng Việt</th>
                <th style="width: 10%;">Số lần sai</th>
                <th style="width: 10%; text-align: right;">Gỡ ghim</th>
              </tr>
            </thead>
            <tbody>
              ${flaggedWords
                .map((w) => {
                  const rec = storageData.words[w.id];
                  return `
                  <tr>
                    <td>
                      <div class="table-word-cell">
                        <span class="word-primary-text">${escapeHtml(w.word)}</span>
                        <button class="icon-btn audio-btn" data-word="${escapeHtml(w.word)}">
                          ${ICONS.audio}
                        </button>
                      </div>
                    </td>
                    <td><span class="domain-tag">Group ${w.group}</span></td>
                    <td><span class="pos-badge">${escapeHtml(w.pos)}</span></td>
                    <td>
                      <span class="gloss-text">${escapeHtml(w.vi_gloss || (w.definitions && w.definitions[0]) || '')}</span>
                      ${w.mnemonic ? `
                        <div class="table-mnemonic-subtext" title="Mẹo nhớ & Gốc từ">
                          <span class="mnemonic-bullet">Gợi ý:</span> <span>${escapeHtml(w.mnemonic)}</span>
                        </div>
                      ` : ''}
                    </td>
                    <td><span class="mistake-count-badge">${rec.mistake_count || 1} lần</span></td>
                    <td style="text-align: right;">
                      <button class="action-chip-btn flag-btn flagged" data-id="${w.id}">
                        ${ICONS.close} <span>Bỏ ghim</span>
                      </button>
                    </td>
                  </tr>
                `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;

  document.getElementById('btn-error-return-groups')?.addEventListener('click', () => {
    onReturnGroups?.();
  });
  document.getElementById('btn-practice-errors')?.addEventListener('click', onStartErrorSession);

  stage.querySelector('.word-table')?.addEventListener('click', (e) => {
    const audioBtn = e.target.closest('.audio-btn');
    if (audioBtn) {
      e.stopPropagation();
      playPronunciation(audioBtn.dataset.word);
      return;
    }
    const flagBtn = e.target.closest('.flag-btn');
    if (flagBtn) {
      e.stopPropagation();
      onToggleFlag(flagBtn.dataset.id);
    }
  });
}

/**
 * Dynamic accent color: preserved in monochrome blue palette.
 */
export function applyStreakAccent(streak) {
  const root = document.documentElement;
  if (root.classList.contains('streak-high')) {
    root.classList.remove('streak-high');
  }
  if (root.style.length > 0) {
    root.style.removeProperty('--accent-color');
    root.style.removeProperty('--accent-hover');
    root.style.removeProperty('--accent-light');
    root.style.removeProperty('--accent-border');
  }
}

/**
 * Renders Session Progress Header with correct / incorrect segment status.
 * Uses Adaptive Hybrid Mode: Segmented Bar if total <= 30, Continuous Stacked Bar if total > 30.
 */
export function renderSessionProgressHeader({ current, total, isRedemption, streak, results = [], theme = 'dark', isAllDue = false, autoAudio = true }) {
  const progressHeader = document.getElementById('session-progress-header');
  if (!progressHeader) return;

  progressHeader.style.display = 'flex';
  applyStreakAccent(streak);

  const isDark = theme === 'dark';
  const MAX_SEGMENTS_THRESHOLD = uiConfig.max_progress_segments_threshold;
  const isContinuous = total > MAX_SEGMENTS_THRESHOLD;

  let trackHtml = '';
  let statsChipHtml = '';

  if (isContinuous) {
    const correctCount = results.filter((r) => r && r.isCorrect).length;
    const incorrectCount = results.filter((r) => r && r.isCorrect === false).length;
    const correctPercent = total > 0 ? (correctCount / total) * 100 : 0;
    const incorrectPercent = total > 0 ? (incorrectCount / total) * 100 : 0;
    const activePercent = total > 0 ? Math.min((1 / total) * 100, Math.max(0, 100 - correctPercent - incorrectPercent)) : 0;

    statsChipHtml = `
      <div class="session-stats-chip" id="session-stats-chip" title="Đúng: ${correctCount} | Cần gỡ: ${incorrectCount}">
        <span class="stat-green"><span class="stat-icon">✓</span><span id="stat-correct-count">${correctCount}</span></span>
        <span class="stat-divider">•</span>
        <span class="stat-red"><span class="stat-icon">✗</span><span id="stat-incorrect-count">${incorrectCount}</span></span>
      </div>
    `;

    trackHtml = `
      <div class="session-progress-track is-continuous" id="session-progress-continuous" data-total="${total}" data-correct="${correctCount}" data-incorrect="${incorrectCount}" data-current="${current}" title="Tiến độ: ${Math.round((current / total) * 100)}%">
        <div class="continuous-fill fill-correct" id="continuous-fill-correct" style="width: ${correctPercent}%;"></div>
        <div class="continuous-fill fill-incorrect" id="continuous-fill-incorrect" style="width: ${incorrectPercent}%;"></div>
        <div class="continuous-fill fill-active" id="continuous-fill-active" style="width: ${activePercent}%;"></div>
      </div>
    `;
  } else {
    let segmentsHtml = '';
    for (let i = 0; i < total; i++) {
      let statusClass = '';
      if (i === current - 1) {
        statusClass = 'active';
      } else if (i < current - 1) {
        if (results[i] && results[i].isCorrect === false) {
          statusClass = 'incorrect';
        } else {
          statusClass = 'correct';
        }
      }
      segmentsHtml += `<div class="progress-segment ${statusClass}" id="seg-${i}"></div>`;
    }
    const dynamicGap = total > 20 ? '2px' : (total > 12 ? '3px' : '4px');
    trackHtml = `
      <div class="session-progress-track" style="gap: ${dynamicGap};">
        ${segmentsHtml}
      </div>
    `;
  }

  progressHeader.innerHTML = `
    <div class="session-progress-left">
      <button id="session-home-btn" class="session-home-btn brand-logo-icon" title="Về Danh sách Groups (Trang chủ)" aria-label="Về Danh sách Groups (Trang chủ)">G</button>
      ${isAllDue ? '<span class="badge badge-blue" style="font-size: 11px; font-weight: 700;">Tổng ôn tới hạn</span>' : ''}
      ${isRedemption ? '<span class="badge badge-blue" style="font-size: 10.5px;">Gỡ lỗi</span>' : ''}
      <span class="session-counter-text">Câu ${current}/${total}</span>
      ${statsChipHtml}
    </div>
    ${trackHtml}
    <div class="session-progress-right">
      <button id="session-audio-btn" class="icon-btn session-theme-toggle" title="${autoAudio ? 'Tắt tự động phát âm' : 'Bật tự động phát âm'}">
        ${autoAudio ? ICONS.audio : ICONS.audioMuted}
      </button>
      <button id="session-theme-btn" class="icon-btn session-theme-toggle" title="${isDark ? 'Giao diện Sáng' : 'Giao diện Tối'}">
        ${isDark ? ICONS.sun : ICONS.moon}
      </button>
      <button id="btn-exit-session" class="icon-btn" title="Thoát phiên (Esc)">
        ${ICONS.close}
      </button>
    </div>
  `;
}

/**
 * Updates a specific progress segment when an answer is evaluated.
 * Seamlessly handles both Segmented Mode and Continuous Stacked Mode.
 */
export function updateProgressSegment(index, isCorrect) {
  // 1. Update in Segmented Mode
  const seg = document.getElementById(`seg-${index}`);
  if (seg) {
    seg.classList.remove('active');
    seg.classList.add(isCorrect ? 'correct' : 'incorrect');
  }

  // 2. Update in Continuous Stacked Mode
  const continuousTrack = document.getElementById('session-progress-continuous');
  if (continuousTrack) {
    const total = parseInt(continuousTrack.dataset.total, 10) || 1;
    let correctCount = parseInt(continuousTrack.dataset.correct, 10) || 0;
    let incorrectCount = parseInt(continuousTrack.dataset.incorrect, 10) || 0;

    if (isCorrect) {
      correctCount += 1;
      continuousTrack.dataset.correct = correctCount;
    } else {
      incorrectCount += 1;
      continuousTrack.dataset.incorrect = incorrectCount;
    }

    const correctPercent = total > 0 ? (correctCount / total) * 100 : 0;
    const incorrectPercent = total > 0 ? (incorrectCount / total) * 100 : 0;

    const fillCorrect = document.getElementById('continuous-fill-correct');
    const fillIncorrect = document.getElementById('continuous-fill-incorrect');
    const fillActive = document.getElementById('continuous-fill-active');

    if (fillCorrect) fillCorrect.style.width = `${correctPercent}%`;
    if (fillIncorrect) fillIncorrect.style.width = `${incorrectPercent}%`;
    if (fillActive) fillActive.style.width = '0%';

    const statCorrect = document.getElementById('stat-correct-count');
    const statIncorrect = document.getElementById('stat-incorrect-count');
    if (statCorrect) statCorrect.textContent = correctCount;
    if (statIncorrect) statIncorrect.textContent = incorrectCount;
  }
}

/**
 * Renders Speed Match question screen.
 */
export function renderSpeedMatchQuestion({
  question,
  onPairMatched,
  onPairFailed,
  onComplete,
}) {
  const stage = document.getElementById('main-stage');

  stage.innerHTML = `
    <div class="question-viewport animate-fade-in">
      <div class="question-card">
        <div class="question-card-meta">
          <span class="question-domain-tag">Khởi động: Speed Match</span>
          <span style="font-size: 13px; color: var(--text-muted);">Phím 1-4 chọn Từ; Phím Q-W-E-R chọn Nghĩa</span>
        </div>
        <div style="font-size: 15px; color: var(--text-body); margin-bottom: 20px;">
          Ghép các cặp từ vựng và định nghĩa tương ứng (chọn 2 chiều tùy ý):
        </div>

        <div class="speed-match-container">
          <div class="speed-column" id="speed-left-column">
            ${question.leftWords
              .map(
                (w) => `
              <div class="speed-match-card" data-side="left" data-id="${escapeHtml(w.id)}" data-key="${escapeHtml(w.keycap)}" data-word="${escapeHtml(w.text)}">
                <span class="keycap">${escapeHtml(w.keycap)}</span>
                <span class="speed-card-text word-title">${escapeHtml(w.text)}</span>
              </div>
            `
              )
              .join('')}
          </div>

          <div class="speed-column" id="speed-right-column">
            ${question.rightDefs
              .map(
                (d) => `
              <div class="speed-match-card" data-side="right" data-id="${escapeHtml(d.id)}" data-key="${escapeHtml(d.keycap)}">
                <span class="keycap">${escapeHtml(d.keycap)}</span>
                <span class="speed-card-text">${escapeHtml(d.text)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  let selectedLeft = null;
  let selectedRight = null;
  let matchedCount = 0;

  const checkMatch = () => {
    if (!selectedLeft || !selectedRight) return;

    const leftId = selectedLeft.dataset.id;
    const rightId = selectedRight.dataset.id;

    if (leftId === rightId) {
      // Correct Match: Flash green first, then fade out
      const elL = selectedLeft;
      const elR = selectedRight;
      elL.classList.remove('selected');
      elR.classList.remove('selected');
      elL.classList.add('correct-flash');
      elR.classList.add('correct-flash');

      matchedCount++;
      onPairMatched(leftId);

      selectedLeft = null;
      selectedRight = null;

      setTimeout(() => {
        elL.classList.remove('correct-flash');
        elR.classList.remove('correct-flash');
        elL.classList.add('matched');
        elR.classList.add('matched');
      }, uiConfig.speed_match_correct_flash_ms);

      if (matchedCount >= question.pairs.length) {
        // Complete Speed Match: Auto-advance after animation finishes
        setTimeout(() => {
          onComplete();
        }, uiConfig.speed_match_complete_delay_ms);
      }
    } else {
      // Incorrect Match: Flash red
      const elL = selectedLeft;
      const elR = selectedRight;
      elL.classList.add('error-shake');
      elR.classList.add('error-shake');

      onPairFailed(leftId, rightId);

      setTimeout(() => {
        elL.classList.remove('error-shake', 'selected');
        elR.classList.remove('error-shake', 'selected');
      }, uiConfig.speed_match_error_shake_ms);

      selectedLeft = null;
      selectedRight = null;
    }
  };

  // Click handlers
  stage.querySelectorAll('.speed-match-card').forEach((card) => {
    card.addEventListener('click', () => {
      if (card.classList.contains('matched') || card.classList.contains('correct-flash')) return;
      const side = card.dataset.side;

      if (side === 'left') {
        if (selectedLeft) selectedLeft.classList.remove('selected');
        selectedLeft = card;
        card.classList.add('selected');
        if (card.dataset.word) {
          playPronunciation(card.dataset.word);
        }
      } else {
        if (selectedRight) selectedRight.classList.remove('selected');
        selectedRight = card;
        card.classList.add('selected');
      }

      checkMatch();
    });
  });

  // Provide trigger by key helper for keyboard support
  window.__speedMatchTrigger = (key) => {
    const k = key.toUpperCase();
    const card = stage.querySelector(`.speed-match-card[data-key="${k}"]:not(.matched):not(.correct-flash)`);
    if (card) {
      card.click();
    }
  };
}

/**
 * Renders Flash Recall question screen.
 */
export function renderFlashRecallQuestion({
  question,
  onSelectOption,
  isFlagged,
  onToggleFlag,
  autoAudio = true,
}) {
  const stage = document.getElementById('main-stage');
  const hasMixedPos = new Set(
    (question.options || []).map((opt) => opt.pos).filter(Boolean)
  ).size > 1;

  stage.innerHTML = `
    <div class="question-viewport animate-fade-in">
      <div class="question-card">
        <div class="question-card-meta">
          <span class="question-domain-tag">${question.targetWord && question.targetWord.group ? `Group ${question.targetWord.group} - ` : ''}Flash Recall</span>
          <div class="question-card-actions">
            <button id="btn-flash-audio" class="action-chip-btn" title="Phát âm (P)">
              ${ICONS.audio} <span>Nghe (P)</span>
            </button>
            <button id="btn-flash-flag" class="action-chip-btn ${isFlagged ? 'flagged' : ''}" title="Ghi vào Sổ tay câu sai (S)">
              ${ICONS.flag} <span>${isFlagged ? 'Đã ghim (S)' : 'Ghim (S)'}</span>
            </button>
          </div>
        </div>

        <div class="flash-prompt-container">
          ${!hasMixedPos && question.pos ? `<div class="flash-pos-pill">${escapeHtml(question.pos)}</div>` : ''}
          <div class="flash-target-word">
            <span>${escapeHtml(question.promptWord)}</span>
          </div>
        </div>

        <div class="options-grid single-column" id="flash-options-container">
          ${question.options
            .map((opt) => {
              const viText = opt.vi_gloss || opt.text || '';
              const enDef = opt.definition || (opt.definitions && opt.definitions[0]) || '';
              const hasDistinctEn = Boolean(
                enDef &&
                viText &&
                enDef.trim().toLowerCase() !== viText.trim().toLowerCase()
              );
              return `
            <div class="option-card flash-option-card" data-key="${escapeHtml(opt.keycap)}" data-word="${escapeHtml(opt.word)}" data-correct="${opt.isCorrect}">
              <span class="keycap">${escapeHtml(opt.keycap)}</span>
              <div class="option-card-content">
                <div class="option-card-label">${escapeHtml(viText)}</div>
                ${hasDistinctEn ? `<div class="option-card-def">${escapeHtml(enDef)}</div>` : ''}
              </div>
            </div>
          `;
            })
            .join('')}
        </div>
      </div>

      <div id="flash-feedback-placeholder"></div>
    </div>
  `;

  // Audio & Flag
  document.getElementById('btn-flash-audio')?.addEventListener('click', () => {
    playPronunciation(question.promptWord);
  });
  document.getElementById('btn-flash-flag')?.addEventListener('click', () => {
    onToggleFlag();
  });

  cancelPendingAutoAudio();
  // Tự động phát âm từ vựng khi vào câu Flash Recall (trì hoãn 120ms để DOM render mượt mà, không khựng UI)
  if (autoAudio && question.promptWord) {
    scheduleAutoAudio(question.promptWord, 120);
  }

  let answered = false;

  const handleSelection = (selectedEl) => {
    if (answered) return;
    answered = true;

    // Lock all option cards
    stage.querySelectorAll('.option-card').forEach((c) => c.classList.add('locked'));

    const isCorrect = selectedEl.dataset.correct === 'true';
    const chosenWord = selectedEl.dataset.word;
    if (isCorrect) {
      selectedEl.classList.add('is-correct');
    } else {
      selectedEl.classList.add('is-incorrect');
      // Highlight the correct one
      const correctEl = stage.querySelector('.option-card[data-correct="true"]');
      if (correctEl) correctEl.classList.add('is-correct');
    }

    onSelectOption({
      isCorrect,
      chosenWord,
      selectedEl,
    });
  };

  stage.querySelectorAll('.option-card').forEach((el) => {
    el.addEventListener('click', () => handleSelection(el));
  });

  window.__choiceOptionTrigger = (numKey) => {
    const el = stage.querySelector(`.option-card[data-key="${numKey}"]:not(.locked)`);
    if (el) handleSelection(el);
  };
}

/**
 * Renders Blind Recall question screen (active recall without multiple-choice options).
 */
export function renderBlindRecallQuestion({
  question,
  isFlagged,
  onToggleFlag,
  onReveal,
  onSelfGrade,
  autoAudio = true,
}) {
  const stage = document.getElementById('main-stage');
  const wordObj = question.targetWord || {};
  const viGloss = wordObj.vi_gloss || '';
  const enDefs = Array.isArray(wordObj.definitions) ? wordObj.definitions : [];
  const mnemonic = wordObj.mnemonic || '';
  const example = question.example || wordObj.example || null;

  const enDefsHtml = enDefs.length > 0
    ? `<ul class="blind-recall-en-defs">${enDefs.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>`
    : '';

  const mnemonicHtml = mnemonic
    ? `
      <div class="rationale-mnemonic-box">
        <div class="rationale-mnemonic-label">
          <span>Mẹo nhớ từ "${escapeHtml(question.promptWord)}":</span>
        </div>
        <div class="rationale-mnemonic-text">${escapeHtml(mnemonic)}</div>
      </div>
    `
    : '';

  const relationsHtml = renderWordRelationsHtml(wordObj);

  const exampleHtml = example && example.sentence
    ? `
      <div class="rationale-example-box">
        <div class="rationale-example-label">
          <span>Ví dụ ngữ cảnh GRE:</span>
          ${example.domain ? `<span class="domain-pill">${escapeHtml(example.domain)}</span>` : ''}
        </div>
        <div class="rationale-example-sentence">${example.sentence}</div>
        ${example.translation ? `<div class="rationale-example-trans">${escapeHtml(example.translation)}</div>` : ''}
      </div>
    `
    : '';

  stage.innerHTML = `
    <div class="question-viewport animate-fade-in">
      <div class="question-card">
        <div class="question-card-meta">
          <span class="question-domain-tag">${wordObj.group ? `Group ${wordObj.group} - ` : ''}Blind Recall</span>
          <div class="question-card-actions">
            <button id="btn-blind-audio" class="action-chip-btn" title="Phát âm (P)">
              ${ICONS.audio} <span>Nghe (P)</span>
            </button>
            <button id="btn-blind-flag" class="action-chip-btn ${isFlagged ? 'flagged' : ''}" title="Ghi vào Sổ tay câu sai (S)">
              ${ICONS.flag} <span>${isFlagged ? 'Đã ghim (S)' : 'Ghim (S)'}</span>
            </button>
          </div>
        </div>

        <div class="flash-prompt-container">
          ${question.pos ? `<div class="flash-pos-pill">${escapeHtml(question.pos)}</div>` : ''}
          <div class="flash-target-word">
            <span>${escapeHtml(question.promptWord)}</span>
          </div>
        </div>

        <div id="blind-reveal-prompt" class="blind-recall-reveal-wrap">
          <div class="blind-recall-hint">Tự nhớ nghĩa của từ trong đầu trước khi lật đáp án</div>
          <button type="button" id="btn-blind-reveal" class="btn-primary blind-recall-reveal-btn">
            <span>Hiện đáp án</span>
            <span class="keycap">Space</span>
          </button>
        </div>

        <div id="blind-answer-panel" class="blind-recall-answer-panel hidden">
          <div class="blind-recall-meaning-box">
            ${viGloss ? `<div class="blind-recall-vi">${escapeHtml(viGloss)}</div>` : ''}
            ${enDefsHtml}
          </div>
          ${mnemonicHtml}
          ${relationsHtml}
          ${exampleHtml}
          <div class="blind-recall-grade-bar">
            <button type="button" id="btn-blind-forgot" class="blind-grade-btn grade-forgot" data-grade="1">
              <span class="keycap">1</span>
              <span>Quên / Mơ hồ</span>
            </button>
            <button type="button" id="btn-blind-remembered" class="blind-grade-btn grade-remembered" data-grade="2">
              <span class="keycap">2</span>
              <span>Nhớ chắc</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-blind-audio')?.addEventListener('click', () => {
    playPronunciation(question.promptWord);
  });
  document.getElementById('btn-blind-flag')?.addEventListener('click', () => {
    onToggleFlag();
  });

  cancelPendingAutoAudio();
  if (autoAudio && question.promptWord) {
    scheduleAutoAudio(question.promptWord, 120);
  }

  let revealed = false;
  let graded = false;

  const triggerReveal = () => {
    if (revealed) return;
    revealed = true;
    const promptEl = document.getElementById('blind-reveal-prompt');
    const panelEl = document.getElementById('blind-answer-panel');
    if (promptEl) promptEl.classList.add('hidden');
    if (panelEl) {
      panelEl.classList.remove('hidden');
      panelEl.classList.add('animate-fade-in');
    }
    if (onReveal) onReveal();
  };

  const triggerGrade = (gradeKey) => {
    if (!revealed || graded) return;
    graded = true;
    const isCorrect = gradeKey === '2';
    if (onSelfGrade) onSelfGrade({ isCorrect });
  };

  document.getElementById('btn-blind-reveal')?.addEventListener('click', triggerReveal);
  document.getElementById('btn-blind-forgot')?.addEventListener('click', () => triggerGrade('1'));
  document.getElementById('btn-blind-remembered')?.addEventListener('click', () => triggerGrade('2'));

  window.__blindRecallReveal = triggerReveal;
  window.__blindRecallGrade = triggerGrade;
}

/**
 * Renders Reverse Flash Recall question screen.
 * Shows meaning of the word in prompt, 1-4 options are words.
 */
export function renderReverseFlashRecallQuestion({
  question,
  onSelectOption,
  isFlagged,
  onToggleFlag,
}) {
  const stage = document.getElementById('main-stage');
  const hasMixedPos = new Set(
    (question.options || []).map((opt) => opt.pos).filter(Boolean)
  ).size > 1;

  stage.innerHTML = `
    <div class="question-viewport animate-fade-in">
      <div class="question-card">
        <div class="question-card-meta">
          <span class="question-domain-tag">${question.targetWord && question.targetWord.group ? `Group ${question.targetWord.group} - ` : ''}Reverse Flash Recall</span>
          <div class="question-card-actions">
            <button id="btn-reverse-flash-audio" class="action-chip-btn" style="display: none;" title="Phát âm (P)">
              ${ICONS.audio} <span>Nghe (P)</span>
            </button>
            <button id="btn-reverse-flash-flag" class="action-chip-btn ${isFlagged ? 'flagged' : ''}" title="Ghi vào Sổ tay câu sai (S)">
              ${ICONS.flag} <span>${isFlagged ? 'Đã ghim (S)' : 'Ghim (S)'}</span>
            </button>
          </div>
        </div>

        <div class="flash-prompt-container reverse-flash-prompt-container">
          ${!hasMixedPos && question.pos ? `<div class="flash-pos-pill">${escapeHtml(question.pos)}</div>` : ''}
          <div class="reverse-flash-meaning">${escapeHtml(question.promptMeaning)}</div>
          ${question.promptEnDef ? `<div class="reverse-flash-en-def">${escapeHtml(question.promptEnDef)}</div>` : ''}
        </div>

        <div class="options-grid" id="reverse-flash-options-container">
          ${question.options
            .map(
              (opt) => `
            <div class="option-card" data-key="${escapeHtml(opt.keycap)}" data-word="${escapeHtml(opt.word)}" data-correct="${opt.isCorrect}">
              <span class="keycap">${escapeHtml(opt.keycap)}</span>
              <div class="option-card-label">${escapeHtml(opt.word)}</div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div id="flash-feedback-placeholder"></div>
    </div>
  `;

  document.getElementById('btn-reverse-flash-audio')?.addEventListener('click', () => {
    playPronunciation(question.targetWord.word);
  });
  document.getElementById('btn-reverse-flash-flag')?.addEventListener('click', () => {
    onToggleFlag();
  });

  let answered = false;

  const handleSelection = (selectedEl) => {
    if (answered) return;
    answered = true;

    // Reveal audio button
    const audioBtn = document.getElementById('btn-reverse-flash-audio');
    if (audioBtn) {
      audioBtn.style.display = 'inline-flex';
      audioBtn.title = `Phát âm: ${question.targetWord.word} (P)`;
      const span = audioBtn.querySelector('span');
      if (span) span.textContent = `Nghe (${question.targetWord.word}) (P)`;
    }

    // Lock all option cards
    stage.querySelectorAll('.option-card').forEach((c) => c.classList.add('locked'));

    const isCorrect = selectedEl.dataset.correct === 'true';
    const chosenWord = selectedEl.dataset.word;

    if (isCorrect) {
      selectedEl.classList.add('is-correct');
    } else {
      selectedEl.classList.add('is-incorrect');
      // Highlight the correct one
      const correctEl = stage.querySelector('.option-card[data-correct="true"]');
      if (correctEl) correctEl.classList.add('is-correct');
    }

    onSelectOption({
      isCorrect,
      chosenWord,
      selectedEl,
    });
  };

  stage.querySelectorAll('.option-card').forEach((el) => {
    el.addEventListener('click', () => handleSelection(el));
  });

  window.__choiceOptionTrigger = (numKey) => {
    const el = stage.querySelector(`.option-card[data-key="${numKey}"]:not(.locked)`);
    if (el) handleSelection(el);
  };
}

/**
 * Renders Text Completion (TC) question screen.
 */
export function renderTcQuestion({
  question,
  onSelectOption,
  isFlagged,
  onToggleFlag,
}) {
  const stage = document.getElementById('main-stage');

  // Format sentence safely replacing [BLANK] with interactive blank element
  const formattedSentence = escapeHtml(question.sentence).replace(
    /\[BLANK\]/g,
    `<span class="tc-blank" id="tc-sentence-blank">[BLANK]</span>`
  );

  stage.innerHTML = `
    <div class="question-viewport animate-fade-in">
      <div class="question-card">
        <div class="question-card-meta">
          <span class="question-domain-tag">${question.targetWord && question.targetWord.group ? `Group ${question.targetWord.group} - ` : ''}${escapeHtml(question.domain)}</span>
          <div class="question-card-actions">
            <button id="btn-tc-audio" class="action-chip-btn" style="display: none;" title="Phát âm từ đúng (P)">
              ${ICONS.audio} <span>Nghe (P)</span>
            </button>
            <button id="btn-tc-flag" class="action-chip-btn ${isFlagged ? 'flagged' : ''}" title="Ghi vào Sổ tay câu sai (S)">
              ${ICONS.flag} <span>${isFlagged ? 'Đã ghim (S)' : 'Ghim (S)'}</span>
            </button>
          </div>
        </div>

        <div class="tc-sentence">
          ${formattedSentence}
        </div>

        <div class="options-grid" id="tc-options-container">
          ${question.options
            .map(
              (opt) => `
            <div class="option-card" data-key="${escapeHtml(opt.keycap)}" data-word="${escapeHtml(opt.word)}" data-correct="${opt.isCorrect}">
              <span class="keycap">${escapeHtml(opt.keycap)}</span>
              <div class="option-card-text">
                <span class="option-card-label">${escapeHtml(opt.word)}</span>
                <span class="option-card-gloss">${escapeHtml(opt.pos)}</span>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div id="tc-rationale-placeholder"></div>
    </div>
  `;

  document.getElementById('btn-tc-audio')?.addEventListener('click', () => {
    playPronunciation(question.correctWord);
  });
  document.getElementById('btn-tc-flag')?.addEventListener('click', () => {
    onToggleFlag();
  });

  let answered = false;

  const handleSelection = (selectedEl) => {
    if (answered) return;
    answered = true;

    // Reveal audio pronunciation button now that question has been answered
    const audioBtn = document.getElementById('btn-tc-audio');
    if (audioBtn) {
      audioBtn.style.display = 'inline-flex';
      audioBtn.title = `Phát âm: ${question.correctWord} (P)`;
      const span = audioBtn.querySelector('span');
      if (span) span.textContent = `Nghe (${question.correctWord}) (P)`;
    }

    // Lock options
    stage.querySelectorAll('.option-card').forEach((c) => c.classList.add('locked'));

    const isCorrect = selectedEl.dataset.correct === 'true';
    const chosenWord = selectedEl.dataset.word;
    const blankEl = document.getElementById('tc-sentence-blank');

    if (blankEl) {
      blankEl.textContent = chosenWord;
      blankEl.classList.add(isCorrect ? 'filled-correct' : 'filled-incorrect');
    }

    if (isCorrect) {
      selectedEl.classList.add('is-correct');
    } else {
      selectedEl.classList.add('is-incorrect');
      const correctEl = stage.querySelector('.option-card[data-correct="true"]');
      if (correctEl) correctEl.classList.add('is-correct');
    }

    question.chosenWord = chosenWord;

    onSelectOption({
      isCorrect,
      chosenWord,
    });
  };

  stage.querySelectorAll('.option-card').forEach((el) => {
    el.addEventListener('click', () => handleSelection(el));
  });

  window.__choiceOptionTrigger = (numKey) => {
    const el = stage.querySelector(`.option-card[data-key="${numKey}"]:not(.locked)`);
    if (el) handleSelection(el);
  };
}

/**
 * Shows the Hybrid Rationale card for TC question.
 */
export function renderTcRationale({ question, isCorrect, chosenWord, onContinue, autoAudio = true }) {
  const container = document.getElementById('tc-rationale-placeholder');
  if (!container) return;

  const viewport = document.querySelector('.question-viewport');
  if (viewport) viewport.classList.add('has-rationale');

  const statusBadge = typeof isCorrect === 'boolean'
    ? (isCorrect
        ? `<span class="badge badge-green">Chính xác!</span>`
        : `<span class="badge badge-red">Chưa chính xác</span>`)
    : '';

  const selectedWord = chosenWord || question.chosenWord;

  container.innerHTML = `
    <div class="rationale-container animate-fade-in" style="margin-top: 12px;">
      <div class="rationale-header">
        <div class="rationale-title">
          ${ICONS.book}
          ${statusBadge}
          <span>Phân tích Ngữ cảnh</span>
          <span class="badge badge-green" style="margin-left: 6px;">Đáp án: ${escapeHtml(question.correctWord)}</span>
          <button id="btn-tc-rationale-audio" class="action-chip-btn" style="margin-left: 6px; padding: 2px 8px;" title="Nghe phát âm: ${escapeHtml(question.correctWord)}">
            ${ICONS.audio} <span>Nghe</span>
          </button>
        </div>
      </div>

      <div class="rationale-clue-box">
        <div class="rationale-clue-label">Manh mối ngữ cảnh (Clue):</div>
        <div>"${escapeHtml(question.clue)}"</div>
      </div>

      <div class="rationale-text">
        ${escapeHtml(question.rationale)}
      </div>

      ${(question.targetWord && question.targetWord.mnemonic) || (question.options && question.options.find(o => o.isCorrect && o.mnemonic)?.mnemonic) ? `
        <div class="rationale-mnemonic-box">
          <div class="rationale-mnemonic-label">
            <span>Mẹo nhớ từ "${escapeHtml(question.correctWord)}":</span>
          </div>
          <div class="rationale-mnemonic-text">
            ${escapeHtml((question.targetWord && question.targetWord.mnemonic) || question.options.find(o => o.isCorrect)?.mnemonic)}
          </div>
        </div>
      ` : ''}

      ${renderWordRelationsHtml(question.targetWord)}

      <div style="font-weight: 700; font-size: 13px; color: var(--text-title); margin-top: 10px; margin-bottom: 6px;">
        Tra cứu nghĩa 4 lựa chọn:
      </div>

      <div class="vocab-lookup-grid">
        ${question.options
          .map((opt) => {
            const isSelectedWrong =
              !isCorrect &&
              selectedWord &&
              opt.word.toLowerCase() === selectedWord.toLowerCase();
            const highlightClass = opt.isCorrect
              ? 'highlight-correct'
              : (isSelectedWrong ? 'highlight-incorrect' : '');

            return `
          <div class="vocab-lookup-item ${highlightClass}">
            <div class="lookup-word-row">
              <span class="lookup-word">${escapeHtml(opt.word)}${isSelectedWrong ? ' (Đã chọn)' : ''}</span>
              <button class="lookup-audio-btn" data-word="${escapeHtml(opt.word)}" title="Nghe phát âm: ${escapeHtml(opt.word)}">
                ${ICONS.audio}
              </button>
            </div>
            <span class="lookup-pos">${escapeHtml(opt.pos)}</span>
            <span class="lookup-vi">${escapeHtml(opt.vi_gloss || '')}</span>
            ${opt.mnemonic ? `<div class="lookup-mnemonic-mini">${escapeHtml(opt.mnemonic)}</div>` : ''}
            <span class="lookup-en">${escapeHtml(opt.definition || '')}</span>
          </div>
        `;
          })
          .join('')}
      </div>

      <div class="session-footer-bar">
        <button id="btn-tc-continue" class="btn-primary">
          Tiếp tục <span class="keycap" style="background: rgba(255,255,255,0.2); color: white; border-color: transparent;">Space</span>
        </button>
      </div>
    </div>
  `;

  document.getElementById('btn-tc-continue')?.addEventListener('click', onContinue);
  document.getElementById('btn-tc-rationale-audio')?.addEventListener('click', () => {
    playPronunciation(question.correctWord);
  });
  container.querySelectorAll('.lookup-audio-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      playPronunciation(btn.dataset.word);
    });
  });

  cancelPendingAutoAudio();
  // Tự động phát âm từ đáp án đúng khi hiển thị phân tích/đáp án câu TC (trì hoãn 120ms để render mượt mà)
  if (autoAudio && question.correctWord) {
    scheduleAutoAudio(question.correctWord, 120);
  }

  // Scroll explanation cleanly into view without colliding mid-animation
  requestAnimationFrame(() => {
    const mainStage = document.getElementById('main-stage');
    if (mainStage && container) {
      const targetScroll = container.offsetTop - 12;
      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      mainStage.scrollTo({ top: Math.max(0, targetScroll), behavior: prefersReduced ? 'auto' : 'smooth' });
    }
  });
}

/**
 * Shows definition feedback and answer key for Flash Recall & Reverse Flash Recall questions.
 */
export function renderFlashFeedback({ question, isCorrect = false, chosenWord = null, example = null, autoAudio = false, onContinue }) {
  const container = document.getElementById('flash-feedback-placeholder');
  if (!container) return;

  const viewport = document.querySelector('.question-viewport');
  if (viewport) viewport.classList.add('has-rationale');

  const statusBadge = isCorrect
    ? `<span class="badge badge-green">Chính xác!</span>`
    : `<span class="badge badge-red">Chưa chính xác</span>`;

  const displayAnswerWord = question.targetWord ? question.targetWord.word : (question.promptWord || '');
  const targetViGloss = (question.targetWord && question.targetWord.vi_gloss) || '';
  const targetEnDef = (question.targetWord && question.targetWord.definitions && question.targetWord.definitions[0]) || (question.targetWord && question.targetWord.definition) || '';

  // 1 Example sentence + meaning for the target word
  const wordExample = example || question.example || (question.targetWord && question.targetWord.example) || null;
  let exampleHtml = '';
  if (wordExample && wordExample.sentence) {
    exampleHtml = `
      <div class="rationale-example-box">
        <div class="rationale-example-label">
          <span>Ví dụ ngữ cảnh GRE:</span>
          ${wordExample.domain ? `<span class="domain-pill">${escapeHtml(wordExample.domain)}</span>` : ''}
        </div>
        <div class="rationale-example-sentence">
          ${wordExample.sentence}
        </div>
        ${wordExample.translation ? `
          <div class="rationale-example-trans">
            ${escapeHtml(wordExample.translation)}
          </div>
        ` : ''}
      </div>
    `;
  }

  const targetMnemonic = (question.targetWord && question.targetWord.mnemonic) || (question.options && question.options.find(o => o.isCorrect && o.mnemonic)?.mnemonic) || '';
  const mnemonicBoxHtml = targetMnemonic ? `
    <div class="rationale-mnemonic-box">
      <div class="rationale-mnemonic-label">
        <span>Mẹo nhớ từ "${escapeHtml(displayAnswerWord)}":</span>
      </div>
      <div class="rationale-mnemonic-text">
        ${escapeHtml(targetMnemonic)}
      </div>
    </div>
  ` : '';

  const relationsBoxHtml = renderWordRelationsHtml(question.targetWord);

  let optionsLookupHtml = '';
  if (Array.isArray(question.options) && question.options.length > 0) {
    // Hiển thị đầy đủ cả 4 lựa chọn từ + nghĩa cho cả FLASH và REVERSE_FLASH
    optionsLookupHtml = `
      ${mnemonicBoxHtml}
      ${relationsBoxHtml}
      <div style="font-weight: 700; font-size: 13px; color: var(--text-title); margin-top: 10px; margin-bottom: 6px;">
        Tra cứu nghĩa 4 lựa chọn:
      </div>
      <div class="vocab-lookup-grid">
        ${question.options
          .map((opt) => {
            const isSelectedWrong =
              !isCorrect &&
              chosenWord &&
              opt.word &&
              opt.word.toLowerCase() === chosenWord.toLowerCase();
            const highlightClass = opt.isCorrect
              ? 'highlight-correct'
              : (isSelectedWrong ? 'highlight-incorrect' : '');

            return `
          <div class="vocab-lookup-item ${highlightClass}">
            <div class="lookup-word-row">
              <span class="lookup-word">${escapeHtml(opt.word)}${isSelectedWrong ? ' (Đã chọn)' : ''}</span>
              <button class="lookup-audio-btn" data-word="${escapeHtml(opt.word)}" title="Nghe phát âm: ${escapeHtml(opt.word)}">
                ${ICONS.audio}
              </button>
            </div>
            <span class="lookup-pos">${escapeHtml(opt.pos || '')}</span>
            <span class="lookup-vi">${escapeHtml(opt.vi_gloss || '')}</span>
            ${opt.mnemonic ? `<div class="lookup-mnemonic-mini">${escapeHtml(opt.mnemonic)}</div>` : ''}
            <span class="lookup-en">${escapeHtml(opt.definition || '')}</span>
          </div>
        `;
          })
          .join('')}
      </div>
    `;
  } else {
    // Fallback nếu không có question.options
    let wrongOptionCardHtml = '';
    if (!isCorrect && chosenWord && chosenWord.toLowerCase() !== displayAnswerWord.toLowerCase() && question.options) {
      const wrongOpt = question.options.find((o) => o.word && o.word.toLowerCase() === chosenWord.toLowerCase());
      if (wrongOpt) {
        wrongOptionCardHtml = `
          <div class="vocab-lookup-item highlight-incorrect">
            <div class="lookup-word-row">
              <span class="lookup-word">${wrongOpt.word} (Đã chọn)</span>
              <button class="lookup-audio-btn" data-word="${wrongOpt.word}" title="Nghe phát âm: ${wrongOpt.word}">
                ${ICONS.audio}
              </button>
            </div>
            <span class="lookup-pos">${wrongOpt.pos || ''}</span>
            <span class="lookup-vi">${wrongOpt.vi_gloss || ''}</span>
            <span class="lookup-en">${wrongOpt.definition || ''}</span>
          </div>
        `;
      }
    }

    optionsLookupHtml = `
      <div class="vocab-lookup-grid">
        <div class="vocab-lookup-item highlight-correct">
          <div class="lookup-word-row">
            <span class="lookup-word">${displayAnswerWord}</span>
            <button class="lookup-audio-btn" data-word="${displayAnswerWord}" title="Nghe phát âm: ${displayAnswerWord}">
              ${ICONS.audio}
            </button>
          </div>
          <span class="lookup-pos">${question.targetWord ? question.targetWord.pos : (question.pos || '')}</span>
          <span class="lookup-vi">${question.targetWord ? question.targetWord.vi_gloss : ''}</span>
          <span class="lookup-en">${(question.targetWord && question.targetWord.definitions && question.targetWord.definitions[0]) || ''}</span>
        </div>
        ${wrongOptionCardHtml}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="rationale-container animate-fade-in" style="margin-top: 12px;">
      <div class="rationale-header">
        <div class="rationale-title">
          ${ICONS.book}
          ${statusBadge}
          <span>Đáp án:</span>
          <span class="badge badge-green" style="margin-left: 6px;">${escapeHtml(displayAnswerWord)}</span>
          <button id="btn-flash-feedback-audio" class="action-chip-btn" style="margin-left: 6px; padding: 2px 8px;" title="Nghe phát âm: ${escapeHtml(displayAnswerWord)}">
            ${ICONS.audio} <span>Nghe</span>
          </button>
        </div>
      </div>

      ${(targetViGloss || targetEnDef) ? `
        <div class="rationale-answer-summary" style="margin-top: 8px; margin-bottom: 10px; font-size: 13.5px; line-height: 1.45; color: var(--text-body);">
          ${targetViGloss ? `<span style="font-weight: 600; color: var(--accent-color);">${escapeHtml(targetViGloss)}</span>` : ''}
          ${targetViGloss && targetEnDef ? `<span style="color: var(--text-muted); margin: 0 5px;">—</span>` : ''}
          ${targetEnDef ? `<span style="color: var(--text-muted); font-style: italic;">${escapeHtml(targetEnDef)}</span>` : ''}
        </div>
      ` : ''}

      ${exampleHtml}

      ${optionsLookupHtml}

      <div class="session-footer-bar">
        <button id="btn-flash-continue" class="btn-primary">
          Tiếp tục <span class="keycap" style="background: rgba(255,255,255,0.2); color: white; border-color: transparent;">Space</span>
        </button>
      </div>
    </div>
  `;

  document.getElementById('btn-flash-continue')?.addEventListener('click', onContinue);
  document.getElementById('btn-flash-feedback-audio')?.addEventListener('click', () => {
    playPronunciation(displayAnswerWord);
  });
  container.querySelectorAll('.lookup-audio-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      playPronunciation(btn.dataset.word);
    });
  });

  cancelPendingAutoAudio();
  if (autoAudio && displayAnswerWord) {
    scheduleAutoAudio(displayAnswerWord, 120);
  }

  requestAnimationFrame(() => {
    const mainStage = document.getElementById('main-stage');
    if (mainStage && container) {
      const targetScroll = container.offsetTop - 12;
      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      mainStage.scrollTo({ top: Math.max(0, targetScroll), behavior: prefersReduced ? 'auto' : 'smooth' });
    }
  });
}

export const renderFlashMistakeFeedback = renderFlashFeedback;

/**
 * Renders the Session Summary screen.
 */
export function renderSessionSummary({ metrics, todaySessions = 0, onRestartSession, onReturnHome, onUnlockNextGroup }) {
  const stage = document.getElementById('main-stage');
  const progressHeader = document.getElementById('session-progress-header');
  if (progressHeader) progressHeader.style.display = 'none';

  const isAllDue = Boolean(metrics.isAllDueSession);

  stage.innerHTML = `
    <div class="summary-container animate-fade-in">
      <div class="summary-header">
        <div class="summary-title">${isAllDue ? 'Hoàn tất Tổng ôn tập tới hạn!' : 'Hoàn thành Phiên học!'}</div>
        <div class="summary-subtitle">
          ${
            isAllDue
              ? 'Tất cả các từ vựng đến hạn trên toàn bộ các Group đã được củng cố và kéo dài chu kỳ ghi nhớ SRS.'
              : `${todaySessions > 0 ? `Bạn đã hoàn thành <strong>${todaySessions} phiên</strong> hôm nay. ` : ''}Dữ liệu tiến độ SRS đã được tự động lưu vào bộ nhớ trình duyệt.`
          }
        </div>
      </div>

      <div class="summary-stats-grid">
        <div class="stat-card">
          <div class="stat-value" style="color: ${metrics.accuracy >= uiConfig.summary_high_accuracy_threshold ? 'var(--success-border)' : 'var(--text-title)'};">
            ${metrics.accuracy}%
          </div>
          <div class="stat-label">Độ chính xác</div>
        </div>

        <div class="stat-card">
          <div class="stat-value">${metrics.avgResponseSec}s</div>
          <div class="stat-label">Tốc độ phản xạ</div>
        </div>

        <div class="stat-card">
          <div class="stat-value" style="color: var(--accent-color);">${metrics.promotedCount}</div>
          <div class="stat-label">Từ thăng cấp</div>
        </div>

        <div class="stat-card">
          <div class="stat-value">${isAllDue ? `${metrics.correctCount}/${metrics.totalAnswered}` : `${metrics.groupMasteryPercent}%`}</div>
          <div class="stat-label">${isAllDue ? 'Từ tới hạn hoàn thành' : 'Tiến độ Group'}</div>
        </div>
      </div>

      ${
        metrics.canUnlockNext
          ? `
        <div style="background-color: var(--success-bg); border: 1px solid var(--success-border); border-radius: var(--radius-md); padding: 16px; text-align: center; margin-bottom: 24px;">
          <div style="font-weight: 700; color: var(--success-text); font-size: 15px; margin-bottom: 4px;">
            Đã mở khóa Group ${metrics.nextGroup}!
          </div>
          <div style="font-size: 13px; color: var(--success-text);">
            Bạn đã nạp toàn bộ ${generationConfig.words_per_group} từ vựng trong Group này và sẵn sàng cho Group tiếp theo.
          </div>
          <button id="btn-unlock-next-group" class="btn-primary" style="margin-top: 12px; background-color: var(--success-border);">
            Chuyển sang Group ${metrics.nextGroup} ngay
          </button>
        </div>
      `
          : metrics.isAllCompleted
          ? `
        <div style="background-color: var(--success-bg); border: 1px solid var(--success-border); border-radius: var(--radius-md); padding: 16px; text-align: center; margin-bottom: 24px;">
          <div style="font-weight: 700; color: var(--success-text); font-size: 16px; margin-bottom: 4px;">
            Chúc mừng! Bạn đã hoàn thành toàn bộ ${generationConfig.total_groups} Groups!
          </div>
          <div style="font-size: 13px; color: var(--success-text);">
            Bạn đã thành thạo toàn bộ ${generationConfig.total_groups * generationConfig.words_per_group} từ vựng GRE cốt lõi. Hãy tiếp tục duy trì chu kỳ ôn tập hàng ngày!
          </div>
        </div>
      `
          : ''
      }

      <div class="summary-actions">
        <button id="btn-summary-home" class="btn-secondary" title="Về Danh sách Groups (Trang chủ)">
          ${ICONS.grid} <span>Về Danh sách Groups</span>
        </button>
        <button id="btn-summary-restart" class="btn-primary">
          ${ICONS.arrowRight} ${isAllDue ? 'Tiếp tục Ôn tập' : 'Luyện tiếp phiên mới'}
        </button>
      </div>
    </div>
  `;

  document.getElementById('btn-summary-home')?.addEventListener('click', onReturnHome);
  document.getElementById('btn-summary-restart')?.addEventListener('click', onRestartSession);
  document.getElementById('btn-unlock-next-group')?.addEventListener('click', onUnlockNextGroup);
}

/**
 * Displays a non-intrusive floating toast notification.
 */
export function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast-notification toast-${type} animate-fade-in`;
  toast.innerHTML = `
    <div class="toast-content">
      <span>${escapeHtml(message)}</span>
    </div>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast-hide');
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, uiConfig.toast_duration_ms);
}

/**
 * Renders the Pre-Session New Word Flashcard screen.
 */
export function renderNewWordPreviewScreen({
  word,
  example,
  currentIndex,
  totalWords,
  group,
  isFlagged = false,
  theme = 'dark',
  autoAudio = true,
  onPrev,
  onNext,
  onSkip,
  onToggleFlag,
  onExit,
  onThemeToggle,
  onAudioToggle,
}) {
  const mainStage = document.getElementById('main-stage');
  const progressHeader = document.getElementById('session-progress-header');

  if (progressHeader) {
    progressHeader.style.display = 'flex';
    const MAX_SEGMENTS_THRESHOLD = uiConfig.max_progress_segments_threshold;
    let trackHtml = '';

    if (totalWords > MAX_SEGMENTS_THRESHOLD) {
      const completedPercent = totalWords > 0 ? (currentIndex / totalWords) * 100 : 0;
      const currentCardPercent = totalWords > 0 ? Math.min((1 / totalWords) * 100, Math.max(0, 100 - completedPercent)) : 0;
      trackHtml = `
        <div class="session-progress-track is-continuous" title="Tiến độ: ${Math.round(((currentIndex + 1) / totalWords) * 100)}%">
          <div class="continuous-fill fill-correct" style="width: ${completedPercent}%;"></div>
          <div class="continuous-fill fill-active" style="width: ${currentCardPercent}%;"></div>
        </div>
      `;
    } else {
      let segmentsHtml = '';
      for (let i = 0; i < totalWords; i++) {
        let statusClass = '';
        if (i === currentIndex) {
          statusClass = 'active';
        } else if (i < currentIndex) {
          statusClass = 'correct';
        }
        segmentsHtml += `<div class="progress-segment ${statusClass}" id="prev-seg-${i}"></div>`;
      }
      const dynamicGap = totalWords > 20 ? '2px' : (totalWords > 12 ? '3px' : '4px');
      trackHtml = `
        <div class="session-progress-track" style="gap: ${dynamicGap};">
          ${segmentsHtml}
        </div>
      `;
    }

    const isDark = theme === 'dark';
    progressHeader.innerHTML = `
      <div class="session-progress-left">
        <button id="session-home-btn" class="session-home-btn brand-logo-icon" title="Về Danh sách Groups (Trang chủ)" aria-label="Về Danh sách Groups">G</button>
        <span class="badge badge-blue" style="font-size: 11px; font-weight: 700;">Làm quen từ mới</span>
        <span class="session-counter-text">Thẻ ${currentIndex + 1}/${totalWords}</span>
      </div>
      ${trackHtml}
      <div class="session-progress-right">
        <button id="session-audio-btn" class="icon-btn session-theme-toggle" title="${autoAudio ? 'Tắt tự động phát âm' : 'Bật tự động phát âm'}">
          ${autoAudio ? ICONS.audio : ICONS.audioMuted}
        </button>
        <button id="session-theme-btn" class="icon-btn session-theme-toggle" title="${isDark ? 'Giao diện Sáng' : 'Giao diện Tối'}">
          ${isDark ? ICONS.sun : ICONS.moon}
        </button>
        <button id="btn-exit-session" class="icon-btn" title="Thoát phiên (Esc)">
          ${ICONS.close}
        </button>
      </div>
    `;

    document.getElementById('session-home-btn')?.addEventListener('click', onExit);
    document.getElementById('btn-exit-session')?.addEventListener('click', onExit);
    document.getElementById('session-theme-btn')?.addEventListener('click', onThemeToggle);
    document.getElementById('session-audio-btn')?.addEventListener('click', onAudioToggle);
  }

  // Word definitions list
  const defsList = word.definitions || [];
  const definitionsHtml = defsList.length > 0
    ? `
      <div class="flashcard-section">
        <div class="flashcard-section-label">Định nghĩa tiếng Anh</div>
        <ul class="flashcard-en-list">
          ${defsList.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
        </ul>
      </div>
    `
    : '';

  // GRE Context Example
  const exampleHtml = example
    ? `
      <div class="flashcard-section flashcard-example-section">
        <div class="flashcard-section-label">
          <span>Ví dụ câu thực tế GRE</span>
          ${example.domain ? `<span class="domain-pill">${escapeHtml(example.domain)}</span>` : ''}
        </div>
        <div class="flashcard-sentence-text">${example.sentence}</div>
        ${example.translation ? `<div class="flashcard-sentence-trans">${escapeHtml(example.translation)}</div>` : ''}
      </div>
    `
    : '';

  // Synonyms and Antonyms
  const synonyms = word.synonyms || [];
  const antonyms = word.antonyms || [];
  const hasTags = synonyms.length > 0 || antonyms.length > 0;
  const tagsHtml = hasTags
    ? `
      <div class="flashcard-tags-row">
        ${
          synonyms.length > 0
            ? `
          <div class="flashcard-tag-group">
            <span class="flashcard-tag-label">Đồng nghĩa:</span>
            <div class="flashcard-tag-pills">
              ${synonyms.map((s) => `<span class="tag-pill tag-syn">${escapeHtml(s)}</span>`).join('')}
            </div>
          </div>
        `
            : ''
        }
        ${
          antonyms.length > 0
            ? `
          <div class="flashcard-tag-group">
            <span class="flashcard-tag-label">Trái nghĩa:</span>
            <div class="flashcard-tag-pills">
              ${antonyms.map((a) => `<span class="tag-pill tag-ant">${escapeHtml(a)}</span>`).join('')}
            </div>
          </div>
        `
            : ''
        }
      </div>
    `
    : '';

  // Related Word Forms
  const forms = word.forms || {};
  const formsList = [];
  if (forms.noun && forms.noun.length > 0) formsList.push({ pos: 'noun', words: forms.noun.join(', ') });
  if (forms.verb && forms.verb.length > 0) formsList.push({ pos: 'verb', words: forms.verb.join(', ') });
  if (forms.adj && forms.adj.length > 0) formsList.push({ pos: 'adj', words: forms.adj.join(', ') });
  if (forms.adv && forms.adv.length > 0) formsList.push({ pos: 'adv', words: forms.adv.join(', ') });

  const formsHtml = formsList.length > 0
    ? `
      <div class="flashcard-forms-row">
        <span class="flashcard-tag-label">Họ từ liên quan:</span>
        <div class="flashcard-forms-pills">
          ${formsList.map((f) => `<span class="form-pill"><strong class="form-pos">${escapeHtml(f.pos)}:</strong> ${escapeHtml(f.words)}</span>`).join('')}
        </div>
      </div>
    `
    : '';

  const isLastCard = currentIndex >= totalWords - 1;

  mainStage.innerHTML = `
    <div class="question-viewport animate-fade-in">
      <div class="flashcard-preview-container">
        
        <div class="flashcard-meta-row">
          <div class="flashcard-meta-left">
            <span class="badge badge-blue">Group ${group} &bull; TỪ MỚI (Level 0)</span>
            <span class="flashcard-step-badge">Thẻ ${currentIndex + 1} / ${totalWords}</span>
          </div>
          <div class="question-card-actions">
            <button id="btn-preview-audio" class="action-chip-btn" title="Phát âm (P)">
              ${ICONS.audio} <span>Nghe (P)</span>
            </button>
            <button id="btn-preview-flag" class="action-chip-btn ${isFlagged ? 'flagged' : ''}" title="Ghi vào Sổ tay câu sai (S)">
              ${ICONS.flag} <span>${isFlagged ? 'Đã ghim (S)' : 'Ghim (S)'}</span>
            </button>
          </div>
        </div>

        <div class="flashcard-main-card">
          <div class="flashcard-word-header">
            <div class="flashcard-word-title-group">
              <h1 class="flashcard-word-text">${escapeHtml(word.word)}</h1>
              <span class="flash-pos-pill">${escapeHtml(word.pos)}</span>
            </div>
            <button id="btn-preview-audio-main" class="flashcard-audio-fab" title="Phát âm: ${escapeHtml(word.word)}">
              ${ICONS.audio}
            </button>
          </div>

          <div class="flashcard-vi-box">
            <div class="flashcard-section-label">
              ${ICONS.book} <span>Nghĩa tiếng Việt</span>
            </div>
            <div class="flashcard-vi-text">${escapeHtml(word.vi_gloss)}</div>
          </div>

          ${word.mnemonic ? `
            <div class="flashcard-section flashcard-mnemonic-section">
              <div class="flashcard-section-label">
                <span>Mẹo nhớ & Gốc từ</span>
                <span class="mnemonic-badge-tag">Gợi ý phản xạ</span>
              </div>
              <div class="flashcard-mnemonic-text">
                ${escapeHtml(word.mnemonic)}
              </div>
            </div>
          ` : ''}

          ${definitionsHtml}
          ${exampleHtml}
          ${tagsHtml}
          ${formsHtml}
        </div>

        <div class="flashcard-footer-controls">
          <div class="flashcard-footer-left">
            <button id="btn-preview-prev" class="btn-secondary ${currentIndex === 0 ? 'disabled' : ''}" ${currentIndex === 0 ? 'disabled' : ''} title="Từ trước (Mũi tên trái ←)">
              &larr; <span>Từ trước</span>
            </button>
          </div>

          <div class="flashcard-footer-center">
            <span class="preview-shortcut-hint">
              Phím <span class="keycap">Space</span> hoặc <span class="keycap">&rarr;</span> chuyển tiếp &bull; <span class="keycap">P</span> phát âm
            </span>
          </div>

          <div class="flashcard-footer-right">
            ${
              !isLastCard
                ? `<button id="btn-preview-next" class="btn-primary" title="Từ tiếp theo (Space / Enter)">
                     <span>Tiếp theo</span> <span class="keycap" style="background: rgba(255,255,255,0.25); color: #fff; border-color: transparent;">Space</span> &rarr;
                   </button>`
                : `<button id="btn-preview-start-session" class="btn-primary btn-start-practice" title="Bắt đầu bài tập (Space / Enter)">
                     ${ICONS.bolt} <span>Bắt đầu làm bài</span> <span class="keycap" style="background: rgba(255,255,255,0.25); color: #fff; border-color: transparent;">Space</span>
                   </button>`
            }
          </div>
        </div>

        <div class="flashcard-skip-row">
          <button id="btn-preview-skip" class="skip-preview-link" title="Bỏ qua làm quen từ mới và vào bài tập ngay">
            Bỏ qua làm quen &bull; Vào làm bài trắc nghiệm ngay
          </button>
        </div>

      </div>
    </div>
  `;

  document.getElementById('btn-preview-prev')?.addEventListener('click', onPrev);
  document.getElementById('btn-preview-next')?.addEventListener('click', onNext);
  document.getElementById('btn-preview-start-session')?.addEventListener('click', onNext);
  document.getElementById('btn-preview-skip')?.addEventListener('click', onSkip);
  document.getElementById('btn-preview-audio')?.addEventListener('click', () => playPronunciation(word.word));
  document.getElementById('btn-preview-audio-main')?.addEventListener('click', () => playPronunciation(word.word));
  document.getElementById('btn-preview-flag')?.addEventListener('click', onToggleFlag);

  if (mainStage) {
    mainStage.scrollTop = 0;
  }

  cancelPendingAutoAudio();
  // Tự động phát âm từ mới khi lướt thẻ (trì hoãn 100ms để transition mượt mà)
  if (autoAudio && word.word) {
    scheduleAutoAudio(word.word, 100);
  }
}

