/**
 * Application Entry Point & Global Orchestrator
 * System: LearnGRE Zero-Friction Desktop-Web App
 */

import { APP_CONFIG, CONFIG_LOAD_STATUS } from './config.js';
import {
  loadProgressData,
  saveProgressData,
  scheduleSaveProgressData,
  ensureWordRecord,
  isBackupDue,
  exportProgressJson,
  importProgressJson,
  encodeProgressCode,
  decodeProgressCode,
  recordCompletedSession,
  recordDailyActivity,
  countDueWords,
  getQuestionModesSummary,
} from './storage.js';
import { warmDistractorIndex } from './distractor.js';
import { evaluateWordAnswer } from './srs.js';
import { SessionManager } from './session.js';

const generationConfig = APP_CONFIG.generation || {};
const uiConfig = APP_CONFIG.ui || {};
const audioDefaults = uiConfig.audio_defaults || {};
const sessionConfig = APP_CONFIG.session || {};
const pathsConfig = APP_CONFIG.paths || {};
import {
  playPronunciation,
  renderTopBar,
  renderSidebarGroups,
  renderGroupDashboard,
  renderOverviewDashboard,
  renderErrorNotebook,
  renderSessionProgressHeader,
  updateProgressSegment,
  applyStreakAccent,
  renderSpeedMatchQuestion,
  renderFlashRecallQuestion,
  renderReverseFlashRecallQuestion,
  renderBlindRecallQuestion,
  renderTcQuestion,
  renderTcRationale,
  renderFlashFeedback,
  renderFlashMistakeFeedback,
  renderSessionSummary,
  renderThemeButton,
  renderAudioButton,
  stopCountdownTimer,
  syncDueReviewDisplays,
  showToast,
  renderNewWordPreviewScreen,
  updateSpeechPreferences,
  getAvailableEnglishVoices,
  cancelPendingAutoAudio,
  ICONS,
} from './ui.js';

class AppController {
  constructor() {
    this.vocabList = [];
    this.vocabById = new Map();
    this.vocabByWordList = new Map();
    this.vocabByGroup = new Map();
    this.questionTemplates = [];
    this.questionsByTargetId = new Map();
    this.templatesReadyPromise = null;
    this.flushTemplatesSync = false;
    this.storageData = loadProgressData();
    this.currentGroup = this.storageData.progression.current_group || generationConfig.default_group;
    this.activeSession = null;
    this.currentQuestionState = null;
    this.currentView = 'dashboard'; // 'dashboard' (default) | 'overview' | 'session' | 'errors'
    this.questionStartTime = 0;
    this.isWaitingForContinue = false;
    this.blindRecallRevealed = false;
    this.blindRecallRevealElapsedMs = 0;
    this.isPreviewingNewWords = false;
    this.previewWordList = [];
    this.currentPreviewIndex = 0;
    this.sidebarSearchQuery = '';
    this.dueRefreshTimerId = null;
  }

  async init() {
    this.bindGlobalEvents();
    this.bindSplitResizer();
    this.applySidebarWidth();

    // Apply stored theme from config defaults
    const initialTheme = this.storageData.ui_prefs.theme || uiConfig.default_theme;
    this.applyTheme(initialTheme);

    // Initialize speech synthesis preferences from config defaults
    updateSpeechPreferences({
      volume: this.storageData.ui_prefs.audio_volume ?? audioDefaults.volume,
      rate: this.storageData.ui_prefs.audio_rate ?? audioDefaults.rate,
      pitch: this.storageData.ui_prefs.audio_pitch ?? audioDefaults.pitch,
      preferredVoiceName: this.storageData.ui_prefs.preferred_voice_name ?? audioDefaults.preferred_voice_name ?? '',
    });

    // Apply initial streak accent color
    applyStreakAccent(this.storageData.progression.daily_streak || 1);

    // Check backup due status
    renderTopBar(this.storageData, isBackupDue(this.storageData.last_backup));

    // Load Data (renders immediately once vocab.jsonl is ready; templates parse in background)
    const dataLoaded = await this.loadDataFiles();
    if (!dataLoaded) {
      return;
    }

    // Render initial view immediately and scroll sidebar to the current active group
    this.renderSidebar(this.sidebarSearchQuery, { scrollToActive: true });
    this.renderCurrentView();
    this.startDueRefreshLoop();

    // Pre-warm distractor index shortly after first paint so initial render stays responsive
    setTimeout(() => {
      warmDistractorIndex(this.vocabList);
    }, 30);
  }

  /**
   * Parses JSONL text without intermediate split/map/filter array allocations.
   */
  parseJsonlLines(text, onRecord) {
    let start = 0;
    const len = text.length;
    while (start < len) {
      let end = text.indexOf('\n', start);
      if (end === -1) end = len;
      const line = text.slice(start, end).trim();
      if (line.length > 0) {
        onRecord(JSON.parse(line));
      }
      start = end + 1;
    }
  }

