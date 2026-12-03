import type { BottleLineDto } from '@flux/shared';

/** "2 × 1 L plastic, 1 × 250 mL glass" (server and client). */
export function bottleSummary(lines: BottleLineDto[]): string {
  return lines.length === 0
    ? 'No bottles'
    : lines.map((l) => `${l.quantity} × ${l.bottleType.name}`).join(', ');
}
