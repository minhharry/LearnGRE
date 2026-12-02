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

const MIN_KEYWORD_LENGTH = distractorConfig.definition_min_keyword_length;
const DISTRACTOR_COUNT = distractorConfig.distractor_count;
const MAX_RELAXED_OVERLAP = distractorConfig.max_relaxed_keyword_overlap;
const DEFAULT_CROSS_POS_FALLBACK = distractorConfig.allow_cross_pos_fallback;
const DEFAULT_GROUP = generationConfig.default_group;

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
  for (const [posKey, records] of Object.entries(ACADEMIC_FALLBACK_RECORDS)) {
    const indexedFallbacks = records.map((rec) => {
      const lowerWord = rec.word.toLowerCase().trim();
      const keywordSet = extractSignificantKeywords([
        ...(rec.definitions || []),
        rec.vi_gloss || '',
      ]);
      return {
        item: rec,
        id: rec.id,
        group: 0,
        pos: posKey,
        lowerWord,
        synonymsLower: [],
        formsSet: new Set(),
        defKeywords: Array.from(keywordSet),
      };
    });
    fallbackByPos.set(posKey, indexedFallbacks);
  }

  cached = {
    synonymsByWord,
    reverseSynonymsByWord,
    entriesByPos,
    allEntries,
    fallbackByPos,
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
 * Selects 3 high-quality distractors for Flash Recall & Text Completion for a target word.
 * Prioritizes candidates with low SRS levels (Levels 1, 2, then 3) having the same POS,
 * excluding Level 0 words from primary consideration.
 *
 * @param {Object} targetWord - The target vocabulary item.
 * @param {Array<Object>} allVocabList - Full list of loaded vocabulary items.
 * @param {Object|null} [storageData=null] - User storage data with SRS progress per word.
 * @param {Object} [options={}] - Selection options ({ allowCrossPosFallback?: boolean }).
 * @returns {Array<Object>} Array of 3 distractor word objects.
 */
export function selectFlashDistractors(targetWord, allVocabList, storageData = null, options = {}) {
  const { allowCrossPosFallback = DEFAULT_CROSS_POS_FALLBACK } = options;
  const targetId = targetWord.id;
  const targetWordLower = targetWord.word.toLowerCase().trim();
  const targetPos = targetWord.pos;
  const targetGroup = targetWord.group || DEFAULT_GROUP;

  const index = getOrBuildVocabIndex(allVocabList);
  const { synonymsByWord, reverseSynonymsByWord, entriesByPos, fallbackByPos } = index;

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
    if (cand.group && cand.group > targetGroup) return -1;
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

  // Buckets split into zero-overlap and relaxed-overlap to avoid re-scanning in Pass 2
  const l12Zero = [];
  const l3Zero = [];
  const l4Zero = [];
  const l0Zero = [];
  const l12Relaxed = [];
  const l3Relaxed = [];
  const l4Relaxed = [];
  const l0Relaxed = [];

  const samePosEntries = entriesByPos.get(targetPos) || [];
  for (let i = 0; i < samePosEntries.length; i++) {
    const cand = samePosEntries[i];
    if (cand.group > targetGroup) continue;
    const overlap = computeValidOverlap(cand);
    if (overlap < 0) continue;

    const rec = wordsMap ? wordsMap[cand.id] : null;
    const level = rec ? (rec.level ?? 0) : 0;
    const isFlagged = rec ? Boolean(rec.flagged_error) : false;

    if (overlap === 0) {
      if (isFlagged || level === 1 || level === 2) l12Zero.push(cand);
      else if (level === 3) l3Zero.push(cand);
      else if (level === 4) l4Zero.push(cand);
      else l0Zero.push(cand);
    } else {
      if (isFlagged || level === 1 || level === 2) l12Relaxed.push(cand);
      else if (level === 3) l3Relaxed.push(cand);
      else if (level === 4) l4Relaxed.push(cand);
      else l0Relaxed.push(cand);
    }
  }

  const chosen = [];
  const chosenIds = new Set();
  const chosenWords = new Set();

  const addPool = (pool) => {
    if (!pool || pool.length === 0 || chosen.length >= DISTRACTOR_COUNT) return;
    const shuffled = shuffleArray(pool);
    for (let i = 0; i < shuffled.length; i++) {
      if (chosen.length >= DISTRACTOR_COUNT) break;
      const cand = shuffled[i];
      const w = cand.lowerWord;
      if (chosenIds.has(cand.id) || chosenWords.has(w)) continue;

      const itemSyns = synonymsByWord.get(w);
      let conflictsWithChosen = false;
      for (let j = 0; j < chosen.length; j++) {
        const existing = chosen[j];
        const exWord = existing.word.toLowerCase().trim();
        const exSyns = synonymsByWord.get(exWord);
        if (sharesSynonymRelation(w, itemSyns, exWord, exSyns)) {
          conflictsWithChosen = true;
          break;
        }
      }
      if (conflictsWithChosen) continue;

      chosen.push(cand.item);
      chosenIds.add(cand.id);
      chosenWords.add(w);
    }
  };

  // Partition fallback records for targetPos once
  const targetFallbacks = fallbackByPos.get(targetPos) || [];
  const fbZero = [];
  const fbRelaxed = [];
  for (let i = 0; i < targetFallbacks.length; i++) {
    const fb = targetFallbacks[i];
    const overlap = computeValidOverlap(fb);
    if (overlap === 0) fbZero.push(fb);
    else if (overlap > 0) fbRelaxed.push(fb);
  }

  // Pass 1: Strict zero-keyword-overlap across priority pools (matches generate_data.py)
  addPool(l12Zero);
  if (chosen.length < DISTRACTOR_COUNT) addPool(l3Zero);
  if (chosen.length < DISTRACTOR_COUNT) addPool(l4Zero);
  if (chosen.length < DISTRACTOR_COUNT) addPool(fbZero);
  if (chosen.length < DISTRACTOR_COUNT) addPool(l0Zero);

  // Pass 2: Relax keyword overlap up to configured threshold if pool is still short
  if (chosen.length < DISTRACTOR_COUNT) addPool(l12Relaxed);
  if (chosen.length < DISTRACTOR_COUNT) addPool(l3Relaxed);
  if (chosen.length < DISTRACTOR_COUNT) addPool(l4Relaxed);
  if (chosen.length < DISTRACTOR_COUNT) addPool(fbRelaxed);
  if (chosen.length < DISTRACTOR_COUNT) addPool(l0Relaxed);

  // Pass 3: Cross-POS fallback only when permitted and same-POS could not fill 3 distractors
  if (allowCrossPosFallback && chosen.length < DISTRACTOR_COUNT) {
    for (const [posKey, fbEntries] of fallbackByPos.entries()) {
      if (posKey === targetPos) continue;
      const validFb = fbEntries.filter((cand) => computeValidOverlap(cand) >= 0);
      addPool(validFb);
      if (chosen.length >= DISTRACTOR_COUNT) break;
    }
  }
  if (allowCrossPosFallback && chosen.length < DISTRACTOR_COUNT) {
    const otherPosMatches = [];
    for (const [posKey, posEntries] of entriesByPos.entries()) {
      if (posKey === targetPos) continue;
      for (let i = 0; i < posEntries.length; i++) {
        const cand = posEntries[i];
        if (cand.group <= targetGroup && computeValidOverlap(cand) >= 0) {
          otherPosMatches.push(cand);
        }
      }
    }
    addPool(otherPosMatches);
  }

  return chosen.slice(0, DISTRACTOR_COUNT);
}