  /**
   * Parses question_templates.jsonl in ~6ms main-thread chunks to avoid freezing weak CPUs,
   * or flushes remaining lines immediately if a session starts before background parsing finishes.
   */
  async parseTemplatesChunked(text) {
    let start = 0;
    const len = text.length;
    const templates = this.questionTemplates;
    const byTarget = this.questionsByTargetId;

    while (start < len) {
      const sliceStartTime = this.flushTemplatesSync ? 0 : performance.now();
      let processedInSlice = 0;

      while (start < len) {
        let end = text.indexOf('\n', start);
        if (end === -1) end = len;
        const line = text.slice(start, end).trim();
        start = end + 1;

        if (line.length > 0) {
          const item = JSON.parse(line);
          templates.push(item);
          let list = byTarget.get(item.target_id);
          if (!list) {
            list = [];
            byTarget.set(item.target_id, list);
          }
          list.push(item);
        }

        processedInSlice++;
        if (!this.flushTemplatesSync && (processedInSlice & 63) === 0) {
          if (performance.now() - sliceStartTime >= 6) {
            break;
          }
        }
      }

      if (start < len && !this.flushTemplatesSync) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  /**
   * Fetches a resource with one retry on transient network/abort errors.
   */
  async fetchTextWithRetry(url, maxAttempts = 2) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} while loading ${url}`);
        }
        return await res.text();
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
    }
    throw lastError;
  }

  /**
   * Loads vocab.jsonl immediately and question_templates.jsonl in the background.
   */
  async loadDataFiles() {
    try {
      if (CONFIG_LOAD_STATUS.failed) {
        throw CONFIG_LOAD_STATUS.error || new Error('Configuration file could not be loaded.');
      }
      const vocabPath = pathsConfig.vocab_jsonl;
      const questionsPath = pathsConfig.question_templates_jsonl;

      // Start both fetches in parallel, but don't block first paint on the 8.26 MB templates file
      const vocabPromise = this.fetchTextWithRetry(vocabPath);
      const questionsPromise = this.fetchTextWithRetry(questionsPath)
        .then((text) => this.parseTemplatesChunked(text))
        .catch((err) => {
          console.warn('Could not load question_templates.jsonl:', err);
        });

      this.templatesReadyPromise = questionsPromise;

      const vocabText = await vocabPromise;
      this.vocabList = [];
      this.vocabById.clear();
      this.vocabByWordList.clear();
      this.vocabByGroup.clear();

      this.parseJsonlLines(vocabText, (wordObj) => {
        this.vocabList.push(wordObj);
        this.vocabById.set(wordObj.id, wordObj);

        const wordKey = wordObj.word.toLowerCase().trim();
        let wordList = this.vocabByWordList.get(wordKey);
        if (!wordList) {
          wordList = [];
          this.vocabByWordList.set(wordKey, wordList);
        }
        wordList.push(wordObj);

        let groupList = this.vocabByGroup.get(wordObj.group);
        if (!groupList) {
          groupList = [];
          this.vocabByGroup.set(wordObj.group, groupList);
        }
        groupList.push(wordObj);
      });

      return true;
    } catch (err) {
      console.warn('Network fetch error (likely running under file:// or offline):', err);
      // Fallback notification in stage if completely empty
      const stage = document.getElementById('main-stage');
      if (stage && this.vocabList.length === 0) {
        stage.innerHTML = `
          <div style="padding: 40px; max-width: 600px; margin: 40px auto; background: white; border-radius: 12px; border: 1px solid var(--border-color); text-align: center;">
            <h2 style="margin-bottom: 12px;">Đang tải dữ liệu từ vựng...</h2>
            <p style="color: var(--text-muted); font-size: 14px; margin-bottom: 20px;">
              Nếu bạn đang mở file trực tiếp bằng giao thức file://, trình duyệt có thể chặn fetch.
              Hãy chạy máy chủ tĩnh cục bộ (ví dụ: <code>npx serve</code> hoặc <code>python -m http.server</code>).
            </p>
          </div>
        `;
      }
      return false;
    }
  }

  renderSidebar(searchQuery = this.sidebarSearchQuery, options = {}) {
    this.sidebarSearchQuery = typeof searchQuery === 'string' ? searchQuery : '';
    renderSidebarGroups({
      vocabList: this.vocabList,
      vocabByGroup: this.vocabByGroup,
      storageData: this.storageData,
      currentGroup: this.currentGroup,
      currentView: this.currentView,
      searchQuery: this.sidebarSearchQuery,
      activeOnly: Boolean(options.activeOnly),
      scrollToActive: Boolean(options.scrollToActive),
      onSelectGroup: (g) => {
        this.currentGroup = g;
        this.storageData.progression.current_group = g;
        scheduleSaveProgressData(this.storageData);
        this.currentView = 'dashboard';
        this.renderSidebar(this.sidebarSearchQuery, { activeOnly: true });
        this.renderCurrentView();
        this.closeDrawer();
      },
    });

    if (!options.skipTopBar) {
      renderTopBar(this.storageData, isBackupDue(this.storageData.last_backup));
    }
  }

  renderCurrentView() {
    const progressHeader = document.getElementById('session-progress-header');
    if (progressHeader && this.currentView !== 'session') {
      progressHeader.style.display = 'none';
    }
    if (this.currentView !== 'dashboard') {
      stopCountdownTimer();
    }
    document.body.classList.toggle('in-session', this.currentView === 'session');

    const navOverview = document.getElementById('nav-overview-dashboard');
    const navAll = document.getElementById('nav-all-groups');
    const navErr = document.getElementById('nav-error-notebook');
    const topbarDashBtn = document.getElementById('topbar-dashboard-btn');
    if (navOverview) {
      navOverview.classList.toggle('active', this.currentView === 'overview');
    }
    if (navAll) {
      navAll.classList.toggle('active', this.currentView === 'dashboard');
    }
    if (navErr) {
      navErr.classList.toggle('active', this.currentView === 'errors');
    }
    if (topbarDashBtn) {
      topbarDashBtn.classList.toggle('active', this.currentView === 'overview');
    }

    if (this.currentView === 'overview') {
      renderOverviewDashboard({
        vocabList: this.vocabList,
        vocabByGroup: this.vocabByGroup,
        storageData: this.storageData,
        onReturnGroups: () => {
          this.currentView = 'dashboard';
          this.renderSidebar(this.sidebarSearchQuery, { activeOnly: true });
          this.renderCurrentView();
        },
        onSelectGroup: (g) => {
          this.currentGroup = g;
          this.storageData.progression.current_group = g;
          scheduleSaveProgressData(this.storageData);
          this.currentView = 'dashboard';
          this.renderSidebar(this.sidebarSearchQuery, { activeOnly: true, scrollToActive: true });
          this.renderCurrentView();
        },
        onStartGroupSession: (g) => {
          this.currentGroup = g;
          this.storageData.progression.current_group = g;
          scheduleSaveProgressData(this.storageData);
          this.startSession('standard');
        },
        onStartSpeedMatch: (g) => {
          this.currentGroup = g;
          this.storageData.progression.current_group = g;
          scheduleSaveProgressData(this.storageData);
          this.startSession('speed_match_only');
        },
        onStartAllDueSession: () => this.handleStartAllDueSession(),
        onViewErrorNotebook: () => {
          this.currentView = 'errors';
          this.renderSidebar(this.sidebarSearchQuery, { activeOnly: true });
          this.renderCurrentView();
        },
      });
    } else if (this.currentView === 'dashboard') {
      renderGroupDashboard({
        group: this.currentGroup,
        vocabList: this.vocabList,
        vocabByGroup: this.vocabByGroup,
        vocabById: this.vocabById,
        storageData: this.storageData,
        onStartSession: () => this.startSession('standard'),
        onStartSpeedMatch: () => this.startSession('speed_match_only'),
        onToggleFlag: (wordId) => this.toggleWordFlag(wordId),
        onStartAllDueSession: () => this.handleStartAllDueSession(),
        onViewOverview: () => {
          this.currentView = 'overview';
          this.renderSidebar(this.sidebarSearchQuery, { activeOnly: true });
          this.renderCurrentView();
        },
        onOpenQuestionSettings: () => this.openQuestionSettingsModal(),
      });
    } else if (this.currentView === 'errors') {
      renderErrorNotebook({
        vocabList: this.vocabList,
        storageData: this.storageData,
        onReturnGroups: () => {
          this.currentView = 'dashboard';
          this.renderSidebar(this.sidebarSearchQuery, { activeOnly: true });
          this.renderCurrentView();
        },
        onStartErrorSession: () => this.startSession('errors'),
        onToggleFlag: (wordId) => this.toggleWordFlag(wordId),
      });
    }
  }

  /**
   * Starts a focused review session of all words due for SRS review across all groups.
   */
  handleStartAllDueSession() {
    const dueCount = countDueWords(this.storageData);
    if (dueCount === 0) {
      showToast('Hiện tại chưa có từ nào tới hạn ôn tập của bất kỳ Group nào! Tất cả từ vựng đều đang trong chu kỳ nhớ an toàn.', 'info');
      return;
    }
    this.startSession('all_due');
  }

  toggleWordFlag(wordId) {
    const rec = ensureWordRecord(this.storageData, wordId);
    rec.flagged_error = !rec.flagged_error;
    saveProgressData(this.storageData);
    this.renderSidebar();
    this.renderCurrentView();
  }

  /**
   * Starts a new practice session.
   */
  async startSession(mode = 'standard') {
    stopCountdownTimer();
    if (mode !== 'speed_match_only' && this.templatesReadyPromise) {
      this.flushTemplatesSync = true;
      await this.templatesReadyPromise;
    }

    this.currentView = 'session';
    document.body.classList.add('in-session');
    this.activeSession = new SessionManager({
      group: this.currentGroup,
      vocabList: this.vocabList,
      questionTemplates: this.questionTemplates,
      storageData: this.storageData,
      mode,
      vocabById: this.vocabById,
      vocabByWordList: this.vocabByWordList,
      vocabByGroup: this.vocabByGroup,
      questionsByTargetId: this.questionsByTargetId,
    });

    if (this.activeSession.newWords && this.activeSession.newWords.length > 0 && mode !== 'speed_match_only') {
      this.startNewWordsPreview(this.activeSession.newWords);
    } else {
      this.advanceToNextQuestion();
    }
  }

  /**
   * Starts pre-session flashcard preview deck for new words.
   */
  startNewWordsPreview(newWords) {
    this.isPreviewingNewWords = true;
    this.previewWordList = newWords;
    this.currentPreviewIndex = 0;
    this.renderCurrentPreviewCard();
  }

  renderCurrentPreviewCard() {
    if (!this.isPreviewingNewWords || this.previewWordList.length === 0) return;
    const word = this.previewWordList[this.currentPreviewIndex];
    const example = this.activeSession ? this.activeSession.getWordExample(word) : null;
    const rec = this.storageData.words[word.id] || {};
    const isFlagged = !!rec.flagged_error;

    renderNewWordPreviewScreen({
      word,
      example,
      currentIndex: this.currentPreviewIndex,
      totalWords: this.previewWordList.length,
      group: this.currentGroup,
      isFlagged,
      theme: this.storageData.ui_prefs.theme || 'dark',
      autoAudio: this.storageData.ui_prefs.auto_audio !== false,
      onPrev: () => this.handlePrevPreviewWord(),
      onNext: () => this.handleNextPreviewWord(),
      onSkip: () => this.handleFinishPreview(),
      onToggleFlag: () => this.togglePreviewWordFlag(word.id),
      onExit: () => this.handleExitSession(),
      onThemeToggle: () => {
        this.toggleTheme();
        this.renderCurrentPreviewCard();
      },
      onAudioToggle: () => {
        this.toggleAudioPreference();
        this.renderCurrentPreviewCard();
      },
    });
  }

  handleNextPreviewWord() {
    if (this.currentPreviewIndex < this.previewWordList.length - 1) {
      this.currentPreviewIndex++;
      this.renderCurrentPreviewCard();
    } else {
      this.handleFinishPreview();
    }
  }

  handlePrevPreviewWord() {
    if (this.currentPreviewIndex > 0) {
      this.currentPreviewIndex--;
      this.renderCurrentPreviewCard();
    }
  }

  handleFinishPreview() {
    this.isPreviewingNewWords = false;
    this.advanceToNextQuestion();
  }

  togglePreviewWordFlag(wordId) {
    const rec = ensureWordRecord(this.storageData, wordId);
    rec.flagged_error = !rec.flagged_error;
    saveProgressData(this.storageData);
    this.renderCurrentPreviewCard();
  }

  handleExitSession() {
    cancelPendingAutoAudio();
    this.isPreviewingNewWords = false;
    this.currentView = 'dashboard';
    document.body.classList.remove('in-session');
    this.renderSidebar();
    this.renderCurrentView();
  }

  /**
   * Advances session queue to next question.
   */
  advanceToNextQuestion() {
    cancelPendingAutoAudio();
    this.isWaitingForContinue = false;
    const { question, isRedemption, done } = this.activeSession.nextQuestion();

    if (done) {
      // Session finished! Increment daily completed session count
      const todaySessions = recordCompletedSession(this.storageData);

      // Render summary
      const metrics = this.activeSession.getSummaryMetrics();
      const totalGroups = generationConfig.total_groups;
      if (metrics.canUnlockNext && metrics.nextGroup && metrics.nextGroup <= totalGroups) {
        const nextG = metrics.nextGroup;
        if (!this.storageData.progression.unlocked_groups.includes(nextG)) {
          this.storageData.progression.unlocked_groups.push(nextG);
          saveProgressData(this.storageData);
        }
      }

      document.body.classList.remove('in-session');
      this.renderSidebar();
      renderSessionSummary({
        metrics,
        todaySessions,
        onRestartSession: () => {
          if (metrics.isAllDueSession) {
            this.handleStartAllDueSession();
          } else {
            this.startSession('standard');
          }
        },
        onReturnHome: () => {
          this.currentView = 'dashboard';
          this.renderSidebar();
          this.renderCurrentView();
        },
        onUnlockNextGroup: () => {
          if (metrics.nextGroup && metrics.nextGroup <= totalGroups) {
            this.currentGroup = metrics.nextGroup;
            this.storageData.progression.current_group = this.currentGroup;
            saveProgressData(this.storageData);
            this.currentView = 'dashboard';
            this.renderSidebar();
            this.renderCurrentView();
          }
        },
      });
      return;
    }

    this.currentQuestionState = question;
    this.questionStartTime = Date.now();

    const stats = this.activeSession.getProgressStats();
    renderSessionProgressHeader({
      current: stats.current,
      total: stats.total,
      isRedemption,
      streak: this.storageData.progression.daily_streak || 1,
      results: this.activeSession.results,
      theme: this.storageData.ui_prefs.theme || 'dark',
      isAllDue: this.activeSession?.mode === 'all_due',
      autoAudio: this.storageData.ui_prefs.auto_audio !== false,
    });

    document.getElementById('session-theme-btn')?.addEventListener('click', () => {
      this.toggleTheme();
    });
    document.getElementById('session-audio-btn')?.addEventListener('click', () => {
      this.toggleAudioPreference();
    });

    const handleExitSession = () => {
      this.currentView = 'dashboard';
      document.body.classList.remove('in-session');
      this.renderSidebar();
      this.renderCurrentView();
    };

    document.getElementById('session-home-btn')?.addEventListener('click', handleExitSession);
    document.getElementById('btn-exit-session')?.addEventListener('click', handleExitSession);

    const isFlagged = question.targetWord
      ? (this.storageData.words[question.targetWord.id] || {}).flagged_error
      : false;

    if (question.type === 'SPEED_MATCH') {
      let speedMatchMistakes = 0;
      const failedWordIds = new Set();

      renderSpeedMatchQuestion({
        question,
        onPairMatched: (wordId) => {
          // Pair matched successfully
        },
        onPairFailed: (leftId, rightId) => {
          speedMatchMistakes++;
          if (leftId) failedWordIds.add(leftId);
          if (rightId) failedWordIds.add(rightId);
        },
        onComplete: () => {
          const elapsed = Date.now() - this.questionStartTime;
          const hadMistakes = speedMatchMistakes > 0;

          if (hadMistakes && failedWordIds.size > 0) {
            for (const wId of failedWordIds) {
              const wordObj = this.activeSession?.vocabById?.get(wId);
              if (!wordObj) continue;
              const rec = ensureWordRecord(this.storageData, wId);
              rec.mistake_count = (rec.mistake_count || 0) + 1;
              if (rec.mistake_count >= 2) {
                rec.flagged_error = true;
              }
              if (this.activeSession?.mode !== 'speed_match_only') {
                this.activeSession.queueRedemption(wordObj);
              }
            }
            saveProgressData(this.storageData);
          }

          updateProgressSegment(this.activeSession.currentIndex, !hadMistakes);
          this.activeSession.recordResult({
            questionType: 'SPEED_MATCH',
            targetId: question.targetId,
            isCorrect: !hadMistakes,
            reaction: hadMistakes ? 'hesitant' : 'fluent',
            elapsedMs: elapsed,
          });
          this.advanceToNextQuestion();
        },
      });
    } else if (question.type === 'FLASH') {
      renderFlashRecallQuestion({
        question,
        isFlagged,
        autoAudio: this.storageData.ui_prefs.auto_audio !== false,
        onToggleFlag: () => this.toggleCurrentQuestionWordFlag(),
        onSelectOption: ({ isCorrect, chosenWord }) => {
          const elapsed = Date.now() - this.questionStartTime;
          this.handleQuestionAnswer({
            isCorrect,
            responseTimeMs: elapsed,
            questionType: 'FLASH',
            sentenceText: '',
          });

          // Always show answer key and feedback even if right
          this.isWaitingForContinue = true;
          const example = question.example || (this.activeSession ? this.activeSession.getWordExample(question.targetWord) : null);
          renderFlashFeedback({
            question,
            isCorrect,
            chosenWord,
            example,
            onContinue: () => this.advanceToNextQuestion(),
          });
        },
      });
    } else if (question.type === 'REVERSE_FLASH') {
      renderReverseFlashRecallQuestion({
        question,
        isFlagged,
        onToggleFlag: () => this.toggleCurrentQuestionWordFlag(),
        onSelectOption: ({ isCorrect, chosenWord }) => {
          const elapsed = Date.now() - this.questionStartTime;
          this.handleQuestionAnswer({
            isCorrect,
            responseTimeMs: elapsed,
            questionType: 'REVERSE_FLASH',
            sentenceText: '',
          });

          // Always show answer key and feedback even if right
          this.isWaitingForContinue = true;
          const example = question.example || (this.activeSession ? this.activeSession.getWordExample(question.targetWord) : null);
          renderFlashFeedback({
            question,
            isCorrect,
            chosenWord,
            example,
            autoAudio: this.storageData.ui_prefs.auto_audio !== false,
            onContinue: () => this.advanceToNextQuestion(),
          });
        },
      });
    } else if (question.type === 'BLIND_RECALL') {
      this.blindRecallRevealed = false;
      this.blindRecallRevealElapsedMs = 0;
      renderBlindRecallQuestion({
        question,
        isFlagged,
        autoAudio: this.storageData.ui_prefs.auto_audio !== false,
        onToggleFlag: () => this.toggleCurrentQuestionWordFlag(),
        onReveal: () => {
          this.blindRecallRevealed = true;
          this.blindRecallRevealElapsedMs = Date.now() - this.questionStartTime;
        },
        onSelfGrade: ({ isCorrect }) => {
          const elapsed = this.blindRecallRevealElapsedMs || (Date.now() - this.questionStartTime);
          this.handleQuestionAnswer({
            isCorrect,
            responseTimeMs: elapsed,
            questionType: 'BLIND_RECALL',
            sentenceText: '',
          });
          this.advanceToNextQuestion();
        },
      });
    } else if (question.type === 'TC') {
      renderTcQuestion({
        question,
        isFlagged,
        onToggleFlag: () => this.toggleCurrentQuestionWordFlag(),
        onSelectOption: ({ isCorrect, chosenWord }) => {
          const elapsed = Date.now() - this.questionStartTime;
          this.handleQuestionAnswer({
            isCorrect,
            responseTimeMs: elapsed,
            questionType: 'TC',
            sentenceText: question.sentence,
          });

          this.isWaitingForContinue = true;
          renderTcRationale({
            question,
            isCorrect,
            chosenWord,
            autoAudio: this.storageData.ui_prefs.auto_audio !== false,
            onContinue: () => this.advanceToNextQuestion(),
          });
        },
      });
    }
  }

  toggleCurrentQuestionWordFlag() {
    if (!this.currentQuestionState || !this.currentQuestionState.targetWord) return;
    const wId = this.currentQuestionState.targetWord.id;
    this.toggleWordFlag(wId);

    // Re-render flag state on button
    const flagBtn = document.querySelector('.question-card-actions .action-chip-btn.flagged, .question-card-actions .action-chip-btn');
    if (flagBtn) {
      const rec = this.storageData.words[wId] || {};
      if (rec.flagged_error) {
        flagBtn.classList.add('flagged');
        flagBtn.querySelector('span').textContent = 'Đã ghim (S)';
      } else {
        flagBtn.classList.remove('flagged');
        flagBtn.querySelector('span').textContent = 'Ghim (S)';
      }
    }
  }

  /**
   * Processes evaluation per SRS state machine and checkpoints immediately to localStorage.
   */
  handleQuestionAnswer({ isCorrect, responseTimeMs, questionType, sentenceText }) {
    const word = this.currentQuestionState.targetWord;
    if (!word) return;

    const wordRec = ensureWordRecord(this.storageData, word.id);
    const hasBeenPromoted = this.activeSession.promotedWordIds.has(word.id);

    const { updatedRecord, reaction, levelPromoted, retestNeeded } = evaluateWordAnswer(
      wordRec,
      isCorrect,
      responseTimeMs,
      questionType,
      sentenceText,
      wordRec.level === 0,
      hasBeenPromoted
    );

    this.storageData.words[word.id] = updatedRecord;

    if (levelPromoted) {
      this.activeSession.promotedWordIds.add(word.id);
    }

    if (retestNeeded) {
      this.activeSession.queueRedemption(word);
    }

    // Update visual progress segment immediately
    updateProgressSegment(this.activeSession.currentIndex, isCorrect);

    this.activeSession.recordResult({
      questionType,
      targetId: word.id,
      isCorrect,
      reaction,
      elapsedMs: responseTimeMs,
    });

    // Per-Question Checkpoint Persistence (deferred past UI paint to eliminate click lag)
    scheduleSaveProgressData(this.storageData);
  }

  refreshDueIndicators() {
    if (this.currentView === 'session' || this.vocabList.length === 0) {
      return;
    }
    syncDueReviewDisplays({
      group: this.currentGroup,
      vocabList: this.vocabList,
      vocabById: this.vocabById,
      storageData: this.storageData,
      onStartAllDueSession: () => this.handleStartAllDueSession(),
    });
  }

  startDueRefreshLoop() {
    if (this.dueRefreshTimerId !== null) {
      clearInterval(this.dueRefreshTimerId);
      this.dueRefreshTimerId = null;
    }
    const refreshIntervalMs = uiConfig.due_refresh_interval_ms;
    if (refreshIntervalMs > 0) {
      this.dueRefreshTimerId = setInterval(() => {
        if (!document.hidden) {
          this.refreshDueIndicators();
        }
      }, refreshIntervalMs);
    }
  }

  /**
   * Binds Unified Mouseless Keyboard Navigation.
   */
  bindGlobalEvents() {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.refreshDueIndicators();
      }
    });

    window.addEventListener('focus', () => {
      this.refreshDueIndicators();
    });
    // Mode Switcher buttons
    document.getElementById('mode-guided-btn')?.addEventListener('click', () => {
      this.storageData.ui_prefs.study_mode = 'guided';
      saveProgressData(this.storageData);
      this.renderSidebar();
    });

    document.getElementById('mode-cram-btn')?.addEventListener('click', () => {
      this.storageData.ui_prefs.study_mode = 'cram';
      saveProgressData(this.storageData);
      this.renderSidebar();
    });

    // Brand Logo Button - Return to Danh sách Groups (Trang chủ)
    const brandHomeBtn = document.getElementById('brand-home-btn');
    const handleReturnToGroups = () => {
      this.currentView = 'dashboard';
      this.renderSidebar();
      this.renderCurrentView();
      this.closeDrawer();
    };
    brandHomeBtn?.addEventListener('click', handleReturnToGroups);
    brandHomeBtn?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleReturnToGroups();
      }
    });

    // Nav Item: Overview Dashboard
    document.getElementById('nav-overview-dashboard')?.addEventListener('click', () => {
      this.currentView = 'overview';
      this.renderSidebar();
      this.renderCurrentView();
      this.closeDrawer();
    });

    // Topbar Dashboard Quick Button (Mobile & Desktop)
    document.getElementById('topbar-dashboard-btn')?.addEventListener('click', () => {
      this.currentView = this.currentView === 'overview' ? 'dashboard' : 'overview';
      this.renderSidebar();
      this.renderCurrentView();
      this.closeDrawer();
    });

    // Nav Item: All Groups
    document.getElementById('nav-all-groups')?.addEventListener('click', () => {
      this.currentView = 'dashboard';
      this.renderSidebar();
      this.renderCurrentView();
      this.closeDrawer();
    });

    // Nav Item: All Due Words
    document.getElementById('nav-all-due')?.addEventListener('click', () => {
      this.handleStartAllDueSession();
      this.closeDrawer();
    });

    // Nav Item: Error Notebook
    document.getElementById('nav-error-notebook')?.addEventListener('click', () => {
      this.currentView = 'errors';
      this.renderSidebar();
      this.renderCurrentView();
      this.closeDrawer();
    });

    // Search bar in sidebar (debounced to avoid re-rendering 32 group cards on every keystroke)
    const searchInput = document.getElementById('sidebar-search-input');
    let searchDebounceId = null;
    searchInput?.addEventListener('input', (e) => {
      const value = e.target.value;
      if (searchDebounceId !== null) {
        clearTimeout(searchDebounceId);
      }
      searchDebounceId = setTimeout(() => {
        searchDebounceId = null;
        this.renderSidebar(value, { skipTopBar: true });
      }, 120);
    });

    // Auto Pronounce Audio Toggle Button
    document.getElementById('topbar-audio-btn')?.addEventListener('click', () => {
      this.toggleAudioPreference();
    });

    // Theme Toggle Button (Monochrome Xanh Trắng / Xanh Đen)
    document.getElementById('topbar-theme-btn')?.addEventListener('click', () => {
      this.toggleTheme();
    });

    // Modals
    const shortcutsModal = document.getElementById('shortcuts-modal');
    const backupModal = document.getElementById('backup-modal');
    const audioModal = document.getElementById('audio-settings-modal');
    const questionModal = document.getElementById('question-settings-modal');

    const handleOpenShortcuts = () => {
      shortcutsModal?.classList.add('active');
    };

    document.getElementById('topbar-shortcuts-btn')?.addEventListener('click', handleOpenShortcuts);
    document.getElementById('sidebar-shortcuts-btn')?.addEventListener('click', handleOpenShortcuts);

    document.getElementById('topbar-backup-btn')?.addEventListener('click', () => {
      backupModal?.classList.add('active');
    });

    document.getElementById('topbar-audio-settings-btn')?.addEventListener('click', () => {
      this.openAudioSettingsModal();
    });

    document.getElementById('sidebar-audio-settings-btn')?.addEventListener('click', () => {
      this.openAudioSettingsModal();
    });

    // Question Mode Settings Modal Triggers
    document.getElementById('topbar-question-settings-btn')?.addEventListener('click', () => {
      this.openQuestionSettingsModal();
    });

    document.getElementById('sidebar-question-settings-btn')?.addEventListener('click', () => {
      this.openQuestionSettingsModal();
    });

    // Question Mode Checkboxes
    const handleModeCheckboxChange = (e) => {
      const flashCb = document.getElementById('setting-mode-flash');
      const revCb = document.getElementById('setting-mode-reverse-flash');
      const blindCb = document.getElementById('setting-mode-blind-recall');
      const tcCb = document.getElementById('setting-mode-tc');
      const speedCb = document.getElementById('setting-mode-speed-match');

      const flash = flashCb ? flashCb.checked : true;
      const rev = revCb ? revCb.checked : true;
      const blind = blindCb ? blindCb.checked : true;
      const tc = tcCb ? tcCb.checked : true;
      const speed = speedCb ? speedCb.checked : true;

      // Ensure at least one core recall/multiple-choice mode is selected
      if (!flash && !rev && !blind && !tc) {
        showToast('Cần duy trì ít nhất 1 dạng câu hỏi ôn tập!', 'error');
        if (e && e.target) {
          e.target.checked = true;
        }
        return;
      }

      this.storageData.ui_prefs.question_modes = {
        flash_recall: flash,
        reverse_flash_recall: rev,
        blind_recall: blind,
        text_completion: tc,
        speed_match: speed,
      };

      saveProgressData(this.storageData);
      this.syncQuestionSettingsUI();
      showToast('Đã lưu cài đặt chế độ câu hỏi', 'info');
    };

    document.getElementById('setting-mode-flash')?.addEventListener('change', handleModeCheckboxChange);
    document.getElementById('setting-mode-reverse-flash')?.addEventListener('change', handleModeCheckboxChange);
    document.getElementById('setting-mode-blind-recall')?.addEventListener('change', handleModeCheckboxChange);
    document.getElementById('setting-mode-tc')?.addEventListener('change', handleModeCheckboxChange);
    document.getElementById('setting-mode-speed-match')?.addEventListener('change', handleModeCheckboxChange);

    // Preset buttons for question modes
    document.querySelectorAll('.preset-pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset;
        let newModes = { flash_recall: true, reverse_flash_recall: true, blind_recall: true, text_completion: true, speed_match: true };
        if (preset === 'blind_only') {
          newModes = { flash_recall: false, reverse_flash_recall: false, blind_recall: true, text_completion: false, speed_match: false };
        } else if (preset === 'flash_only') {
          newModes = { flash_recall: true, reverse_flash_recall: false, blind_recall: false, text_completion: false, speed_match: false };
        } else if (preset === 'tc_only') {
          newModes = { flash_recall: false, reverse_flash_recall: false, blind_recall: false, text_completion: true, speed_match: false };
        } else if (preset === 'vocab_only') {
          newModes = { flash_recall: true, reverse_flash_recall: true, blind_recall: false, text_completion: false, speed_match: true };
        }

        this.storageData.ui_prefs.question_modes = newModes;
        saveProgressData(this.storageData);

        const flashCb = document.getElementById('setting-mode-flash');
        const revCb = document.getElementById('setting-mode-reverse-flash');
        const blindCb = document.getElementById('setting-mode-blind-recall');
        const tcCb = document.getElementById('setting-mode-tc');
        const speedCb = document.getElementById('setting-mode-speed-match');
        if (flashCb) flashCb.checked = newModes.flash_recall;
        if (revCb) revCb.checked = newModes.reverse_flash_recall;
        if (blindCb) blindCb.checked = newModes.blind_recall;
        if (tcCb) tcCb.checked = newModes.text_completion;
        if (speedCb) speedCb.checked = newModes.speed_match;

        this.syncQuestionSettingsUI();
        showToast(`Đã áp dụng cấu hình: ${btn.textContent}`, 'info');
      });
    });

    // Audio Settings Modal Interactions
    const volumeSlider = document.getElementById('audio-volume-slider');
    const volumeVal = document.getElementById('audio-volume-val');
    const rateSlider = document.getElementById('audio-rate-slider');
    const rateVal = document.getElementById('audio-rate-val');
    const pitchSlider = document.getElementById('audio-pitch-slider');
    const pitchVal = document.getElementById('audio-pitch-val');
    const voiceSelect = document.getElementById('audio-voice-select');
    const modalAutoAudioToggle = document.getElementById('modal-auto-audio-toggle');

    volumeSlider?.addEventListener('input', (e) => {
      const vol = parseFloat(e.target.value);
      this.storageData.ui_prefs.audio_volume = vol;
      if (volumeVal) {
        volumeVal.textContent = `${Math.round(vol * 100)}%${vol === 1 ? ' (Tối đa)' : ''}`;
      }
      updateSpeechPreferences({ volume: vol });
      scheduleSaveProgressData(this.storageData, 200);
    });

    rateSlider?.addEventListener('input', (e) => {
      const rate = parseFloat(e.target.value);
      this.storageData.ui_prefs.audio_rate = rate;
      if (rateVal) {
        rateVal.textContent = `${rate.toFixed(2)}x`;
      }
      updateSpeechPreferences({ rate });
      scheduleSaveProgressData(this.storageData, 200);
    });

    pitchSlider?.addEventListener('input', (e) => {
      const pitch = parseFloat(e.target.value);
      this.storageData.ui_prefs.audio_pitch = pitch;
      if (pitchVal) {
        pitchVal.textContent = `${pitch.toFixed(2)}x`;
      }
      updateSpeechPreferences({ pitch });
      scheduleSaveProgressData(this.storageData, 200);
    });

    voiceSelect?.addEventListener('change', (e) => {
      const voiceName = e.target.value;
      this.storageData.ui_prefs.preferred_voice_name = voiceName;
      updateSpeechPreferences({ preferredVoiceName: voiceName });
      saveProgressData(this.storageData);
      showToast('Đã cập nhật giọng đọc', 'info');
    });

    modalAutoAudioToggle?.addEventListener('change', (e) => {
      const isChecked = e.target.checked;
      this.storageData.ui_prefs.auto_audio = isChecked;
      saveProgressData(this.storageData);
      renderAudioButton(isChecked);
      showToast(
        isChecked ? 'Đã bật tự động phát âm' : 'Đã tắt tự động phát âm',
        'info'
      );
    });

    document.getElementById('btn-test-audio')?.addEventListener('click', () => {
      const sampleWord =
        this.vocabList && this.vocabList.length > 0
          ? this.vocabList[Math.floor(Math.random() * Math.min(20, this.vocabList.length))].word
          : 'eloquent';
      playPronunciation(sampleWord);
      showToast(`Đang phát âm: ${sampleWord}`, 'info');
    });

    document.querySelectorAll('.modal-close-btn, .modal-cancel-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        shortcutsModal?.classList.remove('active');
        backupModal?.classList.remove('active');
        audioModal?.classList.remove('active');
        questionModal?.classList.remove('active');
      });
    });

    // Backup Export / Import
    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      exportProgressJson(this.storageData);
      renderTopBar(this.storageData, false);
      backupModal.classList.remove('active');
    });

    const fileInput = document.getElementById('import-file-input');
    document.getElementById('btn-trigger-import')?.addEventListener('click', () => {
      fileInput.click();
    });

    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        const res = importProgressJson(evt.target.result);
        if (res.success) {
          this.storageData = res.data;
          this.renderSidebar();
          this.renderCurrentView();
          backupModal.classList.remove('active');
          showToast('Khôi phục dữ liệu tiến độ thành công!', 'info');
        } else {
          showToast('Lỗi định dạng file: ' + res.error, 'error');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    // Share Profile via Code (Gzip Base64)
    const codeArea = document.getElementById('profile-code-area');
    document.getElementById('btn-export-code')?.addEventListener('click', async () => {
      try {
        const encoded = await encodeProgressCode(this.storageData);
        if (codeArea) {
          codeArea.value = encoded;
          codeArea.select();
        }
        renderTopBar(this.storageData, false);
        showToast('Đã tạo mã sao lưu thành công!', 'info');
      } catch (err) {
        showToast('Không thể tạo mã sao lưu: ' + err.message, 'error');
      }
    });

    document.getElementById('btn-copy-code')?.addEventListener('click', async () => {
      const code = codeArea?.value?.trim();
      if (!code) {
        showToast('Chưa có mã để sao chép. Vui lòng bấm "Tạo mã sao lưu" trước.', 'error');
        return;
      }
      try {
        await navigator.clipboard.writeText(code);
        showToast('Đã sao chép mã vào clipboard!', 'info');
      } catch (err) {
        codeArea.select();
        document.execCommand('copy');
        showToast('Đã sao chép mã!', 'info');
      }
    });

    document.getElementById('btn-import-code')?.addEventListener('click', async () => {
      const code = codeArea?.value?.trim();
      if (!code) {
        showToast('Vui lòng dán mã sao lưu vào khung trước khi khôi phục.', 'error');
        return;
      }
      const res = await decodeProgressCode(code);
      if (res.success) {
        this.storageData = res.data;
        this.renderSidebar();
        this.renderCurrentView();
        backupModal.classList.remove('active');
        showToast('Khôi phục dữ liệu tiến độ từ mã thành công!', 'info');
      } else {
        showToast('Lỗi mã sao lưu: ' + res.error, 'error');
      }
    });

    // Responsive Drawer Toggle
    const drawerToggleBtn = document.getElementById('sidebar-toggle-btn');
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');

    drawerToggleBtn?.addEventListener('click', () => {
      sidebar.classList.toggle('drawer-open');
      backdrop.classList.toggle('active');
    });

    backdrop?.addEventListener('click', () => {
      this.closeDrawer();
    });

    // Global Keyboard Handler
    window.addEventListener('keydown', (e) => {
      // Don't intercept if typing in search input
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        if (e.key === 'Escape') {
          e.target.blur();
        }
        return;
      }

      const hasActiveModal = [shortcutsModal, backupModal, audioModal, questionModal].some(
        (m) => m?.classList.contains('active')
      );

      // Escape key: close modal or exit to Danh sách Groups
      if (e.key === 'Escape') {
        if (hasActiveModal) {
          shortcutsModal?.classList.remove('active');
          backupModal?.classList.remove('active');
          audioModal?.classList.remove('active');
          questionModal?.classList.remove('active');
          return;
        }
        if (this.currentView === 'session' || this.currentView === 'overview' || this.currentView === 'errors') {
          this.isPreviewingNewWords = false;
          this.currentView = 'dashboard';
          document.body.classList.remove('in-session');
          this.renderSidebar();
          this.renderCurrentView();
          return;
        }
      }

      // Help key '?'
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        shortcutsModal.classList.toggle('active');
        return;
      }

      // Key R: Review all due words when in dashboard or overview
      if (this.currentView === 'dashboard' || this.currentView === 'overview') {
        if (e.key === 'r' || e.key === 'R') {
          if (!hasActiveModal) {
            e.preventDefault();
            this.handleStartAllDueSession();
            return;
          }
        }
      }

      // Dashboard quick launch shortcuts: M (Speed Match) & Space (Adaptive Session)
      if (this.currentView === 'dashboard' && !hasActiveModal) {
        if (e.key === 'm' || e.key === 'M') {
          e.preventDefault();
          this.startSession('speed_match_only');
          return;
        }
        if (e.key === ' ' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'A') {
          e.preventDefault();
          this.startSession('standard');
          return;
        }
      }

      // Key D: Open Overview Dashboard
      if (this.currentView !== 'session') {
        if (e.key === 'd' || e.key === 'D') {
          if (!hasActiveModal) {
            e.preventDefault();
            this.currentView = 'overview';
            this.renderSidebar();
            this.renderCurrentView();
            return;
          }
        }
      }

      // Key H: Return to Danh sách Groups (Trang chủ)
      if (this.currentView !== 'session') {
        if (e.key === 'h' || e.key === 'H') {
          if (!hasActiveModal) {
            e.preventDefault();
            this.currentView = 'dashboard';
            this.renderSidebar();
            this.renderCurrentView();
            return;
          }
        }
      }

      // Key O: Open Question Modes Settings Modal
      if (this.currentView !== 'session') {
        if (e.key === 'o' || e.key === 'O') {
          if (!hasActiveModal) {
            e.preventDefault();
            this.openQuestionSettingsModal();
            return;
          }
        }
      }

      // If in active session
      if (this.currentView === 'session') {
        // If in pre-session new words flashcard preview
        if (this.isPreviewingNewWords) {
          if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
            e.preventDefault();
            this.handleNextPreviewWord();
            return;
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            this.handlePrevPreviewWord();
            return;
          }
          if (e.key === 'p' || e.key === 'P') {
            e.preventDefault();
            const word = this.previewWordList[this.currentPreviewIndex];
            if (word) playPronunciation(word.word);
            return;
          }
          if (e.key === 's' || e.key === 'S') {
            e.preventDefault();
            const word = this.previewWordList[this.currentPreviewIndex];
            if (word) this.togglePreviewWordFlag(word.id);
            return;
          }
          return;
        }

        const q = this.currentQuestionState;
        if (!q) return;

        // If waiting for continue (Space / Enter)
        if (this.isWaitingForContinue) {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            this.advanceToNextQuestion();
          }
          return;
        }

        // Blind Recall: Space/Enter reveals answer before grading; 1/2 grades after reveal
        if (q.type === 'BLIND_RECALL' && (e.key === ' ' || e.key === 'Enter')) {
          if (!this.blindRecallRevealed) {
            e.preventDefault();
            if (window.__blindRecallReveal) window.__blindRecallReveal();
          }
          return;
        }

        // Key P: Pronunciation
        if (e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          // Avoid spoiling TC and Reverse Flash questions before user has answered
          if ((q.type === 'TC' || q.type === 'REVERSE_FLASH') && !this.isWaitingForContinue) {
            return;
          }
          const word = q.targetWord ? q.targetWord.word : q.promptWord || q.correctWord;
          if (word) playPronunciation(word);
          return;
        }

        // Key S: Toggle Flag in Error Notebook
        if (e.key === 's' || e.key === 'S') {
          e.preventDefault();
          this.toggleCurrentQuestionWordFlag();
          return;
        }

        // Keys 1 - 4
        if (['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          if (q.type === 'SPEED_MATCH') {
            if (window.__speedMatchTrigger) window.__speedMatchTrigger(e.key);
          } else if (q.type === 'BLIND_RECALL') {
            if (this.blindRecallRevealed && (e.key === '1' || e.key === '2')) {
              if (window.__blindRecallGrade) window.__blindRecallGrade(e.key);
            }
          } else {
            if (window.__choiceOptionTrigger) window.__choiceOptionTrigger(e.key);
          }
          return;
        }

        // Keys Q, W, E, R (Speed Match right column)
        if (q.type === 'SPEED_MATCH' && ['q', 'w', 'e', 'r', 'Q', 'W', 'E', 'R'].includes(e.key)) {
          e.preventDefault();
          if (window.__speedMatchTrigger) window.__speedMatchTrigger(e.key.toUpperCase());
          return;
        }
      }
    });
  }

  closeDrawer() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (sidebar) sidebar.classList.remove('drawer-open');
    if (backdrop) backdrop.classList.remove('active');
  }

  /**
   * Draggable split-pane width resizer with bounds and local persistence.
   */
  bindSplitResizer() {
    const handle = document.getElementById('split-handle');
    const sidebar = document.getElementById('sidebar');
    if (!handle || !sidebar) return;

    let isDragging = false;
    let pendingWidth = null;
    let rafId = null;

    handle.addEventListener('mousedown', () => {
      isDragging = true;
      handle.classList.add('dragging');
      sidebar.classList.add('resizing');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const minW = uiConfig.sidebar_min_width;
      const maxW = uiConfig.sidebar_max_width;
      pendingWidth = Math.min(Math.max(e.clientX, minW), maxW);
      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          if (pendingWidth !== null) {
            sidebar.style.width = `${pendingWidth}px`;
            this.storageData.ui_prefs.sidebar_width = pendingWidth;
          }
        });
      }
    });

    window.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (pendingWidth !== null) {
          sidebar.style.width = `${pendingWidth}px`;
          this.storageData.ui_prefs.sidebar_width = pendingWidth;
          pendingWidth = null;
        }
        handle.classList.remove('dragging');
        sidebar.classList.remove('resizing');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        scheduleSaveProgressData(this.storageData, 50);
      }
    });
  }

  applySidebarWidth() {
    const sidebar = document.getElementById('sidebar');
    const width = this.storageData.ui_prefs.sidebar_width || uiConfig.sidebar_default_width;
    if (sidebar) {
      sidebar.style.width = `${width}px`;
    }
  }

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || this.storageData.ui_prefs.theme || 'dark';
    const nextTheme = current === 'dark' ? 'light' : 'dark';
    this.applyTheme(nextTheme);
  }

  applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    this.storageData.ui_prefs.theme = theme;
    saveProgressData(this.storageData);
    renderThemeButton(theme);
  }

  toggleAudioPreference() {
    const current = this.storageData.ui_prefs.auto_audio !== false;
    this.storageData.ui_prefs.auto_audio = !current;
    saveProgressData(this.storageData);
    renderAudioButton(!current);
    const modalAutoAudioToggle = document.getElementById('modal-auto-audio-toggle');
    if (modalAutoAudioToggle) {
      modalAutoAudioToggle.checked = !current;
    }
    showToast(
      !current ? 'Đã bật tự động phát âm từ vựng' : 'Đã tắt tự động phát âm từ vựng',
      'info'
    );
  }

  openAudioSettingsModal() {
    const audioModal = document.getElementById('audio-settings-modal');
    if (!audioModal) return;

    const volumeSlider = document.getElementById('audio-volume-slider');
    const volumeVal = document.getElementById('audio-volume-val');
    const rateSlider = document.getElementById('audio-rate-slider');
    const rateVal = document.getElementById('audio-rate-val');
    const pitchSlider = document.getElementById('audio-pitch-slider');
    const pitchVal = document.getElementById('audio-pitch-val');
    const voiceSelect = document.getElementById('audio-voice-select');
    const modalAutoAudioToggle = document.getElementById('modal-auto-audio-toggle');

    const currentVolume = this.storageData.ui_prefs.audio_volume ?? audioDefaults.volume;
    const currentRate = this.storageData.ui_prefs.audio_rate ?? audioDefaults.rate;
    const currentPitch = this.storageData.ui_prefs.audio_pitch ?? audioDefaults.pitch;
    const currentVoice = this.storageData.ui_prefs.preferred_voice_name ?? audioDefaults.preferred_voice_name ?? '';
    const currentAuto = this.storageData.ui_prefs.auto_audio !== false;

    if (volumeSlider && volumeVal) {
      volumeSlider.value = currentVolume;
      volumeVal.textContent = `${Math.round(currentVolume * 100)}%${currentVolume === 1 ? ' (Tối đa)' : ''}`;
    }

    if (rateSlider && rateVal) {
      rateSlider.value = currentRate;
      rateVal.textContent = `${currentRate.toFixed(2)}x`;
    }

    if (pitchSlider && pitchVal) {
      pitchSlider.value = currentPitch;
      pitchVal.textContent = `${currentPitch.toFixed(2)}x`;
    }

    if (modalAutoAudioToggle) {
      modalAutoAudioToggle.checked = currentAuto;
    }

    if (voiceSelect) {
      const voices = getAvailableEnglishVoices();
      voiceSelect.innerHTML = `<option value="">Tự động chọn giọng to & rõ nhất (Khuyên dùng)</option>`;
      voices.forEach((voice) => {
        const option = document.createElement('option');
        option.value = voice.name;
        let label = `${voice.name} (${voice.lang})`;
        if (voice.name.includes('Natural') || voice.name.includes('Google') || voice.name.includes('Zira')) {
          label += ' - [To & Rõ nét]';
        }
        option.textContent = label;
        if (voice.name === currentVoice) {
          option.selected = true;
        }
        voiceSelect.appendChild(option);
      });
    }

    audioModal.classList.add('active');
  }

  /**
   * Opens the Question Modes Settings Modal and synchronizes input values.
   */
  openQuestionSettingsModal() {
    const modal = document.getElementById('question-settings-modal');
    if (!modal) return;

    if (!this.storageData.ui_prefs.question_modes) {
      const defaultModes = sessionConfig.question_modes_default || {};
      this.storageData.ui_prefs.question_modes = {
        flash_recall: defaultModes.flash_recall !== false,
        reverse_flash_recall: defaultModes.reverse_flash_recall !== false,
        blind_recall: defaultModes.blind_recall !== false,
        text_completion: defaultModes.text_completion !== false,
        speed_match: defaultModes.speed_match !== false,
      };
    }

    const modes = this.storageData.ui_prefs.question_modes;
    const flashCb = document.getElementById('setting-mode-flash');
    const revCb = document.getElementById('setting-mode-reverse-flash');
    const blindCb = document.getElementById('setting-mode-blind-recall');
    const tcCb = document.getElementById('setting-mode-tc');
    const speedCb = document.getElementById('setting-mode-speed-match');

    if (flashCb) flashCb.checked = modes.flash_recall !== false;
    if (revCb) revCb.checked = modes.reverse_flash_recall !== false;
    if (blindCb) blindCb.checked = modes.blind_recall !== false;
    if (tcCb) tcCb.checked = modes.text_completion !== false;
    if (speedCb) speedCb.checked = modes.speed_match !== false;

    this.syncQuestionSettingsUI();
    modal.classList.add('active');
  }

  /**
   * Updates UI presentation for active question modes (card highlights, presets, and summaries).
   */
  syncQuestionSettingsUI() {
    const modes = this.storageData.ui_prefs.question_modes || {};
    const flash = modes.flash_recall !== false;
    const rev = modes.reverse_flash_recall !== false;
    const blind = modes.blind_recall !== false;
    const tc = modes.text_completion !== false;
    const speed = modes.speed_match !== false;

    // Highlight card active state
    document.getElementById('card-mode-flash')?.classList.toggle('selected', flash);
    document.getElementById('card-mode-reverse-flash')?.classList.toggle('selected', rev);
    document.getElementById('card-mode-blind-recall')?.classList.toggle('selected', blind);
    document.getElementById('card-mode-tc')?.classList.toggle('selected', tc);
    document.getElementById('card-mode-speed-match')?.classList.toggle('selected', speed);

    // Update preset pills active state
    document.querySelectorAll('.preset-pill-btn').forEach((btn) => {
      const p = btn.dataset.preset;
      let isActive = false;
      if (p === 'all') {
        isActive = flash && rev && blind && tc && speed;
      } else if (p === 'blind_only') {
        isActive = !flash && !rev && blind && !tc && !speed;
      } else if (p === 'flash_only') {
        isActive = flash && !rev && !blind && !tc && !speed;
      } else if (p === 'tc_only') {
        isActive = !flash && !rev && !blind && tc && !speed;
      } else if (p === 'vocab_only') {
        isActive = flash && rev && !blind && !tc && speed;
      }
      btn.classList.toggle('active', isActive);
    });

    // Update modal summary text
    const summaryEl = document.getElementById('question-settings-summary-text');
    if (summaryEl) {
      const activeCount = [flash, rev, blind, tc, speed].filter(Boolean).length;
      summaryEl.textContent = `Đang bật: ${activeCount}/5 dạng (${getQuestionModesSummary(modes)})`;
    }

    // Update dashboard pill text if currently visible
    const dashModesText = document.getElementById('dashboard-modes-text');
    if (dashModesText) {
      dashModesText.textContent = getQuestionModesSummary(modes);
    }
  }
}

// Initialize Application when DOM is ready (supports deferred evaluation after top-level await)
function bootstrapApp() {
  const app = new AppController();
  app.init();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapApp);
} else {
  bootstrapApp();
}
