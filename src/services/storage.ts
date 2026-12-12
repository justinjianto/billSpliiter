import type { ReceiptState } from '../domain/types';

const STORAGE_KEY = 'splitright:receipt:v1';

export function createEmptyReceiptState(): ReceiptState {
  return {
    schemaVersion: 1,
    title: '',
    people: [],
    items: [],
    totalMode: 'final_total',
    finalTotalCents: null,
    taxTip: {
      taxValue: 8.875,
      taxUnit: 'percent',
      tipValue: 18,
      tipUnit: 'percent',
    },
    printedSubtotalCents: null,
  };
}

export function createSampleReceiptState(): ReceiptState {
  return {
    schemaVersion: 1,
    title: 'Izakaya Dinner',
    people: [
      { id: 'sample-p1', name: 'Alice', colorIndex: 0 },
      { id: 'sample-p2', name: 'Bob', colorIndex: 1 },
      { id: 'sample-p3', name: 'Carol', colorIndex: 2 },
    ],
    items: [
      {
        id: 'sample-i1',
        name: 'Tonkotsu Ramen',
        priceCents: 1850,
        assigneeIds: ['sample-p1'],
        source: 'manual',
      },
      {
        id: 'sample-i2',
        name: 'Chicken Katsu Curry',
        priceCents: 2100,
        assigneeIds: ['sample-p2'],
        source: 'manual',
      },
      {
        id: 'sample-i3',
        name: 'Spicy Miso Ramen',
        priceCents: 1950,
        assigneeIds: ['sample-p3'],
        source: 'manual',
      },
      {
        id: 'sample-i4',
        name: 'Pork Gyoza (Shared)',
        priceCents: 1100,
        assigneeIds: ['sample-p1', 'sample-p2', 'sample-p3'],
        source: 'manual',
      },
      {
        id: 'sample-i5',
        name: 'Matcha Tiramisu',
        priceCents: 950,
        assigneeIds: ['sample-p1', 'sample-p3'],
        source: 'manual',
      },
    ],
    totalMode: 'final_total',
    finalTotalCents: 10240,
    taxTip: {
      taxValue: 8.875,
      taxUnit: 'percent',
      tipValue: 18,
      tipUnit: 'percent',
    },
    printedSubtotalCents: null,
  };
}

export function loadReceiptState(): ReceiptState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyReceiptState();

    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      (parsed as Partial<ReceiptState>).schemaVersion !== 1 ||
      !Array.isArray((parsed as Partial<ReceiptState>).people) ||
      !Array.isArray((parsed as Partial<ReceiptState>).items)
    ) {
      return createEmptyReceiptState();
    }

    const candidate = parsed as ReceiptState;
    return {
      ...createEmptyReceiptState(),
      ...candidate,
      taxTip: {
        ...createEmptyReceiptState().taxTip,
        ...(candidate.taxTip ?? {}),
      },
    };
  } catch {
    return createEmptyReceiptState();
  }
}

export function saveReceiptState(state: ReceiptState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function clearReceiptState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}
