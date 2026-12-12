/**
 * Canonical domain types for SplitRight.
 *
 * All currency values are stored as integer cents (e.g. 1250 === $12.50)
 * to eliminate IEEE 754 floating-point precision errors.
 *
 * These contracts are intentionally framework-agnostic and mirrorable to
 * Pydantic schemas for a Phase 2 AI/backend service.
 */

export type Cents = number;

export type ItemSource = 'manual' | 'ai_ocr';

export type TotalInputMode = 'final_total' | 'tax_and_tip';

export type ChargeUnit = 'percent' | 'cents';

export interface Person {
  id: string;
  name: string;
  colorIndex: number;
}

export interface LineItem {
  id: string;
  name: string;
  priceCents: Cents;
  assigneeIds: string[];
  /** Provenance metadata for Phase 2 AI receipt ingestion */
  source: ItemSource;
  /** Optional 0..1 extraction confidence from a vision/LLM parser */
  confidence?: number;
  /** Optional raw receipt line text prior to normalization */
  rawText?: string;
}

export interface TaxTipConfig {
  taxValue: number;
  taxUnit: ChargeUnit;
  tipValue: number;
  tipUnit: ChargeUnit;
}

export interface ReceiptState {
  schemaVersion: 1;
  title: string;
  people: Person[];
  items: LineItem[];
  totalMode: TotalInputMode;
  finalTotalCents: Cents | null;
  taxTip: TaxTipConfig;
  /**
   * Optional printed subtotal (e.g. extracted via OCR in Phase 2).
   * When present, the deterministic validator checks sum(items) === printedSubtotalCents.
   */
  printedSubtotalCents?: Cents | null;
}

export type ValidationSeverity = 'error' | 'warning' | 'info';

export type ValidationCode =
  | 'NO_PEOPLE'
  | 'EMPTY_ITEMS'
  | 'UNASSIGNED_ITEMS'
  | 'SUBTOTAL_MISMATCH'
  | 'TOTAL_BELOW_SUBTOTAL'
  | 'ZERO_SUBTOTAL_WITH_TOTAL'
  | 'LOW_CONFIDENCE_ITEMS';

export interface ValidationIssue {
  code: ValidationCode;
  severity: ValidationSeverity;
  message: string;
  affectedItemIds?: string[];
  discrepancyCents?: Cents;
}

export interface ValidationReport {
  issues: ValidationIssue[];
  isReconciled: boolean;
  unassignedItemIds: string[];
  lowConfidenceItemIds: string[];
  subtotalDiscrepancyCents: Cents | null;
}

export interface PersonItemShare {
  itemId: string;
  itemName: string;
  itemTotalCents: Cents;
  splitCount: number;
  /** Rounded display share for individual item breakdown */
  displayShareCents: Cents;
}

export interface PersonBreakdown {
  personId: string;
  personName: string;
  colorIndex: number;
  subtotalCents: Cents;
  extrasCents: Cents;
  totalOwedCents: Cents;
  items: PersonItemShare[];
}

export interface UnassignedBreakdown {
  itemCount: number;
  subtotalCents: Cents;
  extrasCents: Cents;
  totalCents: Cents;
}

export interface SplitResult {
  itemsSubtotalCents: Cents;
  effectiveTotalCents: Cents;
  extrasCents: Cents;
  multiplier: number | null;
  computedTaxCents: Cents;
  computedTipCents: Cents;
  people: PersonBreakdown[];
  unassigned: UnassignedBreakdown;
  reconciledTotalCents: Cents;
  isExactMatch: boolean;
}
