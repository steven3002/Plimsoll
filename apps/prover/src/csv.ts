/** One row of the exchange's balance file: QOR in uqor and fUSD in its 6-decimal units, both whole numbers. */
export interface BalanceRow {
  accountId: string;
  balanceQor: bigint;
  balanceFusd: bigint;
}

const HEADER = "accountId,balanceQor,balanceFusd";
const ACCOUNT_ID = /^[A-Za-z0-9._-]{1,64}$/;
const WHOLE = /^(0|[1-9][0-9]*)$/;
const MAX_UINT256 = 2n ** 256n - 1n;

function amount(value: string, field: string, line: number): bigint {
  const v = value.trim();
  if (v.startsWith("-")) throw new Error(`Line ${line}: ${field} is negative (${v}); balances must be zero or more.`);
  if (/^[0-9]*\.[0-9]*$/.test(v)) throw new Error(`Line ${line}: ${field} is fractional (${v}); use whole base units (uqor or fUSD's 6-decimal units).`);
  if (!WHOLE.test(v)) throw new Error(`Line ${line}: ${field} is not a whole number (${v || "empty"}).`);
  const n = BigInt(v);
  if (n > MAX_UINT256) throw new Error(`Line ${line}: ${field} is larger than any amount the contract can hold.`);
  return n;
}

/**
 * Reads `accountId,balanceQor,balanceFusd` with that header. Blank lines and lines starting with `#` are ignored.
 * Account ids are 1–64 letters, digits, `.`, `_` or `-` (they name each customer's proof file), and are unique
 * without regard to capitals: "Alice" and "alice" would be one file name on a case-insensitive disk.
 */
export function parseBalances(text: string): BalanceRow[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const rows: BalanceRow[] = [];
  const seen = new Set<string>();
  let header = false;
  lines.forEach((raw, i) => {
    const line = raw.trim();
    const n = i + 1;
    if (line === "" || line.startsWith("#")) return;
    if (!header) {
      if (line.replace(/\s/g, "") !== HEADER) throw new Error(`Line ${n}: the header must be "${HEADER}".`);
      header = true;
      return;
    }
    const cells = line.split(",");
    if (cells.length !== 3) throw new Error(`Line ${n}: expected 3 columns, found ${cells.length}.`);
    const accountId = cells[0].trim();
    if (!ACCOUNT_ID.test(accountId)) throw new Error(`Line ${n}: account id "${accountId}" must be 1–64 letters, digits, ".", "_" or "-".`);
    if (seen.has(accountId.toLowerCase())) throw new Error(`Line ${n}: account id "${accountId}" appears twice (ids are compared without regard to capitals).`);
    seen.add(accountId.toLowerCase());
    rows.push({ accountId, balanceQor: amount(cells[1], "balanceQor", n), balanceFusd: amount(cells[2], "balanceFusd", n) });
  });
  if (!header) throw new Error(`The file is empty: expected the header "${HEADER}".`);
  if (rows.length === 0) throw new Error("The file has no customer rows.");
  return rows;
}
