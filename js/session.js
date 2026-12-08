/**
 * Session Module: Adaptive Session Generator, Speed Match, Flash Recall,
 * Text Completion Coordination, and Redemption Loop.
 * System: LearnGRE Zero-Friction Desktop-Web App
 */

import { APP_CONFIG } from './config.js';
import { ACADEMIC_FALLBACK_BY_WORD, selectFlashDistractors, shuffleArray } from './distractor.js';
import { ensureWordRecord, getDueWordsAcrossAllGroups } from './storage.js';
import { SRS_CONFIG } from './srs.js';

const sessionConfig = APP_CONFIG.session || {};
const generationConfig = APP_CONFIG.generation || {};
const distractorConfig = APP_CONFIG.distractors || {};

export class SessionManager {
  /**
   * @param {Object} options
   * @param {number} options.group - Target group number.
   * @param {Array<Object>} options.vocabList - All vocab items.
   * @param {Array<Object>} options.questionTemplates - Pre-generated TC templates.
   * @param {Object} options.storageData - User's stored progress.
   * @param {string} [options.mode='standard'] - 'standard' | 'errors' | 'speed_match_only' | 'all_due'.
   */
  constructor({
    group,
    vocabList,
    questionTemplates = [],
    storageData,
    mode = 'standard',
    vocabById = null,
    vocabByWordList = null,
    vocabByGroup = null,
    questionsByTargetId = null,
  }) {
    this.group = group;
    this.allVocab = vocabList;
    this.allQuestions = questionTemplates;
    this.storageData = storageData;
    this.mode = mode;

    this.vocabById = vocabById || new Map(vocabList.map((w) => [w.id, w]));
    if (vocabByWordList) {
      this.vocabByWordList = vocabByWordList;
    } else {
      this.vocabByWordList = new Map();
      for (const w of vocabList) {
        const key = w.word.toLowerCase().trim();
        let list = this.vocabByWordList.get(key);
        if (!list) {
          list = [];
          this.vocabByWordList.set(key, list);
        }
        list.push(w);
      }
    }
    if (vocabByGroup) {
      this.vocabByGroup = vocabByGroup;
    } else {
      this.vocabByGroup = new Map();
      for (const w of vocabList) {
        let list = this.vocabByGroup.get(w.group);
        if (!list) {
          list = [];
          this.vocabByGroup.set(w.group, list);
        }
        list.push(w);
      }
    }
    if (questionsByTargetId) {
      this.questionsByTargetId = questionsByTargetId;
    } else {
      this.questionsByTargetId = new Map();
      for (const q of questionTemplates) {
        let list = this.questionsByTargetId.get(q.target_id);
        if (!list) {
          list = [];
          this.questionsByTargetId.set(q.target_id, list);
        }
        list.push(q);
      }
    }

    this.queue = [];
    this.redemptionQueue = [];
    this.currentIndex = -1;
    this.currentQuestion = null;

    // Session Telemetry & Tracking
    this.promotedWordIds = new Set();
    this.sessionStartTime = Date.now();
    this.results = []; // { questionType, wordId, isCorrect, reaction, elapsedMs }

    // Words with Level 0 that need introduction before session drills
    this.newWords = [];
    this.sessionNewWordIds = new Set();
    this.distractorUsageCounts = new Map();

    this.buildSessionQueue();
  }

