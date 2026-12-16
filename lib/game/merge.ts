import { QUESTIONS_PER_DAY } from "./config";
import type { GameDate } from "./gameDay";

export interface MergeDay {
  date: GameDate;
  total: number;
  /** Questions answered that day. */
  answered: number;
  /** Locked by the end-of-day job: the total is final. */
  locked: boolean;
}

export interface MergePlan {
  /** Days only the device played: its guesses and result move to the account. */
  move: GameDate[];
  /**
   * Days both played where the device did better: the two players' rows for
   * that day trade places, so the account gets the device's result and the
   * device keeps the account's. Nothing is deleted, so every guess still
   * counts in its day's crowd.
   */
  swap: GameDate[];
}

const complete = (d: MergeDay) => d.answered >= QUESTIONS_PER_DAY;

/** Whether the device's result for a day should replace the account's. */
const deviceWins = (device: MergeDay, account: MergeDay): boolean => {
  // Only final results are compared: today's totals can still move.
  if (!device.locked || !account.locked) return false;
  // A full day beats a partly played one, whatever the totals: it keeps the streak.
  if (complete(device) !== complete(account)) return complete(device);
  return device.total > account.total;
};

/**
 * How to fold a device's history (an anonymous player) into an account's
 * player when someone signs in on a second device. Every day is kept; for a
 * day played on both, the better locked result wins, and ties keep the
 * account's.
 */
export const planMerge = (account: readonly MergeDay[], device: readonly MergeDay[]): MergePlan => {
  const mine = new Map(account.map((d) => [d.date, d]));
  const move: GameDate[] = [];
  const swap: GameDate[] = [];
  for (const d of device) {
    const a = mine.get(d.date);
    if (!a) move.push(d.date);
    else if (deviceWins(d, a)) swap.push(d.date);
  }
  return { move: move.sort(), swap: swap.sort() };
};
