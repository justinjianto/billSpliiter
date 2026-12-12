import { describe, expect, it } from 'vitest';
import { calculateSplit, computeTaxAndTip } from '../calculator';
import {
  allocateByLargestRemainder,
  formatCents,
  makeRational,
  parseDollarsToCents,
} from '../money';
import type { ReceiptState } from '../types';

function createBaseState(overrides?: Partial<ReceiptState>): ReceiptState {
  return {
    schemaVersion: 1,
    title: 'Dinner',
    people: [
      { id: 'p1', name: 'Alice', colorIndex: 0 },
      { id: 'p2', name: 'Bob', colorIndex: 1 },
      { id: 'p3', name: 'Carol', colorIndex: 2 },
    ],
    items: [],
    totalMode: 'final_total',
    finalTotalCents: null,
    taxTip: {
      taxValue: 8.875,
      taxUnit: 'percent',
      tipValue: 18,
      tipUnit: 'percent',
    },
    ...overrides,
  };
}

describe('money utilities', () => {
  it('parses dollar strings to exact integer cents without float drift', () => {
    expect(parseDollarsToCents('19.99')).toBe(1999);
    expect(parseDollarsToCents('$1,234.50')).toBe(123450);
    expect(parseDollarsToCents('12')).toBe(1200);
    expect(parseDollarsToCents('.5')).toBe(50);
    expect(parseDollarsToCents('0.01')).toBe(1);
    expect(parseDollarsToCents('1.005')).toBe(101);
    expect(parseDollarsToCents('')).toBeNull();
    expect(parseDollarsToCents('abc')).toBeNull();
    expect(parseDollarsToCents('-5.00')).toBeNull();
  });

  it('formats cents cleanly with optional sign', () => {
    expect(formatCents(1250)).toBe('$12.50');
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(-250)).toBe('-$2.50');
    expect(formatCents(415, { showSign: true })).toBe('+$4.15');
    expect(formatCents(123456)).toBe('$1,234.56');
  });

  it('distributes penny remainders deterministically via Largest Remainder', () => {
    const result = allocateByLargestRemainder(1000, [
      { id: 'a', weight: makeRational(1n, 1n) },
      { id: 'b', weight: makeRational(1n, 1n) },
      { id: 'c', weight: makeRational(1n, 1n) },
    ]);
    expect(result.get('a')).toBe(334);
    expect(result.get('b')).toBe(333);
    expect(result.get('c')).toBe(333);
    expect(
      Array.from(result.values()).reduce((sum, value) => sum + value, 0),
    ).toBe(1000);
  });
});

