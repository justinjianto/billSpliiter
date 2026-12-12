import { formatCents } from '../domain/money';
import type { ReceiptState, SplitResult } from '../domain/types';

/**
 * Formats a clean, plain-text breakdown suitable for pasting into
 * group chats (iMessage, WhatsApp, Slack) or Venmo requests.
 */
export function formatShareableSummary(
  state: ReceiptState,
  split: SplitResult,
): string {
  const heading = state.title.trim() || 'Bill Split';
  const lines: string[] = [];

  lines.push(`${heading} — Total: ${formatCents(split.effectiveTotalCents)}`);

  const multiplierText =
    split.multiplier !== null ? ` (${split.multiplier.toFixed(3)}x)` : '';
  lines.push(
    `Subtotal: ${formatCents(split.itemsSubtotalCents)} | Tax & Tip: ${formatCents(split.extrasCents, { showSign: true })}${multiplierText}`,
  );
  lines.push('────────────────────────');

  for (const person of split.people) {
    if (person.items.length === 0 && person.totalOwedCents === 0) {
      lines.push(`• ${person.personName}: $0.00`);
      continue;
    }
    lines.push(
      `• ${person.personName}: ${formatCents(person.totalOwedCents)} (Items ${formatCents(person.subtotalCents)} ${formatCents(person.extrasCents, { showSign: true })})`,
    );
  }

  if (split.unassigned.itemCount > 0) {
    lines.push(
      `• Unassigned (${split.unassigned.itemCount}): ${formatCents(split.unassigned.totalCents)}`,
    );
  }

  return lines.join('\n');
}
