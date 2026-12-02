/**
 * Distractor Engine: Selects pedagogical distractors for Flash Recall
 * based on POS, synonyms graph exclusion, and definition overlap filters.
 * System: LearnGRE Zero-Friction Desktop-Web App
 */

import { APP_CONFIG } from './config.js';

const distractorConfig = APP_CONFIG.distractors || {};
const generationConfig = APP_CONFIG.generation || {};

const CONFIG_STOPWORDS = new Set(
  (distractorConfig.definition_stopwords || []).flatMap((item) =>
    String(item).toLowerCase().trim().split(/\s+/)
  )
);

const MIN_KEYWORD_LENGTH = distractorConfig.definition_min_keyword_length ?? 3;
const DISTRACTOR_COUNT = distractorConfig.distractor_count ?? 3;
const MAX_RELAXED_OVERLAP = distractorConfig.max_relaxed_keyword_overlap ?? 1;
const DEFAULT_CROSS_POS_FALLBACK = distractorConfig.allow_cross_pos_fallback ?? true;
const DEFAULT_ALLOW_FUTURE_GROUPS = distractorConfig.allow_future_groups ?? true;
const DEFAULT_ALLOW_CROSS_POS_PRIMARY = distractorConfig.allow_cross_pos_primary ?? true;
const SESSION_REPEAT_PENALTY = distractorConfig.session_repeat_penalty ?? 2.5;
const FLAGGED_ERROR_WEIGHT_BOOST = distractorConfig.flagged_error_weight_boost ?? 1.25;
const LEVEL_WEIGHTS = distractorConfig.level_weights || {
  '0': 1.2,
  '1': 1.6,
  '2': 1.4,
  '3': 1.15,
  '4': 1.0,
};
const NEW_WORD_FAMILIARITY_SLOTS = distractorConfig.new_word_familiarity_target_slots ?? 2;
const DEFAULT_GROUP = generationConfig.default_group ?? 1;

/**
 * Normalizes text and extracts significant keywords.
 */
function extractSignificantKeywords(textList) {
  const words = new Set();
  for (const text of textList) {
    if (!text) continue;
    const tokens = text.toLowerCase().split(/[\s,.;:()/"'—–-]+/);
    for (const token of tokens) {
      if (token.length >= MIN_KEYWORD_LENGTH && !CONFIG_STOPWORDS.has(token)) {
        words.add(token);
      }
    }
  }
  return words;
}

/**
 * Fisher-Yates array shuffle.
 */
export function shuffleArray(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const ACADEMIC_FALLBACK_RECORDS = (() => {
  const wordsByPos = distractorConfig.academic_fallback_words || {};
  const entriesByWord = distractorConfig.academic_fallback_entries || {};
  const records = {};
  for (const [pos, words] of Object.entries(wordsByPos)) {
    records[pos] = (words || []).map((word, index) => {
      const meta = entriesByWord[word] || {};
      return {
        id: meta.id || `fb_${pos}_${index + 1}`,
        word,
        pos,
        vi_gloss: meta.vi_gloss || '',
        definitions: Array.isArray(meta.definitions) ? meta.definitions : [],
        group: 0,
      };
    });
  }
  return records;
})();

/**
 * Lookup map by lowercase word for academic fallback records.
 */
export const ACADEMIC_FALLBACK_BY_WORD = new Map(
  Object.values(ACADEMIC_FALLBACK_RECORDS)
    .flat()
    .map((rec) => [rec.word.toLowerCase().trim(), rec])
);

/**
 * Checks whether two vocabulary entries share any 1-hop synonym relationship.
 */
function sharesSynonymRelation(wordA, synsA, wordB, synsB) {
  const normA = wordA.toLowerCase().trim();
  const normB = wordB.toLowerCase().trim();
  if (normA === normB) return true;
  if (synsA && synsA.has(normB)) return true;
  if (synsB && synsB.has(normA)) return true;
  return false;
}

/**
 * Extracts normalized family forms set from a vocabulary record.
 */
function extractFormsSet(record) {
  const formsSet = new Set();
  if (!record || !record.forms) return formsSet;
  for (const formKey of Object.keys(record.forms)) {
    const list = record.forms[formKey];
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item) formsSet.add(item.toLowerCase().trim());
      }
    }
  }
  return formsSet;
}

