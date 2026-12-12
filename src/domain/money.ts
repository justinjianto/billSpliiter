import type { Cents } from './types';

/**
 * Exact rational number using BigInt so proportional splits and remainder
 * comparisons never suffer from binary floating-point rounding drift.
 */
export interface Rational {
  num: bigint;
  den: bigint; // Always > 0n
}

export const ZERO_RATIONAL: Rational = { num: 0n, den: 1n };

function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = absBigInt(a);
  let y = absBigInt(b);
  while (y !== 0n) {
    const temp = x % y;
    x = y;
    y = temp;
  }
  return x === 0n ? 1n : x;
}

export function makeRational(num: bigint, den: bigint = 1n): Rational {
  if (den === 0n) {
    throw new RangeError('Rational denominator cannot be zero');
  }
  if (num === 0n) {
    return ZERO_RATIONAL;
  }
  const sign = den < 0n ? -1n : 1n;
  const normalizedNum = num * sign;
  const normalizedDen = absBigInt(den);
  const divisor = gcdBigInt(normalizedNum, normalizedDen);
  return {
    num: normalizedNum / divisor,
    den: normalizedDen / divisor,
  };
}

export function addRational(a: Rational, b: Rational): Rational {
  if (a.num === 0n) return b;
  if (b.num === 0n) return a;
  return makeRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function mulRational(a: Rational, b: Rational): Rational {
  if (a.num === 0n || b.num === 0n) return ZERO_RATIONAL;
  return makeRational(a.num * b.num, a.den * b.den);
}

export function divRational(a: Rational, b: Rational): Rational {
  if (b.num === 0n) {
    throw new RangeError('Cannot divide by zero rational');
  }
  if (a.num === 0n) return ZERO_RATIONAL;
  return makeRational(a.num * b.den, a.den * b.num);
}

export function compareRational(a: Rational, b: Rational): number {
  const lhs = a.num * b.den;
  const rhs = b.num * a.den;
  if (lhs > rhs) return 1;
  if (lhs < rhs) return -1;
  return 0;
}

export interface WeightedEntry {
  id: string;
  weight: Rational;
}

/**
 * Allocates an exact integer number of cents across weighted entries using
 * the Largest Remainder Method (Hamilton's method) with exact BigInt remainders.
 *
 * Invariant: sum(returned values) === totalCents whenever totalWeight > 0.
 */
export function allocateByLargestRemainder(
  totalCents: Cents,
  entries: WeightedEntry[],
): Map<string, Cents> {
  const result = new Map<string, Cents>();
  if (entries.length === 0) {
    return result;
  }

  const totalWeight = entries.reduce(
    (acc, entry) => addRational(acc, entry.weight),
    ZERO_RATIONAL,
  );

  if (totalWeight.num <= 0n || totalCents === 0) {
    for (const entry of entries) {
      result.set(entry.id, 0);
    }
    return result;
  }

  const sign = totalCents < 0 ? -1 : 1;
  const absTotal = BigInt(Math.abs(Math.round(totalCents)));
  const totalRational = makeRational(absTotal, 1n);

  interface Bucket {
    id: string;
    index: number;
    weight: Rational;
    floorCents: bigint;
    remNum: bigint;
    remDen: bigint;
  }

  const buckets: Bucket[] = entries.map((entry, index) => {
    if (entry.weight.num <= 0n) {
      return {
        id: entry.id,
        index,
        weight: entry.weight,
        floorCents: 0n,
        remNum: 0n,
        remDen: 1n,
      };
    }

    // exactShare = absTotal * (entry.weight / totalWeight)
    const exactShare = divRational(
      mulRational(totalRational, entry.weight),
      totalWeight,
    );
    const floorCents = exactShare.num / exactShare.den;
    const remNum = exactShare.num % exactShare.den;

    return {
      id: entry.id,
      index,
      weight: entry.weight,
      floorCents,
      remNum,
      remDen: exactShare.den,
    };
  });

  let allocatedSum = 0n;
  for (const bucket of buckets) {
    allocatedSum += bucket.floorCents;
  }

  const leftover = Number(absTotal - allocatedSum);

  // Sort by exact fractional remainder descending; deterministic tie-breakers:
  // 1) larger weight, 2) original stable index order.
  const ranked = [...buckets].sort((a, b) => {
    const remDiff = b.remNum * a.remDen - a.remNum * b.remDen;
    if (remDiff !== 0n) return remDiff > 0n ? 1 : -1;

    const weightDiff = compareRational(b.weight, a.weight);
    if (weightDiff !== 0) return weightDiff;

    return a.index - b.index;
  });

  const bonusIds = new Set<string>();
  for (let i = 0; i < leftover && i < ranked.length; i++) {
    const bucket = ranked[i];
    if (bucket && bucket.weight.num > 0n) {
      bonusIds.add(bucket.id);
    }
  }

  for (const bucket of buckets) {
    const cents = Number(bucket.floorCents) + (bonusIds.has(bucket.id) ? 1 : 0);
    result.set(bucket.id, cents === 0 ? 0 : cents * sign);
  }

  return result;
}

/**
 * Parses a user-entered dollar string into integer cents using string-based
 * decimal parsing (avoiding float multiplication issues like 19.99 * 100).
 * Returns null for empty or invalid input.
 */
export function parseDollarsToCents(raw: string): Cents | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, '');
  if (cleaned === '') return null;
  if (!/^\d*(\.\d*)?$/.test(cleaned) || cleaned === '.') {
    return null;
  }

  const [wholePart = '0', fracPart = ''] = cleaned.split('.');
  const dollars = wholePart === '' ? 0 : Number.parseInt(wholePart, 10);
  if (!Number.isSafeInteger(dollars)) return null;

  // Pad or round to 2 decimal places deterministically
  if (fracPart.length <= 2) {
    const centsStr = fracPart.padEnd(2, '0');
    const cents = Number.parseInt(centsStr || '0', 10);
    return dollars * 100 + cents;
  }

  const firstTwo = Number.parseInt(fracPart.slice(0, 2), 10);
  const thirdDigit = Number.parseInt(fracPart[2] ?? '0', 10);
  const roundedCents = thirdDigit >= 5 ? firstTwo + 1 : firstTwo;
  return dollars * 100 + roundedCents;
}

export function formatCents(
  cents: Cents,
  options?: { showSign?: boolean },
): string {
  const rounded = Math.round(cents);
  const isNegative = rounded < 0;
  const absCents = Math.abs(rounded);
  const dollars = Math.floor(absCents / 100);
  const remainder = absCents % 100;
  const formatted = `$${dollars.toLocaleString('en-US')}.${remainder.toString().padStart(2, '0')}`;

  if (isNegative) return `-${formatted}`;
  if (options?.showSign && rounded > 0) return `+${formatted}`;
  return formatted;
}

export function centsToInputString(cents: Cents | null): string {
  if (cents === null) return '';
  const absCents = Math.abs(Math.round(cents));
  const dollars = Math.floor(absCents / 100);
  const remainder = absCents % 100;
  return `${dollars}.${remainder.toString().padStart(2, '0')}`;
}
