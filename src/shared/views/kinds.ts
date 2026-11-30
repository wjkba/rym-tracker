// Per-kind wording and URLs. Charts and lists share every view; this is
// where they differ in what they're called and where they live.

import type { CollectionKind } from "../../features/collections";

export interface KindInfo {
  noun: string;
  plural: string;
  /** URL segment: /charts/:id, /lists/:id */
  segment: string;
  /** Label for the default "in collection order" sort. */
  orderLabel: string;
}

export const KINDS: Record<CollectionKind, KindInfo> = {
  chart: { noun: "chart", plural: "charts", segment: "charts", orderLabel: "Chart rank" },
  list: { noun: "list", plural: "lists", segment: "lists", orderLabel: "List order" },
};

export function collectionHref(c: { kind: CollectionKind; id: number }): string {
  return `/${KINDS[c.kind].segment}/${c.id}`;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
