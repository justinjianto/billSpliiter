import { calculateSplit } from './calculator';
import { formatCents } from './money';
import type {
  ReceiptState,
  SplitResult,
  ValidationIssue,
  ValidationReport,
} from './types';

export const DEFAULT_AI_CONFIDENCE_THRESHOLD = 0.85;

/**
 * Deterministic receipt verifier.
 *
 * Phase 1: Surfaces user-facing guardrails (unassigned items, total < subtotal,
 * zero-subtotal edge cases).
 * Phase 2: Serves as the exact programmatic guardrail for AI receipt extraction
 * (checking sum(items) === printedSubtotalCents and low-confidence OCR lines)
 * to decide whether to trigger a targeted LLM retry or human-in-the-loop review.
 */
export function validateReceipt(
  state: ReceiptState,
  precomputedSplit?: SplitResult,
  confidenceThreshold: number = DEFAULT_AI_CONFIDENCE_THRESHOLD,
): ValidationReport {
  const split = precomputedSplit ?? calculateSplit(state);
  const validPersonIds = new Set(state.people.map((p) => p.id));
  const issues: ValidationIssue[] = [];

  if (state.people.length === 0) {
    issues.push({
      code: 'NO_PEOPLE',
      severity: 'info',
      message: 'Add at least one person to start assigning items.',
    });
  }

  if (state.items.length === 0) {
    issues.push({
      code: 'EMPTY_ITEMS',
      severity: 'info',
      message: 'Add receipt items to calculate the proportional split.',
    });
  }

  const unassignedItemIds = state.items
    .filter(
      (item) =>
        item.assigneeIds.filter((id) => validPersonIds.has(id)).length === 0,
    )
    .map((item) => item.id);

  if (unassignedItemIds.length > 0 && state.people.length > 0) {
    const count = unassignedItemIds.length;
    issues.push({
      code: 'UNASSIGNED_ITEMS',
      severity: 'warning',
      message: `${count} ${count === 1 ? 'item is' : 'items are'} unassigned (${formatCents(split.unassigned.totalCents)} of the total). Assign ${count === 1 ? 'it' : 'them'} to include in someone's share.`,
      affectedItemIds: unassignedItemIds,
      discrepancyCents: split.unassigned.totalCents,
    });
  }

  let subtotalDiscrepancyCents: number | null = null;
  if (
    state.printedSubtotalCents !== undefined &&
    state.printedSubtotalCents !== null
  ) {
    subtotalDiscrepancyCents =
      split.itemsSubtotalCents - state.printedSubtotalCents;
    if (subtotalDiscrepancyCents !== 0) {
      const direction = subtotalDiscrepancyCents > 0 ? 'over' : 'short of';
      issues.push({
        code: 'SUBTOTAL_MISMATCH',
        severity: 'error',
        message: `Items sum to ${formatCents(split.itemsSubtotalCents)}, which is ${formatCents(Math.abs(subtotalDiscrepancyCents))} ${direction} the receipt subtotal (${formatCents(state.printedSubtotalCents)}).`,
        discrepancyCents: subtotalDiscrepancyCents,
      });
    }
  }

  if (
    state.totalMode === 'final_total' &&
    state.finalTotalCents !== null &&
    split.itemsSubtotalCents > 0 &&
    state.finalTotalCents < split.itemsSubtotalCents
  ) {
    const diff = split.itemsSubtotalCents - state.finalTotalCents;
    issues.push({
      code: 'TOTAL_BELOW_SUBTOTAL',
      severity: 'warning',
      message: `Final total (${formatCents(state.finalTotalCents)}) is ${formatCents(diff)} less than the items subtotal (${formatCents(split.itemsSubtotalCents)}). Shares are scaled down proportionally—double-check if that wasn't a discount.`,
      discrepancyCents: -diff,
    });
  }

  if (split.itemsSubtotalCents === 0 && split.effectiveTotalCents > 0) {
    issues.push({
      code: 'ZERO_SUBTOTAL_WITH_TOTAL',
      severity: 'error',
      message: `Cannot proportionally distribute ${formatCents(split.effectiveTotalCents)} when the items subtotal is $0.00.`,
      discrepancyCents: split.effectiveTotalCents,
    });
  }

  const lowConfidenceItemIds = state.items
    .filter(
      (item) =>
        item.source === 'ai_ocr' &&
        item.confidence !== undefined &&
        item.confidence < confidenceThreshold,
    )
    .map((item) => item.id);

  if (lowConfidenceItemIds.length > 0) {
    const count = lowConfidenceItemIds.length;
    issues.push({
      code: 'LOW_CONFIDENCE_ITEMS',
      severity: 'warning',
      message: `${count} AI-extracted ${count === 1 ? 'item has' : 'items have'} low confidence and should be reviewed.`,
      affectedItemIds: lowConfidenceItemIds,
    });
  }

  const isReconciled =
    split.isExactMatch &&
    unassignedItemIds.length === 0 &&
    (subtotalDiscrepancyCents === null || subtotalDiscrepancyCents === 0) &&
    split.itemsSubtotalCents > 0;

  return {
    issues,
    isReconciled,
    unassignedItemIds,
    lowConfidenceItemIds,
    subtotalDiscrepancyCents,
  };
}
