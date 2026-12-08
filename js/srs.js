/**
 * SRS Module: Cram-Mode Leitner 4-Level State Machine,
 * Behavioral Telemetry & Error Notebook Logic.
 * System: LearnGRE Zero-Friction Desktop-Web App
 */

import { APP_CONFIG } from './config.js';

const srsConfigData = APP_CONFIG.srs || {};

export const SRS_CONFIG = {
  intervals_hours: {
    ...(srsConfigData.intervals_hours || {}),
  },
  level_4_extension_hours: srsConfigData.level_4_extension_hours,
  penalty_reset_hours: srsConfigData.penalty_reset_hours,
  due_lookahead_ms: (srsConfigData.due_lookahead_minutes ?? 0) * 60 * 1000,
  mastery_consecutive_correct: srsConfigData.mastery_consecutive_correct,
  fluent_recall_multiplier: srsConfigData.fluent_recall_multiplier,
  blind_tap_threshold_seconds: srsConfigData.blind_tap_threshold_seconds,
  flash_recall_expected_seconds: srsConfigData.flash_recall_expected_seconds,
  text_completion_base_expected_seconds: srsConfigData.text_completion_base_expected_seconds,
  text_completion_word_time_multiplier: srsConfigData.text_completion_word_time_multiplier,
};

/**
 * Calculates expected response time (in seconds) for telemetry.
 */
export function calculateExpectedTimeSeconds(questionType, sentenceText = '') {
  if (questionType === 'TC') {
    const wordCount = sentenceText ? sentenceText.trim().split(/\s+/).length : 20;
    return (
      SRS_CONFIG.text_completion_base_expected_seconds +
      wordCount * SRS_CONFIG.text_completion_word_time_multiplier
    );
  }
  // Default for Flash Recall & Speed Match pair
  return SRS_CONFIG.flash_recall_expected_seconds;
}

/**
 * Evaluates behavioral telemetry: 'fluent', 'hesitant', or 'blind_tap'.
 */
export function classifyTelemetry(elapsedSeconds, expectedSeconds, questionType, isFirstEncounter = false) {
  if (
    questionType === 'TC' &&
    isFirstEncounter &&
    elapsedSeconds < SRS_CONFIG.blind_tap_threshold_seconds
  ) {
    return 'blind_tap';
  }

  if (elapsedSeconds <= expectedSeconds * SRS_CONFIG.fluent_recall_multiplier) {
    return 'fluent';
  }
  return 'hesitant';
}

/**
 * Helper to compute future timestamp in ISO string.
 */
function getFutureIsoTimestamp(hoursAhead) {
  const future = new Date();
  future.setTime(future.getTime() + hoursAhead * 60 * 60 * 1000);
  return future.toISOString();
}

/**
 * Evaluates question answer and updates word record according to Leitner 4-Level table.
 *
 * @param {Object} wordRecord - Current progress object of the target word.
 * @param {boolean} isCorrect - Whether user chose the right answer.
 * @param {number} responseTimeMs - Time taken in milliseconds.
 * @param {string} questionType - 'TC' | 'FLASH' | 'REVERSE_FLASH' | 'BLIND_RECALL' | 'SPEED_MATCH'.
 * @param {string} sentenceText - The sentence text for TC (to compute expected time).
 * @param {boolean} isFirstEncounter - Whether this is the first encounter.
 * @param {boolean} hasBeenPromotedThisSession - Whether word was already promoted this session.
 * @returns {Object} { updatedRecord, reaction, levelPromoted, retestNeeded }
 */