const vocabIndexCache = new WeakMap();

/**
 * Builds and caches pre-indexed metadata (synonyms, forms, definition keywords, POS buckets)
 * for a vocabulary array so distractor selection avoids O(N) regex/Set allocations per question.
 */
function getOrBuildVocabIndex(allVocabList) {
  let cached = vocabIndexCache.get(allVocabList);
  if (cached) return cached;

  const synonymsByWord = new Map();
  const reverseSynonymsByWord = new Map();
  const entriesByPos = new Map();
  const allEntries = [];

  for (const item of allVocabList) {
    if (!item || !item.word) continue;
    const lowerWord = item.word.toLowerCase().trim();
    let synSet = synonymsByWord.get(lowerWord);
    if (!synSet) {
      synSet = new Set([lowerWord]);
      synonymsByWord.set(lowerWord, synSet);
    }

    const synonymsLower = [];
    if (Array.isArray(item.synonyms)) {
      for (const syn of item.synonyms) {
        const s = syn ? syn.toLowerCase().trim() : '';
        if (s) {
          synonymsLower.push(s);
          synSet.add(s);
          let revSet = reverseSynonymsByWord.get(s);
          if (!revSet) {
            revSet = new Set();
            reverseSynonymsByWord.set(s, revSet);
          }
          revSet.add(lowerWord);
        }
      }
    }

    const formsSet = extractFormsSet(item);
    const keywordSet = extractSignificantKeywords([
      ...(item.definitions || []),
      item.vi_gloss || '',
    ]);

    const entry = {
      item,
      id: item.id,
      group: item.group || 0,
      pos: item.pos,
      lowerWord,
      synonymsLower,
      formsSet,
      defKeywords: Array.from(keywordSet),
    };

    allEntries.push(entry);
    if (item.group) {
      let posList = entriesByPos.get(item.pos);
      if (!posList) {
        posList = [];
        entriesByPos.set(item.pos, posList);
      }
      posList.push(entry);
    }
  }

  // Also pre-index academic fallback entries so Pass 1/2/3 reuse the same fast path
  const fallbackByPos = new Map();
  const allFallbacks = [];
  for (const [posKey, records] of Object.entries(ACADEMIC_FALLBACK_RECORDS)) {
    const indexedFallbacks = records.map((rec) => {
      const lowerWord = rec.word.toLowerCase().trim();
      const keywordSet = extractSignificantKeywords([
        ...(rec.definitions || []),
        rec.vi_gloss || '',
      ]);
      const entry = {
        item: rec,
        id: rec.id,
        group: 0,
        pos: posKey,
        lowerWord,
        synonymsLower: [],
        formsSet: new Set(),
        defKeywords: Array.from(keywordSet),
      };
      allFallbacks.push(entry);
      return entry;
    });
    fallbackByPos.set(posKey, indexedFallbacks);
  }

  cached = {
    synonymsByWord,
    reverseSynonymsByWord,
    entriesByPos,
    allEntries,
    fallbackByPos,
    allFallbacks,
  };
  vocabIndexCache.set(allVocabList, cached);
  return cached;
}

/**
 * Pre-warms the distractor index cache for a loaded vocabulary list.
 */
export function warmDistractorIndex(allVocabList) {
  if (Array.isArray(allVocabList) && allVocabList.length > 0) {
    getOrBuildVocabIndex(allVocabList);
  }
}