  /**
   * Builds the adaptive question queue according to SPEC.md section 5.2.
   */
  buildSessionQueue() {
    this.queue = [];
    this.sessionNewWordIds = new Set();
    this.distractorUsageCounts = new Map();
    const groupWords = this.vocabByGroup.get(this.group) || [];

    const speedMatchPairs = sessionConfig.speed_match_pair_count;
    const allDueFallbackSize = sessionConfig.all_due_fallback_size;
    const errorsFallbackSize = sessionConfig.errors_fallback_size;

    // If 'all_due' mode: focus on all words due for SRS review across all groups
    if (this.mode === 'all_due') {
      const dueWords = getDueWordsAcrossAllGroups(this.allVocab, this.storageData);
      const selectedWords = dueWords.length > 0 ? shuffleArray(dueWords) : groupWords.slice(0, allDueFallbackSize);

      // Warm-up: 1 Speed Match if >= speedMatchPairs words and speed_match is enabled
      const enableSpeedMatch = this.isSpeedMatchEnabled();
      if (enableSpeedMatch && selectedWords.length >= speedMatchPairs) {
        const warmUpWords = selectedWords.slice(0, speedMatchPairs);
        this.queue.push({ kind: 'SPEED_MATCH', words: warmUpWords });

        // Core: Random among enabled types for ALL due words
        // Move warm-up words to the end of core questions to avoid immediate recency bias
        const remainingWords = selectedWords.slice(speedMatchPairs);
        const coreWords = [...remainingWords, ...shuffleArray(warmUpWords)];
        for (let i = 0; i < coreWords.length; i++) {
          this.queue.push({ kind: 'RANDOM', word: coreWords[i] });
        }
      } else {
        // Core: Random among enabled types for ALL due words
        for (let i = 0; i < selectedWords.length; i++) {
          this.queue.push({ kind: 'RANDOM', word: selectedWords[i] });
        }
      }
      return;
    }

    // If specific 'errors' mode, practice flagged words
    if (this.mode === 'errors') {
      const flaggedWords = this.allVocab.filter((w) => {
        const rec = this.storageData.words[w.id];
        return rec && rec.flagged_error;
      });

      const selected = flaggedWords.length > 0 ? flaggedWords : groupWords.slice(0, errorsFallbackSize);
      for (const word of selected) {
        this.queue.push({ kind: 'RANDOM', word });
      }
      return;
    }

    // Partition words into SRS priority pools:
    // 1. Current group words: divided into review, active learning, and new words
    const reviewPool = [];
    const learningPool = [];
    const newWordsPool = [];
    const reviewCutoffIso = new Date(Date.now() + (SRS_CONFIG.due_lookahead_ms || 0)).toISOString();

    for (const word of groupWords) {
      const rec = ensureWordRecord(this.storageData, word.id);
      if (rec.flagged_error || (rec.next_review && rec.next_review <= reviewCutoffIso)) {
        reviewPool.push(word);
      } else if (rec.level === 1 || rec.level === 2) {
        learningPool.push(word);
      } else if (rec.level === 0) {
        newWordsPool.push(word);
      }
      // Level 3 and 4 words not yet due remain resting in their SRS cycle
    }

    // 2. Prior groups words (w.group < this.group): collect words that are due for review or flagged
    const priorReviewPool = [];
    const defaultGroup = generationConfig.default_group;
    if (this.group > defaultGroup) {
      for (let g = 1; g < this.group; g++) {
        const priorGroupWords = this.vocabByGroup.get(g) || [];
        for (const word of priorGroupWords) {
          const rec = this.storageData.words[word.id];
          if (rec && (rec.flagged_error || (rec.next_review && rec.next_review <= reviewCutoffIso))) {
            priorReviewPool.push(word);
          }
        }
      }
    }

    // Determine target words for this session using configured pool allocations
    const targetSessionSize = sessionConfig.target_session_size;
    const maxReviewSlots = sessionConfig.max_review_slots;
    const maxCurrentReviews = sessionConfig.max_current_group_reviews;
    const maxPriorReviews = sessionConfig.max_prior_group_reviews;
    const minSessionWords = sessionConfig.min_session_words_threshold;
    const fallbackSampleSize = sessionConfig.fallback_group_sample_size;
    const targetWords = [];

    // 1. High priority: Review pool
    const shuffledCurrentReviews = shuffleArray(reviewPool);
    const shuffledPriorReviews = shuffleArray(priorReviewPool);

    // Pick from current group reviews
    targetWords.push(...shuffledCurrentReviews.slice(0, maxCurrentReviews));

    // Pick due review words from prior groups to prevent forgetting earlier groups
    const remainingForPriorReview = Math.min(maxPriorReviews, maxReviewSlots - targetWords.length);
    if (remainingForPriorReview > 0) {
      targetWords.push(...shuffledPriorReviews.slice(0, remainingForPriorReview));
    }

    // If still room in review allocation, fill with remaining current group reviews or prior reviews
    if (targetWords.length < maxReviewSlots) {
      const extraCurrent = shuffledCurrentReviews.slice(maxCurrentReviews);
      const remainingSlots = maxReviewSlots - targetWords.length;
      targetWords.push(...extraCurrent.slice(0, remainingSlots));
    }
    if (targetWords.length < maxReviewSlots) {
      const extraPrior = shuffledPriorReviews.slice(remainingForPriorReview);
      const remainingSlots = maxReviewSlots - targetWords.length;
      targetWords.push(...extraPrior.slice(0, remainingSlots));
    }

    // 2. New words pool from current group (prioritized to introduce unseen words in group)
    const remainingForNew = Math.min(newWordsPool.length, targetSessionSize - targetWords.length);
    if (remainingForNew > 0) {
      targetWords.push(...shuffleArray(newWordsPool).slice(0, remainingForNew));
    }

    // 3. Active learning drill from current group (words not yet due for formal review)
    const remainingForLearning = targetSessionSize - targetWords.length;
    if (remainingForLearning > 0) {
      targetWords.push(...shuffleArray(learningPool).slice(0, remainingForLearning));
    }

    // Fallback if targetWords is small: pick any from group
    if (targetWords.length < minSessionWords) {
      targetWords.push(...shuffleArray(groupWords).slice(0, fallbackSampleSize));
    }

    // Collect new words (Level 0) present in this session for pre-session flashcard intro
    const seenNewWordIds = new Set();
    this.newWords = [];
    for (const w of targetWords) {
      const rec = this.storageData.words[w.id];
      const isNew = !rec || rec.level === 0;
      if (isNew && !seenNewWordIds.has(w.id)) {
        seenNewWordIds.add(w.id);
        this.newWords.push(w);
      }
    }
    this.sessionNewWordIds = seenNewWordIds;

    // Mode: Speed Match Only
    if (this.mode === 'speed_match_only') {
      const pool = targetWords.length >= speedMatchPairs ? targetWords : groupWords;
      const chunks = Math.min(
        sessionConfig.speed_match_only_max_rounds,
        Math.floor(pool.length / speedMatchPairs)
      );
      for (let i = 0; i < chunks; i++) {
        const slice = pool.slice(i * speedMatchPairs, (i + 1) * speedMatchPairs);
        this.queue.push({ kind: 'SPEED_MATCH', words: slice });
      }
      return;
    }

    // Warm-up: 1 Speed Match if enough words available and speed_match is enabled
    const enableSpeedMatch = this.isSpeedMatchEnabled();
    if (enableSpeedMatch && targetWords.length >= speedMatchPairs) {
      const warmUpWords = targetWords.slice(0, speedMatchPairs);
      this.queue.push({ kind: 'SPEED_MATCH', words: warmUpWords });

      // Core: Random among enabled question types (TC, Flash Recall, Reverse Flash Recall)
      // Move warm-up words to the end of the session to test delayed recall instead of immediate recency
      const remainingTargetWords = targetWords.slice(speedMatchPairs);
      const coreWords = [...remainingTargetWords, ...shuffleArray(warmUpWords)];
      for (let i = 0; i < coreWords.length; i++) {
        this.queue.push({ kind: 'RANDOM', word: coreWords[i] });
      }
    } else {
      // Core: Random among enabled question types (TC, Flash Recall, Reverse Flash Recall)
      for (let i = 0; i < targetWords.length; i++) {
        this.queue.push({ kind: 'RANDOM', word: targetWords[i] });
      }
    }
  }

