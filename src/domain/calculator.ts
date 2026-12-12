import {
  ZERO_RATIONAL,
  addRational,
  allocateByLargestRemainder,
  makeRational,
  type Rational,
  type WeightedEntry,
} from './money';
import type {
  Cents,
  PersonBreakdown,
  PersonItemShare,
  ReceiptState,
  SplitResult,
  TaxTipConfig,
} from './types';

const UNASSIGNED_BUCKET_ID = '__unassigned__';

/**
 * Computes tax and tip in integer cents from the pre-tax items subtotal.
 * Percent values are applied to the pre-tax subtotal.
 */
export function computeTaxAndTip(
  itemsSubtotalCents: Cents,
  config: TaxTipConfig,
): { taxCents: Cents; tipCents: Cents; totalCents: Cents } {
  const safeTax = Number.isFinite(config.taxValue)
    ? Math.max(0, config.taxValue)
    : 0;
  const safeTip = Number.isFinite(config.tipValue)
    ? Math.max(0, config.tipValue)
    : 0;

  const taxCents =
    config.taxUnit === 'percent'
      ? Math.round((itemsSubtotalCents * safeTax) / 100)
      : Math.round(safeTax);

  const tipCents =
    config.tipUnit === 'percent'
      ? Math.round((itemsSubtotalCents * safeTip) / 100)
      : Math.round(safeTip);

  return {
    taxCents,
    tipCents,
    totalCents: itemsSubtotalCents + taxCents + tipCents,
  };
}

/**
 * Pure, deterministic split engine.
 *
 * Uses proportional scaling:
 *   person_exact_share = effectiveTotalCents * (person_pre_tax_weight / itemsSubtotalCents)
 *
 * Reconciles both pre-tax subtotals and final totals using the Largest Remainder
 * Method over exact BigInt rationals so that:
 *   - For every person: subtotalCents + extrasCents === totalOwedCents
 *   - Across all people + unassigned: sum(subtotalCents) === itemsSubtotalCents
 *   - Across all people + unassigned: sum(totalOwedCents) === effectiveTotalCents
 */
export function calculateSplit(state: ReceiptState): SplitResult {
  const validPersonIds = new Set(state.people.map((p) => p.id));

  const itemsSubtotalCents = state.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.priceCents)),
    0,
  );

  const { taxCents: computedTaxCents, tipCents: computedTipCents, totalCents: helperTotalCents } =
    computeTaxAndTip(itemsSubtotalCents, state.taxTip);

  const effectiveTotalCents =
    state.totalMode === 'tax_and_tip'
      ? helperTotalCents
      : state.finalTotalCents !== null
        ? Math.max(0, Math.round(state.finalTotalCents))
        : itemsSubtotalCents;

  const extrasCents = effectiveTotalCents - itemsSubtotalCents;
  const multiplier =
    itemsSubtotalCents > 0 ? effectiveTotalCents / itemsSubtotalCents : null;

  // Track exact pre-tax rational weight per person and for unassigned items
  const personWeights = new Map<string, Rational>();
  const personItems = new Map<string, PersonItemShare[]>();
  for (const person of state.people) {
    personWeights.set(person.id, ZERO_RATIONAL);
    personItems.set(person.id, []);
  }

  let unassignedWeight: Rational = ZERO_RATIONAL;
  let unassignedItemCount = 0;

  for (const item of state.items) {
    const priceCents = Math.max(0, Math.round(item.priceCents));
    const uniqueAssignees = Array.from(
      new Set(item.assigneeIds.filter((id) => validPersonIds.has(id))),
    );

    if (uniqueAssignees.length === 0) {
      unassignedItemCount += 1;
      unassignedWeight = addRational(
        unassignedWeight,
        makeRational(BigInt(priceCents), 1n),
      );
      continue;
    }

    const splitCount = uniqueAssignees.length;
    const itemShareRational = makeRational(
      BigInt(priceCents),
      BigInt(splitCount),
    );
    const displayShareCents = Math.round(priceCents / splitCount);

    for (const personId of uniqueAssignees) {
      const currentWeight = personWeights.get(personId) ?? ZERO_RATIONAL;
      personWeights.set(personId, addRational(currentWeight, itemShareRational));

      const shares = personItems.get(personId);
      if (shares) {
        shares.push({
          itemId: item.id,
          itemName: item.name,
          itemTotalCents: priceCents,
          splitCount,
          displayShareCents,
        });
      }
    }
  }

  // Build weighted entries for Largest Remainder allocation
  const entries: WeightedEntry[] = state.people.map((person) => ({
    id: person.id,
    weight: personWeights.get(person.id) ?? ZERO_RATIONAL,
  }));

  if (unassignedItemCount > 0) {
    entries.push({
      id: UNASSIGNED_BUCKET_ID,
      weight: unassignedWeight,
    });
  }

  const subtotalAllocations = allocateByLargestRemainder(
    itemsSubtotalCents,
    entries,
  );
  const totalAllocations = allocateByLargestRemainder(
    effectiveTotalCents,
    entries,
  );

  const people: PersonBreakdown[] = state.people.map((person) => {
    const subtotalCents = subtotalAllocations.get(person.id) ?? 0;
    const totalOwedCents = totalAllocations.get(person.id) ?? 0;
    return {
      personId: person.id,
      personName: person.name,
      colorIndex: person.colorIndex,
      subtotalCents,
      extrasCents: totalOwedCents - subtotalCents,
      totalOwedCents,
      items: personItems.get(person.id) ?? [],
    };
  });

  const unassignedSubtotal = subtotalAllocations.get(UNASSIGNED_BUCKET_ID) ?? 0;
  const unassignedTotal = totalAllocations.get(UNASSIGNED_BUCKET_ID) ?? 0;
  const unassigned = {
    itemCount: unassignedItemCount,
    subtotalCents: unassignedSubtotal,
    extrasCents: unassignedTotal - unassignedSubtotal,
    totalCents: unassignedTotal,
  };

  const reconciledTotalCents =
    people.reduce((sum, p) => sum + p.totalOwedCents, 0) + unassigned.totalCents;

  const isExactMatch =
    itemsSubtotalCents === 0
      ? effectiveTotalCents === 0
      : reconciledTotalCents === effectiveTotalCents;

  return {
    itemsSubtotalCents,
    effectiveTotalCents,
    extrasCents,
    multiplier,
    computedTaxCents,
    computedTipCents,
    people,
    unassigned,
    reconciledTotalCents,
    isExactMatch,
  };
}
