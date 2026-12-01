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

  // Build target synonym set (1-hop bidirectional across allVocabList)
  const targetSynonyms = new Set(
    (targetWord.synonyms || []).map((s) => s.toLowerCase().trim())
  );
  targetSynonyms.add(targetWordLower);

  const synonymsByWord = new Map();
  for (const item of allVocabList) {
    if (!item || !item.word) continue;
    const w = item.word.toLowerCase().trim();
    const set = synonymsByWord.get(w) || new Set([w]);
    for (const syn of item.synonyms || []) {
      const s = syn.toLowerCase().trim();
      if (s) {
        set.add(s);
        if (s === targetWordLower) {
          targetSynonyms.add(w);
        }
      }
    }
    synonymsByWord.set(w, set);
  }

  // Build target family forms set
  const targetForms = extractFormsSet(targetWord);

  // Target definition keywords
  const targetDefKeywords = extractSignificantKeywords([
    ...(targetWord.definitions || []),
    targetWord.vi_gloss || '',
  ]);

  // Filter candidates with configurable keyword overlap threshold
  const isCandidateValid = (candidate, maxAllowedOverlap = 0) => {
    if (!candidate || candidate.id === targetId || !candidate.word) return false;
    const candWord = candidate.word.toLowerCase().trim();

    // Word must not match target word
    if (candWord === targetWordLower) return false;

    // CRITICAL: Strictly prohibit words from future groups (Group > targetGroup)
    if (candidate.group && candidate.group > targetGroup) {
      return false;
    }

    // 1. Cannot be in target synonyms or bidirectional lemma forms
    if (targetSynonyms.has(candWord) || targetForms.has(candWord)) {
      return false;
    }
    const candForms = extractFormsSet(candidate);
    if (candForms.has(targetWordLower)) {
      return false;
    }

    // 2. Candidate synonyms cannot intersect target synonyms
    if (candidate.synonyms && Array.isArray(candidate.synonyms)) {
      for (const syn of candidate.synonyms) {
        if (targetSynonyms.has(syn.toLowerCase().trim())) {
          return false;
        }
      }
    }

    // 3. Definition keyword overlap check
    const candKeywords = extractSignificantKeywords([
      ...(candidate.definitions || []),
      candidate.vi_gloss || '',
    ]);

    let overlapCount = 0;
    for (const kw of candKeywords) {
      if (targetDefKeywords.has(kw)) {
        overlapCount++;
        if (overlapCount > maxAllowedOverlap) return false;
      }
    }

    return true;
  };

  // Helper to extract candidate SRS level and flagged status
  const getCandidateSrsInfo = (candidate) => {
    if (!storageData || !storageData.words) {
      return { level: 0, isFlagged: false };
    }
    const rec = storageData.words[candidate.id];
    return {
      level: rec ? (rec.level ?? 0) : 0,
      isFlagged: rec ? Boolean(rec.flagged_error) : false,
    };
  };

  // Bucket candidates by POS and SRS level pools
  const samePosLevel1And2 = []; // Level 1, 2 or flagged_error (active learning / weak retention)
  const samePosLevel3 = [];      // Level 3 (reviewing)
  const samePosLevel4 = [];      // Level 4 (mastered)
  const samePosLevel0 = [];      // Level 0 (unseen - last resort fallback only)
  const otherPosMatches = [];    // Other POS candidates (last resort)

  for (const candidate of allVocabList) {
    if (!candidate || !candidate.group) continue;
    // Strictly skip any candidate from future group
    if (candidate.group > targetGroup) continue;

    if (!isCandidateValid(candidate, MAX_RELAXED_OVERLAP)) continue;

    if (candidate.pos === targetPos) {
      const { level, isFlagged } = getCandidateSrsInfo(candidate);
      if (isFlagged || level === 1 || level === 2) {
        samePosLevel1And2.push(candidate);
      } else if (level === 3) {
        samePosLevel3.push(candidate);
      } else if (level === 4) {
        samePosLevel4.push(candidate);
      } else {
        samePosLevel0.push(candidate);
      }
    } else if (allowCrossPosFallback) {
      otherPosMatches.push(candidate);
    }
  }

  const chosen = [];
  const chosenIds = new Set();
  const chosenWords = new Set();

  const addPool = (pool, maxAllowedOverlap = 0) => {
    const shuffled = shuffleArray(pool);
    for (const item of shuffled) {
      if (chosen.length >= DISTRACTOR_COUNT) break;
      const w = item.word.toLowerCase().trim();
      if (chosenIds.has(item.id) || chosenWords.has(w)) continue;
      if (!isCandidateValid(item, maxAllowedOverlap)) continue;

      // Avoid selecting two distractors that are synonyms of each other
      const itemSyns = synonymsByWord.get(w) || new Set((item.synonyms || []).map((s) => s.toLowerCase().trim()));
      const conflictsWithChosen = chosen.some((existing) => {
        const exWord = existing.word.toLowerCase().trim();
        const exSyns = synonymsByWord.get(exWord) || new Set((existing.synonyms || []).map((s) => s.toLowerCase().trim()));
        return sharesSynonymRelation(w, itemSyns, exWord, exSyns);
      });
      if (conflictsWithChosen) continue;

      chosen.push(item);
      chosenIds.add(item.id);
      chosenWords.add(w);
    }
  };

  // Pass 1: Strict zero-keyword-overlap across priority pools (matches generate_data.py)
  addPool(samePosLevel1And2, 0);
  if (chosen.length < DISTRACTOR_COUNT) addPool(samePosLevel3, 0);
  if (chosen.length < DISTRACTOR_COUNT) addPool(samePosLevel4, 0);
  if (chosen.length < DISTRACTOR_COUNT) addPool(ACADEMIC_FALLBACK_RECORDS[targetPos] || [], 0);
  if (chosen.length < DISTRACTOR_COUNT) addPool(samePosLevel0, 0);

  // Pass 2: Relax keyword overlap up to configured threshold if pool is still short
  if (chosen.length < DISTRACTOR_COUNT) addPool(samePosLevel1And2, MAX_RELAXED_OVERLAP);
  if (chosen.length < DISTRACTOR_COUNT) addPool(samePosLevel3, MAX_RELAXED_OVERLAP);
  if (chosen.length < DISTRACTOR_COUNT) addPool(samePosLevel4, MAX_RELAXED_OVERLAP);
  if (chosen.length < DISTRACTOR_COUNT) addPool(ACADEMIC_FALLBACK_RECORDS[targetPos] || [], MAX_RELAXED_OVERLAP);
  if (chosen.length < DISTRACTOR_COUNT) addPool(samePosLevel0, MAX_RELAXED_OVERLAP);

  // Pass 3: Cross-POS fallback only when permitted (e.g. Flash Recall)
  if (allowCrossPosFallback && chosen.length < DISTRACTOR_COUNT) {
    for (const [posKey, records] of Object.entries(ACADEMIC_FALLBACK_RECORDS)) {
      if (posKey !== targetPos) {
        addPool(records, MAX_RELAXED_OVERLAP);
        if (chosen.length >= DISTRACTOR_COUNT) break;
      }
    }
  }
  if (allowCrossPosFallback && chosen.length < DISTRACTOR_COUNT) {
    addPool(otherPosMatches, MAX_RELAXED_OVERLAP);
  }

  return chosen.slice(0, DISTRACTOR_COUNT);
}