/**
 * Selects 3 high-quality distractors for Flash Recall, Reverse Flash Recall, and Text Completion.
 * Supports cross-group selection, optional cross-POS pooling, encountered-word (level > 0)
 * prioritization, familiarity-matching for level 0 targets, and weighted anti-repeat sampling.
 *
 * @param {Object} targetWord - The target vocabulary item.
 * @param {Array<Object>} allVocabList - Full list of loaded vocabulary items.
 * @param {Object|null} [storageData=null] - User storage data with SRS progress per word.
 * @param {Object} [options={}] - Selection options.
 * @param {boolean} [options.requireSamePos] - Restrict primary selection to targetWord.pos (true for TC).
 * @param {boolean} [options.allowFutureGroups] - Allow candidates from groups > targetWord.group.
 * @param {boolean} [options.allowCrossPosFallback] - Allow cross-POS emergency fallback if same-POS runs out.
 * @param {Set<string>|null} [options.sessionNewWordIds] - New (level 0) word IDs introduced in current session.
 * @param {Map<string, number>|null} [options.distractorUsageCounts] - Lowercase word -> repeat count in session.
 * @returns {Array<Object>} Array of up to 3 distractor word objects.
 */
export function selectFlashDistractors(targetWord, allVocabList, storageData = null, options = {}) {
  const {
    requireSamePos = !DEFAULT_ALLOW_CROSS_POS_PRIMARY,
    allowFutureGroups = DEFAULT_ALLOW_FUTURE_GROUPS,
    allowCrossPosFallback = DEFAULT_CROSS_POS_FALLBACK,
    sessionNewWordIds = null,
    distractorUsageCounts = null,
  } = options;

  const targetId = targetWord.id;
  const targetWordLower = targetWord.word.toLowerCase().trim();
  const targetPos = targetWord.pos;
  const targetGroup = targetWord.group || DEFAULT_GROUP;

  const index = getOrBuildVocabIndex(allVocabList);
  const {
    synonymsByWord,
    reverseSynonymsByWord,
    entriesByPos,
    allEntries,
    fallbackByPos,
    allFallbacks,
  } = index;

  // Build target synonym set (1-hop bidirectional across allVocabList)
  const targetSynonyms = new Set(
    (targetWord.synonyms || []).map((s) => s.toLowerCase().trim()).filter(Boolean)
  );
  targetSynonyms.add(targetWordLower);
  const reverseMatches = reverseSynonymsByWord.get(targetWordLower);
  if (reverseMatches) {
    for (const w of reverseMatches) {
      targetSynonyms.add(w);
    }
  }

  const targetForms = extractFormsSet(targetWord);
  const targetDefKeywords = extractSignificantKeywords([
    ...(targetWord.definitions || []),
    targetWord.vi_gloss || '',
  ]);

  const maxRelaxed = MAX_RELAXED_OVERLAP ?? 1;

  // Evaluates candidate against target word and returns keyword overlap count (-1 if invalid)
  const computeValidOverlap = (cand) => {
    if (!cand || cand.id === targetId || !cand.lowerWord) return -1;
    const candWord = cand.lowerWord;
    if (candWord === targetWordLower) return -1;
    if (!allowFutureGroups && cand.group && cand.group > targetGroup) return -1;
    if (targetSynonyms.has(candWord) || targetForms.has(candWord)) return -1;
    if (cand.formsSet.has(targetWordLower)) return -1;

    for (let i = 0; i < cand.synonymsLower.length; i++) {
      if (targetSynonyms.has(cand.synonymsLower[i])) return -1;
    }

    let overlapCount = 0;
    const kws = cand.defKeywords;
    for (let i = 0; i < kws.length; i++) {
      if (targetDefKeywords.has(kws[i])) {
        overlapCount++;
        if (overlapCount > maxRelaxed) return -1;
      }
    }
    return overlapCount;
  };

  const wordsMap = storageData && storageData.words ? storageData.words : null;
  const maxLevelByWord = new Map();
  const flaggedWordsSet = new Set();
  if (wordsMap) {
    for (let i = 0; i < allEntries.length; i++) {
      const e = allEntries[i];
      const rec = wordsMap[e.id];
      if (!rec) continue;
      const lvl = rec.level ?? 0;
      const prev = maxLevelByWord.get(e.lowerWord) ?? 0;
      if (lvl > prev) maxLevelByWord.set(e.lowerWord, lvl);
      if (rec.flagged_error) flaggedWordsSet.add(e.lowerWord);
    }
  }

  const targetRec = wordsMap ? wordsMap[targetId] : null;
  const targetLevel = Math.max(
    targetRec ? (targetRec.level ?? 0) : 0,
    maxLevelByWord.get(targetWordLower) ?? 0
  );

  const getCandidateProgress = (cand) => {
    const rec = wordsMap ? wordsMap[cand.id] : null;
    const level = Math.max(
      rec ? (rec.level ?? 0) : 0,
      maxLevelByWord.get(cand.lowerWord) ?? 0
    );
    const isFlagged = Boolean((rec && rec.flagged_error) || flaggedWordsSet.has(cand.lowerWord));
    return { level, isFlagged };
  };

  const getCandidateWeight = (cand, level, isFlagged) => {
    const baseWeight = Number(LEVEL_WEIGHTS[String(level)] ?? 1.0);
    const flagMult = isFlagged ? FLAGGED_ERROR_WEIGHT_BOOST : 1.0;
    const repeatCount = distractorUsageCounts ? (distractorUsageCounts.get(cand.lowerWord) || 0) : 0;
    const repeatDivisor = 1 + repeatCount * SESSION_REPEAT_PENALTY;
    return Math.max(0.001, (baseWeight * flagMult) / repeatDivisor);
  };

  const chosen = [];
  const chosenIds = new Set();
  const chosenWords = new Set();

  const canAddCandidate = (cand) => {
    const w = cand.lowerWord;
    if (chosenIds.has(cand.id) || chosenWords.has(w)) return false;

    const itemSyns = synonymsByWord.get(w);
    for (let j = 0; j < chosen.length; j++) {
      const existing = chosen[j];
      const exWord = existing.word.toLowerCase().trim();
      const exSyns = synonymsByWord.get(exWord);
      if (sharesSynonymRelation(w, itemSyns, exWord, exSyns)) {
        return false;
      }
    }
    return true;
  };

  const addWeightedPool = (weightedItems, maxSlots = DISTRACTOR_COUNT) => {
    if (!weightedItems || weightedItems.length === 0 || chosen.length >= DISTRACTOR_COUNT) return;
    const targetLimit = Math.min(DISTRACTOR_COUNT, chosen.length + maxSlots);

    const remaining = [];
    const weights = [];
    let totalWeight = 0;

    for (let i = 0; i < weightedItems.length; i++) {
      const item = weightedItems[i];
      if (chosenIds.has(item.cand.id) || chosenWords.has(item.cand.lowerWord)) continue;
      remaining.push(item.cand);
      weights.push(item.weight);
      totalWeight += item.weight;
    }

    while (remaining.length > 0 && chosen.length < targetLimit) {
      let r = Math.random() * totalWeight;
      let pickedIdx = remaining.length - 1;
      for (let i = 0; i < remaining.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          pickedIdx = i;
          break;
        }
      }

      const cand = remaining[pickedIdx];
      const lastIdx = remaining.length - 1;
      totalWeight -= weights[pickedIdx];
      if (pickedIdx !== lastIdx) {
        remaining[pickedIdx] = remaining[lastIdx];
        weights[pickedIdx] = weights[lastIdx];
      }
      remaining.pop();
      weights.pop();

      if (!canAddCandidate(cand)) continue;
      chosen.push(cand.item);
      chosenIds.add(cand.id);
      chosenWords.add(cand.lowerWord);
    }
  };

  // Primary candidate pool: same-POS (TC) or all-POS (Flash / Reverse Flash)
  const candidateEntries = requireSamePos
    ? (entriesByPos.get(targetPos) || [])
    : allEntries;

  const peerZero = [];
  const encounteredZero = [];
  const unseenZero = [];
  const peerRelaxed = [];
  const encounteredRelaxed = [];
  const unseenRelaxed = [];

  for (let i = 0; i < candidateEntries.length; i++) {
    const cand = candidateEntries[i];
    if (!allowFutureGroups && cand.group > targetGroup) continue;
    const overlap = computeValidOverlap(cand);
    if (overlap < 0) continue;

    const { level, isFlagged } = getCandidateProgress(cand);
    const weight = getCandidateWeight(cand, level, isFlagged);
    const weighted = { cand, weight };

    if (targetLevel === 0) {
      const isSessionPeer = Boolean(level === 0 && sessionNewWordIds && sessionNewWordIds.has(cand.id));
      if (overlap === 0) {
        if (isSessionPeer || level === 1) peerZero.push(weighted);
        else if (level >= 2) encounteredZero.push(weighted);
        else unseenZero.push(weighted);
      } else {
        if (isSessionPeer || level === 1) peerRelaxed.push(weighted);
        else if (level >= 2) encounteredRelaxed.push(weighted);
        else unseenRelaxed.push(weighted);
      }
    } else {
      if (overlap === 0) {
        if (level > 0) encounteredZero.push(weighted);
        else unseenZero.push(weighted);
      } else {
        if (level > 0) encounteredRelaxed.push(weighted);
        else unseenRelaxed.push(weighted);
      }
    }
  }

  // Partition fallback records (same-POS for TC, or all-POS for Flash/Reverse)
  const fallbackEntries = requireSamePos
    ? (fallbackByPos.get(targetPos) || [])
    : allFallbacks;
  const fbZero = [];
  const fbRelaxed = [];
  for (let i = 0; i < fallbackEntries.length; i++) {
    const fb = fallbackEntries[i];
    const overlap = computeValidOverlap(fb);
    if (overlap < 0) continue;
    const weighted = { cand: fb, weight: getCandidateWeight(fb, 0, false) };
    if (overlap === 0) fbZero.push(weighted);
    else fbRelaxed.push(weighted);
  }

  if (targetLevel === 0) {
    // Familiarity-matched selection for unseen/newly previewed targets to prevent "3 familiar + 1 unfamiliar" bias
    const familiarityTargetSlots = Math.min(DISTRACTOR_COUNT, NEW_WORD_FAMILIARITY_SLOTS);
    addWeightedPool(peerZero, familiarityTargetSlots);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(encounteredZero);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(peerZero);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(fbZero);

    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(peerRelaxed, familiarityTargetSlots);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(encounteredRelaxed);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(peerRelaxed);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(fbRelaxed);

    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(unseenZero);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(unseenRelaxed);
  } else {
    // Encountered targets (level > 0): unified weighted draw across all encountered words (level > 0),
    // then academic fallback words, then remaining level 0 words.
    addWeightedPool(encounteredZero);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(fbZero);

    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(encounteredRelaxed);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(fbRelaxed);

    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(unseenZero);
    if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(unseenRelaxed);
  }

  // Emergency cross-POS fallback only when requireSamePos could not fill 3 distractors and cross-POS fallback is allowed
  if (requireSamePos && allowCrossPosFallback && chosen.length < DISTRACTOR_COUNT) {
    const crossFallback = [];
    for (let i = 0; i < allFallbacks.length; i++) {
      const fb = allFallbacks[i];
      if (fb.pos === targetPos) continue;
      if (computeValidOverlap(fb) >= 0) {
        crossFallback.push({ cand: fb, weight: getCandidateWeight(fb, 0, false) });
      }
    }
    addWeightedPool(crossFallback);

    if (chosen.length < DISTRACTOR_COUNT) {
      const crossEncountered = [];
      const crossUnseen = [];
      for (let i = 0; i < allEntries.length; i++) {
        const cand = allEntries[i];
        if (cand.pos === targetPos) continue;
        if (!allowFutureGroups && cand.group > targetGroup) continue;
        if (computeValidOverlap(cand) < 0) continue;
        const { level, isFlagged } = getCandidateProgress(cand);
        const weighted = { cand, weight: getCandidateWeight(cand, level, isFlagged) };
        if (level > 0) crossEncountered.push(weighted);
        else crossUnseen.push(weighted);
      }
      addWeightedPool(crossEncountered);
      if (chosen.length < DISTRACTOR_COUNT) addWeightedPool(crossUnseen);
    }
  }

  return chosen.slice(0, DISTRACTOR_COUNT);
}
