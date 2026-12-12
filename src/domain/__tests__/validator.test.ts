import { describe, expect, it } from 'vitest';
import type { ReceiptState } from '../types';
import { validateReceipt } from '../validator';

function createState(overrides?: Partial<ReceiptState>): ReceiptState {
  return {
    schemaVersion: 1,
    title: 'Lunch',
    people: [
      { id: 'p1', name: 'Alice', colorIndex: 0 },
      { id: 'p2', name: 'Bob', colorIndex: 1 },
    ],
    items: [
      { id: 'i1', name: 'Pho', priceCents: 1600, assigneeIds: ['p1'], source: 'manual' },
      { id: 'i2', name: 'Banh Mi', priceCents: 1200, assigneeIds: ['p2'], source: 'manual' },
    ],
    totalMode: 'final_total',
    finalTotalCents: 3500,
    taxTip: {
      taxValue: 8.5,
      taxUnit: 'percent',
      tipValue: 18,
      tipUnit: 'percent',
    },
    ...overrides,
  };
}

describe('validateReceipt (deterministic verifier)', () => {
  it('marks a complete, assigned receipt as reconciled with no issues', () => {
    const report = validateReceipt(createState());
    expect(report.isReconciled).toBe(true);
    expect(report.issues).toHaveLength(0);
    expect(report.unassignedItemIds).toEqual([]);
  });

  it('flags unassigned items with exact affected IDs and remaining total', () => {
    const state = createState({
      items: [
        { id: 'i1', name: 'Pho', priceCents: 1600, assigneeIds: ['p1'], source: 'manual' },
        { id: 'i2', name: 'Spring Rolls', priceCents: 800, assigneeIds: [], source: 'manual' },
      ],
      finalTotalCents: 3000,
    });

    const report = validateReceipt(state);
    expect(report.isReconciled).toBe(false);
    expect(report.unassignedItemIds).toEqual(['i2']);
    const issue = report.issues.find((i) => i.code === 'UNASSIGNED_ITEMS');
    expect(issue).toBeDefined();
    expect(issue?.discrepancyCents).toBe(1000);
  });

  it('detects printed subtotal mismatch (Phase 2 AI OCR verification guardrail)', () => {
    // AI extracted items totaling $28.00, but receipt printed subtotal was $34.50
    const state = createState({
      printedSubtotalCents: 3450,
    });

    const report = validateReceipt(state);
    expect(report.isReconciled).toBe(false);
    expect(report.subtotalDiscrepancyCents).toBe(-650);
    const mismatch = report.issues.find((i) => i.code === 'SUBTOTAL_MISMATCH');
    expect(mismatch?.severity).toBe('error');
    expect(mismatch?.message).toContain('$6.50 short of');
  });

  it('flags low-confidence AI-extracted items for human-in-the-loop review', () => {
    const state = createState({
      items: [
        {
          id: 'i1',
          name: 'Chicken Katsu',
          priceCents: 1800,
          assigneeIds: ['p1'],
          source: 'ai_ocr',
          confidence: 0.96,
          rawText: 'CHK KTSU 18.00',
        },
        {
          id: 'i2',
          name: 'Mystery Drink',
          priceCents: 650,
          assigneeIds: ['p2'],
          source: 'ai_ocr',
          confidence: 0.62,
          rawText: 'MYS DRK 6.50',
        },
      ],
    });

    const report = validateReceipt(state);
    expect(report.lowConfidenceItemIds).toEqual(['i2']);
    const lowConf = report.issues.find((i) => i.code === 'LOW_CONFIDENCE_ITEMS');
    expect(lowConf?.severity).toBe('warning');
  });

  it('warns when final total is lower than items subtotal', () => {
    const report = validateReceipt(createState({ finalTotalCents: 2000 }));
    const issue = report.issues.find((i) => i.code === 'TOTAL_BELOW_SUBTOTAL');
    expect(issue?.severity).toBe('warning');
    expect(issue?.discrepancyCents).toBe(-800);
  });
});
