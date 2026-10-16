// Budget and concurrency for one run. All amounts are bigint base units.
// Invariant: reserved + spent <= budget. reserve() is synchronous (no await between check and add),
// so parallel callers on the event loop can never both pass the check.

export class Budget {
  reserved = 0n;
  spent = 0n;
  constructor(readonly budget: bigint) {
    if (budget < 0n) throw new Error("negative budget");
  }

  get available(): bigint {
    return this.budget - this.reserved - this.spent;
  }

  /** Check and add in one step. Returns false (and changes nothing) if it would exceed the budget. */
  reserve(units: bigint): boolean {
    if (units <= 0n || units > this.available) return false;
    this.reserved += units;
    return true;
  }

  /** Not charged: give the reservation back. */
  release(units: bigint): void {
    if (units > this.reserved) throw new Error("release exceeds reserved");
    this.reserved -= units;
  }

  /** Charged: move `reservedUnits` out of reserved, record `paidUnits` as spent (paid <= reserved by construction). */
  commit(reservedUnits: bigint, paidUnits: bigint = reservedUnits): void {
    if (reservedUnits > this.reserved) throw new Error("commit exceeds reserved");
    this.reserved -= reservedUnits;
    this.spent += paidUnits;
  }

  /** A payment that was released as not charged turned out to be charged (late re-check). May break the cap; caller flags it. */
  lateCharge(units: bigint): void {
    this.spent += units;
  }
}

/** Counting semaphore: at most `n` holders at once. */
export class Semaphore {
  private queue: (() => void)[] = [];
  private active = 0;
  constructor(private readonly n: number) {
    if (!Number.isInteger(n) || n < 1) throw new Error("semaphore size must be >= 1");
  }
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.n) await new Promise<void>((r) => this.queue.push(r));
    else this.active++;
    try {
      return await fn();
    } finally {
      const next = this.queue.shift();
      if (next) next(); // hand the slot over directly; `active` unchanged
      else this.active--;
    }
  }
}