  /**
   * Creates a Speed Match question with 4 word-definition pairs.
   */
  createSpeedMatchQuestion(fourWords) {
    const pairs = fourWords.map((item) => ({
      id: item.id,
      word: item.word,
      definition: item.vi_gloss || (item.definitions && item.definitions[0]) || item.word,
      matched: false,
    }));

    // Randomize word order and definition order independently
    const leftWords = shuffleArray(
      pairs.map((p) => ({ id: p.id, text: p.word }))
    ).map((w, idx) => ({ ...w, keycap: String(idx + 1) }));

    const defKeycaps = ['Q', 'W', 'E', 'R'];
    const rightDefs = shuffleArray(
      pairs.map((p) => ({ id: p.id, text: p.definition }))
    ).map((d, idx) => ({ ...d, keycap: defKeycaps[idx] }));

    return {
      type: 'SPEED_MATCH',
      targetId: 'speed_match_' + Date.now(),
      targetWord: null,
      pairs,
      leftWords,
      rightDefs,
      totalPairs: pairs.length,
      matchedPairsCount: 0,
    };
  }

  /**
   * Selects dynamic distractors for a target word and records usage for anti-repeat cooldown.
   */
  selectDynamicDistractors(targetWord, { requireSamePos = false, allowCrossPosFallback = true } = {}) {
    const distractors = selectFlashDistractors(targetWord, this.allVocab, this.storageData, {
      requireSamePos,
      allowFutureGroups: distractorConfig.allow_future_groups ?? true,
      allowCrossPosFallback,
      sessionNewWordIds: this.sessionNewWordIds,
      distractorUsageCounts: this.distractorUsageCounts,
    });
    for (const item of distractors) {
      const key = item && item.word ? item.word.toLowerCase().trim() : '';
      if (key) {
        this.distractorUsageCounts.set(key, (this.distractorUsageCounts.get(key) || 0) + 1);
      }
    }
    return distractors;
  }

