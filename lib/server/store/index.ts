import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { createMemoryStore, type ScheduledQuestion } from "./memory";
import { createSupabaseStore } from "./supabase";
import type { Store } from "./types";

export type * from "./types";

let store: Store | undefined;
let memory = false;

/** FLOCK_FAKE_CROWD=0 starts each local day with no crowd, to try being the first sheep. */
const fakeCrowd = (): number | undefined => {
  const n = Number(process.env.FLOCK_FAKE_CROWD);
  return process.env.FLOCK_FAKE_CROWD && Number.isInteger(n) && n >= 0 ? n : undefined;
};

/**
 * The real question schedule, if FLOCK_SCHEDULE points at it. It holds answers,
 * so it lives outside the repo. Without it, the demo questions are used.
 */
const localSchedule = (): ScheduledQuestion[][] | undefined => {
  const file = process.env.FLOCK_SCHEDULE;
  if (!file) return undefined;
  if (!existsSync(file)) {
    console.warn("[median] FLOCK_SCHEDULE file not found: using the demo questions.");
    return undefined;
  }
  return JSON.parse(readFileSync(file, "utf8")) as ScheduledQuestion[][];
};

/**
 * Supabase when configured. The in-memory store is used when MEDIAN_STORE=memory,
 * or in development when Supabase isn't configured; it uses the schedule at
 * FLOCK_SCHEDULE when set, otherwise the demo questions. MEDIAN_STORE=demo
 * always uses the made-up demo questions, for screen recordings. Production
 * without Supabase is an error rather than a silent, empty game.
 */
export const getStore = (): Store => {
  if (store) return store;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  memory = true; // every branch but Supabase (and the production error) is in memory
  if (process.env.MEDIAN_STORE === "demo") {
    store = createMemoryStore(undefined, fakeCrowd());
  } else if (process.env.MEDIAN_STORE === "memory") {
    store = createMemoryStore(localSchedule(), fakeCrowd());
  } else if (url && key) {
    memory = false;
    store = createSupabaseStore(url, key);
  } else if (process.env.NODE_ENV !== "production") {
    console.warn("[median] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set: using the in-memory store.");
    store = createMemoryStore(localSchedule(), fakeCrowd());
  } else {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in production.");
  }
  return store;
};

/** True when the game runs on the in-memory store: local dev, demo mode and e2e tests. Never on the real database. */
export const usingMemoryStore = (): boolean => {
  getStore();
  return memory;
};
