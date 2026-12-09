import type { Bank } from "../types/models";

export const BANKS: Bank[] = ["A", "B", "C", "D"];

/** Persisted state is user-editable; an unknown bank falls back to A. */
export function normalizeBank(value: unknown): Bank {
  return BANKS.includes(value as Bank) ? (value as Bank) : "A";
}

export function formatBankAriaLabel(bank: Bank): string {
  return `Show bank ${bank}`;
}