  /**
   * Creates a Flash Recall question for a target word.
   */
  createFlashRecallQuestion(targetWord) {
    const distractors = this.selectDynamicDistractors(targetWord, {
      requireSamePos: false,
      allowCrossPosFallback: true,
    });
    const options = [
      {
        id: targetWord.id,
        word: targetWord.word,
        text: targetWord.vi_gloss || (targetWord.definitions && targetWord.definitions[0]) || targetWord.definition || '',
        isCorrect: true,
        pos: targetWord.pos,
        vi_gloss: targetWord.vi_gloss || '',
        mnemonic: targetWord.mnemonic || '',
        definition: (targetWord.definitions && targetWord.definitions[0]) || targetWord.definition || '',
      },
      ...distractors.map((d) => ({
        id: d.id,
        word: d.word,
        text: d.vi_gloss || (d.definitions && d.definitions[0]) || d.definition || '',
        isCorrect: false,
        pos: d.pos,
        vi_gloss: d.vi_gloss || '',
        mnemonic: d.mnemonic || '',
        definition: (d.definitions && d.definitions[0]) || d.definition || '',
      })),
    ];

    const shuffled = shuffleArray(options).map((opt, index) => ({
      ...opt,
      keycap: String(index + 1),
    }));

    return {
      type: 'FLASH',
      targetId: targetWord.id,
      targetWord,
      options: shuffled,
      promptWord: targetWord.word,
      pos: targetWord.pos,
      example: this.getWordExample(targetWord),
    };
  }

  /**
   * Creates a Reverse Flash Recall question for a target word.
   * Displays the definition/meaning in the prompt, with 4 random words as options.
   */
  createReverseFlashRecallQuestion(targetWord) {
    const distractors = this.selectDynamicDistractors(targetWord, {
      requireSamePos: false,
      allowCrossPosFallback: true,
    });
    const options = [
      {
        id: targetWord.id,
        word: targetWord.word,
        text: targetWord.word,
        isCorrect: true,
        pos: targetWord.pos,
        vi_gloss: targetWord.vi_gloss || '',
        mnemonic: targetWord.mnemonic || '',
        definition: (targetWord.definitions && targetWord.definitions[0]) || '',
      },
      ...distractors.map((d) => ({
        id: d.id,
        word: d.word,
        text: d.word,
        isCorrect: false,
        pos: d.pos,
        vi_gloss: d.vi_gloss || '',
        mnemonic: d.mnemonic || '',
        definition: (d.definitions && d.definitions[0]) || '',
      })),
    ];

    const shuffled = shuffleArray(options).map((opt, index) => ({
      ...opt,
      keycap: String(index + 1),
    }));

    return {
      type: 'REVERSE_FLASH',
      targetId: targetWord.id,
      targetWord,
      options: shuffled,
      promptWord: targetWord.word,
      promptMeaning: targetWord.vi_gloss || (targetWord.definitions && targetWord.definitions[0]) || '',
      promptEnDef: (targetWord.vi_gloss && targetWord.definitions && targetWord.definitions[0]) || '',
      pos: targetWord.pos,
      example: this.getWordExample(targetWord),
    };
  }

