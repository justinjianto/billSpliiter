import type { Cents, LineItem, ReceiptState } from '../domain/types';

/**
 * Phase 2 AI-Ready Ingestion Contracts & Deterministic Guardrail Bridges.
 *
 * When a thin AI backend (e.g. FastAPI + Vision LLM / Structured Outputs)
 * is connected in Phase 2, it returns these typed contracts. The pure helper
 * functions below apply drafts/patches safely while rejecting invalid or
 * hallucinated IDs before state ever reaches the calculation engine.
 */

export interface ParsedReceiptItemDraft {
  name: string;
  priceCents: Cents;
  confidence?: number;
  rawText?: string;
}

export interface ParsedReceiptDraft {
  title?: string;
  items: ParsedReceiptItemDraft[];
  printedSubtotalCents?: Cents | null;
  taxCents?: Cents | null;
  tipCents?: Cents | null;
  finalTotalCents?: Cents | null;
  /** Optional semantic notices surfaced by an LLM (e.g. "18% auto-gratuity detected") */
  semanticWarnings?: string[];
}

export interface AssignmentPatch {
  itemId: string;
  assigneeIds: string[];
  mode: 'replace' | 'add' | 'remove';
}

export interface ReceiptIngestionAdapter {
  parseReceiptImage(file: File): Promise<ParsedReceiptDraft>;
  assignFromNaturalLanguage(
    instruction: string,
    state: ReceiptState,
  ): Promise<AssignmentPatch[]>;
}

/**
 * Applies a structured receipt draft (from manual JSON import or Phase 2 OCR)
 * onto an existing ReceiptState while preserving the current people list.
 */
export function applyParsedReceiptDraft(
  currentState: ReceiptState,
  draft: ParsedReceiptDraft,
  idFactory: () => string = () => crypto.randomUUID(),
): ReceiptState {
  const normalizedItems: LineItem[] = draft.items
    .filter((item) => Number.isFinite(item.priceCents) && item.priceCents >= 0)
    .map((item) => ({
      id: idFactory(),
      name: item.name.trim() || 'Untitled Item',
      priceCents: Math.round(item.priceCents),
      assigneeIds: [],
      source: 'ai_ocr',
      confidence: item.confidence,
      rawText: item.rawText,
    }));

  return {
    ...currentState,
    title: draft.title?.trim() || currentState.title,
    items: normalizedItems,
    totalMode: 'final_total',
    finalTotalCents:
      draft.finalTotalCents !== undefined && draft.finalTotalCents !== null
        ? Math.max(0, Math.round(draft.finalTotalCents))
        : currentState.finalTotalCents,
    printedSubtotalCents:
      draft.printedSubtotalCents !== undefined
        ? draft.printedSubtotalCents
        : null,
  };
}

/**
 * Deterministically applies natural-language assignment patches while
 * filtering out any hallucinated personId or itemId values.
 */
export function applyAssignmentPatches(
  state: ReceiptState,
  patches: AssignmentPatch[],
): { nextState: ReceiptState; rejectedCount: number } {
  const validPersonIds = new Set(state.people.map((p) => p.id));
  const validItemIds = new Set(state.items.map((i) => i.id));

  let rejectedCount = 0;
  const patchByItem = new Map<string, AssignmentPatch[]>();

  for (const patch of patches) {
    if (!validItemIds.has(patch.itemId)) {
      rejectedCount += 1;
      continue;
    }
    const existing = patchByItem.get(patch.itemId) ?? [];
    existing.push(patch);
    patchByItem.set(patch.itemId, existing);
  }

  const nextItems = state.items.map((item) => {
    const itemPatches = patchByItem.get(item.id);
    if (!itemPatches || itemPatches.length === 0) return item;

    let currentSet = new Set(item.assigneeIds);
    for (const patch of itemPatches) {
      const validIds = patch.assigneeIds.filter((id) => {
        const ok = validPersonIds.has(id);
        if (!ok) rejectedCount += 1;
        return ok;
      });

      if (patch.mode === 'replace') {
        currentSet = new Set(validIds);
      } else if (patch.mode === 'add') {
        for (const id of validIds) currentSet.add(id);
      } else if (patch.mode === 'remove') {
        for (const id of validIds) currentSet.delete(id);
      }
    }

    return {
      ...item,
      assigneeIds: Array.from(currentSet),
    };
  });

  return {
    nextState: { ...state, items: nextItems },
    rejectedCount,
  };
}