describe('calculateSplit', () => {
  it('scales shares proportionally from subtotal to final total', () => {
    // Alice $20, Bob $30 -> Subtotal $50, Final Total $65 (1.3x)
    const state = createBaseState({
      people: [
        { id: 'p1', name: 'Alice', colorIndex: 0 },
        { id: 'p2', name: 'Bob', colorIndex: 1 },
      ],
      items: [
        { id: 'i1', name: 'Ramen', priceCents: 2000, assigneeIds: ['p1'], source: 'manual' },
        { id: 'i2', name: 'Steak', priceCents: 3000, assigneeIds: ['p2'], source: 'manual' },
      ],
      finalTotalCents: 6500,
    });

    const result = calculateSplit(state);
    expect(result.itemsSubtotalCents).toBe(5000);
    expect(result.effectiveTotalCents).toBe(6500);
    expect(result.extrasCents).toBe(1500);
    expect(result.multiplier).toBeCloseTo(1.3, 6);
    expect(result.isExactMatch).toBe(true);

    const alice = result.people.find((p) => p.personId === 'p1');
    const bob = result.people.find((p) => p.personId === 'p2');
    expect(alice?.subtotalCents).toBe(2000);
    expect(alice?.extrasCents).toBe(600);
    expect(alice?.totalOwedCents).toBe(2600);
    expect(bob?.subtotalCents).toBe(3000);
    expect(bob?.extrasCents).toBe(900);
    expect(bob?.totalOwedCents).toBe(3900);
  });

  it('handles shared items among multiple people with exact penny reconciliation', () => {
    // Shared $10.00 appetizer among 3 people + $20.00 final total (2x)
    const state = createBaseState({
      items: [
        {
          id: 'i1',
          name: 'Gyoza',
          priceCents: 1000,
          assigneeIds: ['p1', 'p2', 'p3'],
          source: 'manual',
        },
      ],
      finalTotalCents: 2000,
    });

    const result = calculateSplit(state);
    expect(result.isExactMatch).toBe(true);
    expect(result.reconciledTotalCents).toBe(2000);

    const sumTotals = result.people.reduce((s, p) => s + p.totalOwedCents, 0);
    const sumSubtotals = result.people.reduce((s, p) => s + p.subtotalCents, 0);
    const sumExtras = result.people.reduce((s, p) => s + p.extrasCents, 0);

    expect(sumSubtotals).toBe(1000);
    expect(sumExtras).toBe(1000);
    expect(sumTotals).toBe(2000);

    for (const person of result.people) {
      expect(person.subtotalCents + person.extrasCents).toBe(person.totalOwedCents);
    }
  });

  it('isolates unassigned items in an explicit bucket without distorting assigned shares', () => {
    // Alice $40, Bob $40, Unassigned $20 -> Subtotal $100, Final Total $120 (1.2x)
    const state = createBaseState({
      people: [
        { id: 'p1', name: 'Alice', colorIndex: 0 },
        { id: 'p2', name: 'Bob', colorIndex: 1 },
      ],
      items: [
        { id: 'i1', name: 'Pasta', priceCents: 4000, assigneeIds: ['p1'], source: 'manual' },
        { id: 'i2', name: 'Salmon', priceCents: 4000, assigneeIds: ['p2'], source: 'manual' },
        { id: 'i3', name: 'Wine', priceCents: 2000, assigneeIds: [], source: 'manual' },
      ],
      finalTotalCents: 12000,
    });

    const result = calculateSplit(state);
    expect(result.people[0]?.totalOwedCents).toBe(4800);
    expect(result.people[1]?.totalOwedCents).toBe(4800);
    expect(result.unassigned.itemCount).toBe(1);
    expect(result.unassigned.subtotalCents).toBe(2000);
    expect(result.unassigned.totalCents).toBe(2400);
    expect(result.reconciledTotalCents).toBe(12000);
    expect(result.isExactMatch).toBe(true);
  });

  it('supports tax_and_tip helper mode with both percentage and fixed-cent charges', () => {
    const computed = computeTaxAndTip(10000, {
      taxValue: 8.5,
      taxUnit: 'percent',
      tipValue: 2000,
      tipUnit: 'cents',
    });
    expect(computed.taxCents).toBe(850);
    expect(computed.tipCents).toBe(2000);
    expect(computed.totalCents).toBe(12850);

    const state = createBaseState({
      people: [
        { id: 'p1', name: 'Alice', colorIndex: 0 },
        { id: 'p2', name: 'Bob', colorIndex: 1 },
      ],
      items: [
        { id: 'i1', name: 'Meal A', priceCents: 6000, assigneeIds: ['p1'], source: 'manual' },
        { id: 'i2', name: 'Meal B', priceCents: 4000, assigneeIds: ['p2'], source: 'manual' },
      ],
      totalMode: 'tax_and_tip',
      taxTip: {
        taxValue: 8.5,
        taxUnit: 'percent',
        tipValue: 2000,
        tipUnit: 'cents',
      },
    });

    const result = calculateSplit(state);
    expect(result.effectiveTotalCents).toBe(12850);
    expect(result.people[0]?.totalOwedCents).toBe(7710);
    expect(result.people[1]?.totalOwedCents).toBe(5140);
    expect(result.isExactMatch).toBe(true);
  });

  it('handles discounts (finalTotal < subtotal) proportionally while keeping invariants', () => {
    const state = createBaseState({
      people: [
        { id: 'p1', name: 'Alice', colorIndex: 0 },
        { id: 'p2', name: 'Bob', colorIndex: 1 },
      ],
      items: [
        { id: 'i1', name: 'Burger', priceCents: 2000, assigneeIds: ['p1'], source: 'manual' },
        { id: 'i2', name: 'Salad', priceCents: 2000, assigneeIds: ['p2'], source: 'manual' },
      ],
      finalTotalCents: 3000,
    });

    const result = calculateSplit(state);
    expect(result.extrasCents).toBe(-1000);
    expect(result.people[0]?.totalOwedCents).toBe(1500);
    expect(result.people[0]?.extrasCents).toBe(-500);
    expect(result.people[1]?.totalOwedCents).toBe(1500);
    expect(result.isExactMatch).toBe(true);
  });

  it('preserves accounting invariants across 200 randomized multi-person receipts', () => {
    // Deterministic LCG PRNG so tests are 100% reproducible
    let seed = 42;
    const nextInt = (max: number) => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed % max;
    };

    for (let trial = 0; trial < 200; trial++) {
      const numPeople = 1 + nextInt(9); // 1..9 people
      const people = Array.from({ length: numPeople }, (_, idx) => ({
        id: `p${idx}`,
        name: `Person ${idx + 1}`,
        colorIndex: idx,
      }));

      const numItems = 1 + nextInt(15);
      const items = Array.from({ length: numItems }, (_, idx) => {
        const assigneeCount = nextInt(numPeople + 1); // 0..numPeople (tests unassigned too)
        const assigneeIds: string[] = [];
        for (let k = 0; k < assigneeCount; k++) {
          assigneeIds.push(`p${nextInt(numPeople)}`);
        }
        return {
          id: `i${idx}`,
          name: `Item ${idx + 1}`,
          priceCents: 1 + nextInt(8500),
          assigneeIds,
          source: 'manual' as const,
        };
      });

      const subtotal = items.reduce((s, item) => s + item.priceCents, 0);
      // Vary total between 75% and 145% of subtotal
      const finalTotalCents = Math.max(
        0,
        Math.round((subtotal * (75 + nextInt(71))) / 100),
      );

      const result = calculateSplit(
        createBaseState({ people, items, finalTotalCents }),
      );

      // Invariant 1: Every row sums cleanly
      for (const person of result.people) {
        expect(person.subtotalCents + person.extrasCents).toBe(
          person.totalOwedCents,
        );
      }
      expect(
        result.unassigned.subtotalCents + result.unassigned.extrasCents,
      ).toBe(result.unassigned.totalCents);

      // Invariant 2: Subtotal column reconciles to exact itemsSubtotalCents
      const subtotalSum =
        result.people.reduce((s, p) => s + p.subtotalCents, 0) +
        result.unassigned.subtotalCents;
      expect(subtotalSum).toBe(subtotal);

      // Invariant 3: Final total column reconciles to exact finalTotalCents
      const totalSum =
        result.people.reduce((s, p) => s + p.totalOwedCents, 0) +
        result.unassigned.totalCents;
      expect(totalSum).toBe(finalTotalCents);
      expect(result.isExactMatch).toBe(true);
    }
  });
});