  /**
   * Creates a Text Completion (TC) question for a target word.
   */
  createTcQuestion(targetWord) {
    const templates = this.questionsByTargetId.get(targetWord.id) || [];
    if (templates.length === 0) {
      const enabledTypes = this.getEnabledQuestionTypes();
      if (enabledTypes.includes('REVERSE_FLASH') && !enabledTypes.includes('FLASH')) {
        return this.createReverseFlashRecallQuestion(targetWord);
      }
      return this.createFlashRecallQuestion(targetWord);
    }

    // Pick a random template variant
    const tpl = templates[Math.floor(Math.random() * templates.length)];

    // Dynamically select same-POS distractors across all encountered groups (with familiarity-matching & anti-repeat).
    // Fall back to pre-validated template distractors only if dynamic selection yields fewer than distractorCount.
    const distractorCount = distractorConfig.distractor_count;
    const dynamicDistractors = this.selectDynamicDistractors(targetWord, {
      requireSamePos: true,
      allowCrossPosFallback: false,
    });

    let distractorWords = dynamicDistractors.map((d) => d.word).slice(0, distractorCount);
    if (distractorWords.length < distractorCount) {
      const validTplDistractors = Array.isArray(tpl.distractors)
        ? tpl.distractors.filter((d) => d && d.toLowerCase().trim() !== tpl.correct_answer.toLowerCase().trim())
        : [];
      distractorWords = validTplDistractors.slice(0, distractorCount);
    }

    // Build the 4 options: 1 correct + 3 distractors
    const rawOptions = [
      {
        word: tpl.correct_answer,
        isCorrect: true,
        targetId: targetWord.id,
      },
      ...distractorWords.map((dWord) => ({
        word: dWord,
        isCorrect: false,
      })),
    ];

    // Enrich options with definitions from vocab dictionary (and academic fallback lookup)
    const enrichedOptions = rawOptions.map((opt) => {
      const vocabEntry = opt.targetId
        ? this.vocabById.get(opt.targetId)
        : this.findVocabEntry(opt.word, targetWord.group);
      return {
        ...opt,
        pos: vocabEntry ? vocabEntry.pos : tpl.pos_required || '',
        vi_gloss: vocabEntry ? vocabEntry.vi_gloss : '',
        mnemonic: vocabEntry ? (vocabEntry.mnemonic || '') : '',
        definition: vocabEntry && vocabEntry.definitions ? vocabEntry.definitions[0] : '',
      };
    });

    const shuffled = shuffleArray(enrichedOptions).map((opt, index) => ({
      ...opt,
      keycap: String(index + 1),
    }));

    return {
      type: 'TC',
      targetId: targetWord.id,
      targetWord,
      template: tpl,
      sentence: tpl.sentence,
      clue: tpl.clue,
      domain: tpl.domain || 'GRE Verbal',
      rationale: tpl.rationale,
      correctWord: tpl.correct_answer,
      options: shuffled,
    };
  }

  /**
   * Creates a Blind Recall question (active recall without multiple-choice options).
   */
  createBlindRecallQuestion(word) {
    return {
      type: 'BLIND_RECALL',
      targetId: word.id,
      targetWord: word,
      promptWord: word.word,
      pos: word.pos,
      example: this.getWordExample(word),
    };
  }