export function evaluateWordAnswer(
  wordRecord,
  isCorrect,
  responseTimeMs,
  questionType,
  sentenceText = '',
  isFirstEncounter = false,
  hasBeenPromotedThisSession = false
) {
  const currentRecord = { ...wordRecord };
  const elapsedSeconds = responseTimeMs / 1000.0;
  const expectedSeconds = calculateExpectedTimeSeconds(questionType, sentenceText);
  const reaction = classifyTelemetry(elapsedSeconds, expectedSeconds, questionType, isFirstEncounter);

  // Update rolling average response time
  const totalAnswers = (currentRecord.consecutive_correct || 0) + (currentRecord.mistake_count || 0) + 1;
  const oldAvg = currentRecord.avg_response_ms || responseTimeMs;
  currentRecord.avg_response_ms = Math.round((oldAvg * (totalAnswers - 1) + responseTimeMs) / totalAnswers);

  let levelPromoted = false;
  let retestNeeded = false;
  const currentLevel = currentRecord.level || 0;

  if (isCorrect) {
    if (reaction === 'fluent') {
      currentRecord.consecutive_correct = (currentRecord.consecutive_correct || 0) + 1;

      // Check Spaced Promotion eligibility:
      // Promotion to next level requires:
      // 1. Not already promoted in the current session
      // 2. Either word is Level 0 (first encounter) OR current time + lookahead >= next_review (due for formal review)
      const reviewCutoffMs = Date.now() + (SRS_CONFIG.due_lookahead_ms || 0);
      const isDueForReview =
        !currentRecord.next_review || reviewCutoffMs >= new Date(currentRecord.next_review).getTime();
      const canPromote = !hasBeenPromotedThisSession && (currentLevel === 0 || isDueForReview);

      if (currentLevel === 0) {
        currentRecord.level = 1;
        currentRecord.status = 'learning';
        currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_1);
        levelPromoted = true;
      } else if (currentLevel === 1) {
        if (canPromote) {
          currentRecord.level = 2;
          currentRecord.status = 'learning';
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_2);
          levelPromoted = true;
        } else if (isDueForReview) {
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_1);
        }
      } else if (currentLevel === 2) {
        if (canPromote) {
          currentRecord.level = 3;
          currentRecord.status = 'reviewing';
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_3);
          levelPromoted = true;
        } else if (isDueForReview) {
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_2);
        }
      } else if (currentLevel === 3) {
        if (currentRecord.consecutive_correct >= SRS_CONFIG.mastery_consecutive_correct && canPromote) {
          currentRecord.level = 4;
          currentRecord.status = 'mastered';
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_4);
          levelPromoted = true;
        } else if (isDueForReview) {
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_3);
        }
      } else if (currentLevel === 4) {
        // Extend Level 4 only when due for review
        if (isDueForReview) {
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.level_4_extension_hours);
        }
      }

      // Auto-Unflag if consecutive_correct >= 3 with Fluent Recall
      if (currentRecord.consecutive_correct >= SRS_CONFIG.mastery_consecutive_correct) {
        currentRecord.flagged_error = false;
      }
    } else {
      // Hesitant or Blind Tap: Keep Level, queue for re-test, reset next_review per Leitner table
      const reviewCutoffMs = Date.now() + (SRS_CONFIG.due_lookahead_ms || 0);
      const isDueForReview =
        !currentRecord.next_review || reviewCutoffMs >= new Date(currentRecord.next_review).getTime();
      retestNeeded = true;
      if (currentLevel === 0) {
        currentRecord.level = 1;
        currentRecord.status = 'learning';
        currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_1);
        levelPromoted = true;
      } else if (currentLevel === 1) {
        if (isDueForReview) {
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_1);
        }
      } else if (currentLevel === 2) {
        if (isDueForReview) {
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_2);
        }
      } else if (currentLevel === 3) {
        if (isDueForReview) {
          currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_3);
        }
      } else if (currentLevel === 4) {
        // Hesitant Level 4: maintain Level 4, schedule re-review in 1 hour
        currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.penalty_reset_hours);
      }
    }
  } else {
    // Incorrect answer
    retestNeeded = true;
    currentRecord.mistake_count = (currentRecord.mistake_count || 0) + 1;
    currentRecord.consecutive_correct = 0;

    // Error Notebook Auto-Flagging:
    // 1. False Confidence: TC mistake with delta_t <= base expected seconds
    // 2. Repeated mistake (mistake_count >= 2) or previous level >= 3
    const falseConfidenceThresholdMs = SRS_CONFIG.text_completion_base_expected_seconds * 1000;
    if (
      (questionType === 'TC' && responseTimeMs <= falseConfidenceThresholdMs) ||
      currentRecord.mistake_count >= 2 ||
      currentLevel >= 3
    ) {
      currentRecord.flagged_error = true;
    }

    // Leitner Demotion
    if (currentLevel === 0) {
      currentRecord.level = 1;
      currentRecord.status = 'learning';
      currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.penalty_reset_hours);
    } else if (currentLevel === 1) {
      currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.penalty_reset_hours);
    } else if (currentLevel === 2) {
      currentRecord.level = 1;
      currentRecord.status = 'learning';
      currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_1);
    } else if (currentLevel === 3) {
      currentRecord.level = 1;
      currentRecord.status = 'learning';
      currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_1);
    } else if (currentLevel === 4) {
      currentRecord.level = 2;
      currentRecord.status = 'learning';
      currentRecord.next_review = getFutureIsoTimestamp(SRS_CONFIG.intervals_hours.level_2);
    }
  }

  return {
    updatedRecord: currentRecord,
    reaction,
    levelPromoted,
    retestNeeded,
  };
}
