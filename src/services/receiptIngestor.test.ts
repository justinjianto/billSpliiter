import { describe, expect, it } from 'vitest';
import type { ReceiptState } from '../domain/types';
import { validateReceipt } from '../domain/validator';
import {
  applyAssignmentPatches,
  applyParsedReceiptDraft,
} from './receiptIngestor';

function makeBaseState(): ReceiptState {
  return {
    schemaVersion: 1,
    title: '',
    people: [
      { id: 'p1', name: 'Alice', colorIndex: 0 },
      { id: 'p2', name: 'Bob', colorIndex: 1 },
    ],
    items: [],
    totalMode: 'final_total',
    finalTotalCents: null,
    taxTip: {
      taxValue: 8.5,
      taxUnit: 'percent',
      tipValue: 18,
      tipUnit: 'percent',
    },
  };
}

describe('receiptIngestor (AI-ready ingestion & guardrails)', () => {
  it('applies a parsed OCR draft and preserves printedSubtotalCents for validation', () => {
    let counter = 0;
    const next = applyParsedReceiptDraft(
      makeBaseState(),
      {
        title: 'Noodle House',
        items: [
          { name: 'Ramen', priceCents: 1800, confidence: 0.98, rawText: 'RAMEN 18.00' },
          { name: 'Gyoza', priceCents: 900, confidence: 0.72, rawText: 'GYZA 9.00' },
        ],
        printedSubtotalCents: 3000, // intentional $3.00 discrepancy to verify guardrail
        finalTotalCents: 3600,
      },
      () => `ai-${++counter}`,
    );

    expect(next.title).toBe('Noodle House');
    expect(next.items).toHaveLength(2);
    expect(next.items[0]?.source).toBe('ai_ocr');
    expect(next.finalTotalCents).toBe(3600);
    expect(next.printedSubtotalCents).toBe(3000);

    const report = validateReceipt(next);
    expect(report.subtotalDiscrepancyCents).toBe(-300);
    expect(report.lowConfidenceItemIds).toEqual(['ai-2']);
  });

  it('rejects hallucinated itemId and personId references in assignment patches', () => {
    const state: ReceiptState = {
      ...makeBaseState(),
      items: [
        { id: 'i1', name: 'Ramen', priceCents: 1800, assigneeIds: [], source: 'manual' },
      ],
    };

    const { nextState, rejectedCount } = applyAssignmentPatches(state, [
      { itemId: 'i1', assigneeIds: ['p1', 'hallucinated-person'], mode: 'replace' },
      { itemId: 'hallucinated-item', assigneeIds: ['p2'], mode: 'add' },
    ]);

    expect(rejectedCount).toBe(2);
    expect(nextState.items[0]?.assigneeIds).toEqual(['p1']);
  });
});