  /**
   * Returns enabled multiple-choice question types configured in user settings.
   * Guaranteed to return at least 1 type.
   */
  getEnabledQuestionTypes() {
    const modes = this.storageData?.ui_prefs?.question_modes || {};
    const types = [];
    if (modes.flash_recall !== false) types.push('FLASH');
    if (modes.reverse_flash_recall !== false) types.push('REVERSE_FLASH');
    if (modes.blind_recall !== false) types.push('BLIND_RECALL');
    if (modes.text_completion !== false) types.push('TC');
    return types.length > 0 ? types : ['FLASH', 'REVERSE_FLASH', 'BLIND_RECALL', 'TC'];
  }

  /**
   * Checks if Speed Match warm-up is enabled in user settings.
   */
  isSpeedMatchEnabled() {
    const modes = this.storageData?.ui_prefs?.question_modes || {};
    return modes.speed_match !== false;
  }

  /**
   * Helper to create a question for a word randomly choosing among user-enabled types:
   * Text Completion (TC), Flash Recall (FLASH), or Reverse Flash Recall (REVERSE_FLASH).
   */
  createRandomQuestion(word) {
    const enabledTypes = this.getEnabledQuestionTypes();
    const hasTc = this.questionsByTargetId.has(word.id);
    let candidateTypes = enabledTypes.filter((t) => t !== 'TC' || hasTc);
    if (candidateTypes.length === 0) {
      candidateTypes = enabledTypes.length > 0 ? enabledTypes : ['FLASH'];
    }
    const chosenType = candidateTypes[Math.floor(Math.random() * candidateTypes.length)];
    if (chosenType === 'TC') {
      return this.createTcQuestion(word);
    } else if (chosenType === 'REVERSE_FLASH') {
      return this.createReverseFlashRecallQuestion(word);
    } else if (chosenType === 'BLIND_RECALL') {
      return this.createBlindRecallQuestion(word);
    } else {
      return this.createFlashRecallQuestion(word);
    }
  }

  /**
   * Helper to create best question for a word.
   */
  createQuestionForWord(word) {
    return this.createRandomQuestion(word);
  }

  /**
   * Materializes a lazy queue descriptor into a concrete question object on demand.
   */
  materializeQueueItem(item) {
    if (!item) return null;
    if (item.type) return item;
    if (item.kind === 'SPEED_MATCH') {
      return this.createSpeedMatchQuestion(item.words);
    }
    return this.createRandomQuestion(item.word);
  }

  /**
   * Pushes word to redemption queue to re-test at session end.
   */
  queueRedemption(word) {
    if (!word) return;
    // Check if not already in redemption
    const exists = this.redemptionQueue.some((q) => q.targetId === word.id || (q.word && q.word.id === word.id));
    if (!exists) {
      this.redemptionQueue.push({ kind: 'RANDOM', word, targetId: word.id });
    }
  }

  /**
   * Returns next question from queue or redemption loop.
   */
  nextQuestion() {
    this.currentIndex++;
    if (this.currentIndex < this.queue.length) {
      const materialized = this.materializeQueueItem(this.queue[this.currentIndex]);
      this.queue[this.currentIndex] = materialized;
      this.currentQuestion = materialized;
      return { question: this.currentQuestion, isRedemption: false, done: false };
    }

    // Primary queue completed, check redemption queue
    if (this.redemptionQueue.length > 0) {
      const nextItem = this.redemptionQueue.shift();
      this.currentQuestion = this.materializeQueueItem(nextItem);
      return { question: this.currentQuestion, isRedemption: true, done: false };
    }

    this.currentQuestion = null;
    return { question: null, isRedemption: false, done: true };
  }

  /**
   * Total questions in this session including redemption.
   */
  getProgressStats() {
    const total = Math.max(this.queue.length, this.currentIndex + 1 + this.redemptionQueue.length);
    const current = Math.min(this.currentIndex + 1, total);
    return {
      current,
      total,
      percentage: total > 0 ? Math.round((current / total) * 100) : 0,
    };
  }

  /**
   * Records question result telemetry.
   */
  recordResult({ questionType, targetId, isCorrect, reaction, elapsedMs }) {
    this.results.push({
      questionType,
      targetId,
      isCorrect,
      reaction,
      elapsedMs,
    });
  }

  /**
   * Computes final session summary metrics.
   */
  getSummaryMetrics() {
    const totalAnswered = this.results.length;
    const correctCount = this.results.filter((r) => r.isCorrect).length;
    const accuracy = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;

    const totalMs = this.results.reduce((acc, r) => acc + r.elapsedMs, 0);
    const avgResponseSec = totalAnswered > 0 ? (totalMs / totalAnswered / 1000).toFixed(1) : 0;

    // Check if group unlock condition is met:
    // Progressive syllabus: Unlock next group when all 30 words in current group have been introduced (level0 === 0)
    // Mastery milestone: >= 85% of words in current group at Level >= 3
    const groupWords = this.vocabByGroup.get(this.group) || [];
    let level3Or4 = 0;
    let level0 = 0;

    for (const w of groupWords) {
      const rec = this.storageData.words[w.id];
      const lvl = rec ? rec.level : 0;
      if (lvl >= 3) level3Or4++;
      if (lvl === 0) level0++;
    }

    const totalGroups = generationConfig.total_groups;
    const masteryThreshold = generationConfig.mastery_threshold_percent;
    const isLastGroup = this.group >= totalGroups;

    const groupMasteryPercent = groupWords.length > 0 ? Math.round((level3Or4 / groupWords.length) * 100) : 0;
    const canUnlockNext = this.mode === 'standard' && level0 === 0 && !isLastGroup;
    const isAllCompleted = this.mode === 'standard' && groupMasteryPercent >= masteryThreshold && level0 === 0 && isLastGroup;

    return {
      totalAnswered,
      correctCount,
      accuracy,
      avgResponseSec,
      promotedCount: this.promotedWordIds.size,
      groupMasteryPercent,
      canUnlockNext,
      isAllCompleted,
      isAllDueSession: this.mode === 'all_due',
      nextGroup: !isLastGroup ? this.group + 1 : null,
    };
  }

  /**
   * Resolves a vocabulary entry by word text, preferring the closest group <= preferredGroup
   * (handles Magoosh duplicate words such as 'cumbersome' in Group 11 & Group 22) and falling
   * back to ACADEMIC_FALLBACK_BY_WORD.
   */
  findVocabEntry(wordText, preferredGroup = null) {
    if (!wordText) return null;
    const key = wordText.toLowerCase().trim();
    const candidates = this.vocabByWordList.get(key);
    if (candidates && candidates.length > 0) {
      if (preferredGroup !== null && candidates.length > 1) {
        const exactGroup = candidates.find((c) => c.group === preferredGroup);
        if (exactGroup) return exactGroup;
        const priorGroup = candidates.find((c) => c.group <= preferredGroup);
        if (priorGroup) return priorGroup;
      }
      return candidates[0];
    }
    return ACADEMIC_FALLBACK_BY_WORD.get(key) || null;
  }

  /**
   * Retrieves a randomized GRE context example sentence and rationale for a word.
   */
  getWordExample(word, excludeTemplateId = null) {
    if (!word) return null;
    const wordObj = typeof word === 'string' ? this.findVocabEntry(word, this.group) : word;
    if (!wordObj) return null;
    const templates = this.questionsByTargetId.get(wordObj.id);
    if (!templates || templates.length === 0) return null;

    const pool = excludeTemplateId && templates.length > 1
      ? templates.filter((t) => t.id !== excludeTemplateId)
      : templates;
    const template = pool[Math.floor(Math.random() * pool.length)];

    const safeWord = String(wordObj.word)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const safeSentence = String(template.sentence || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const highlightedSentence = safeSentence.replace(
      /\[BLANK\]/g,
      `<strong class="highlight-target-word">${safeWord}</strong>`
    );
    return {
      sentence: highlightedSentence,
      translation: template.rationale || '',
      domain: template.domain || '',
    };
  }
}

