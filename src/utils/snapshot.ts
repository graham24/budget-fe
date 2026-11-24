import { useAccountStore } from "../stores/account";
import { useBudgetTargetStore } from "../stores/budgetTarget";
import { useHouseholdStore } from "../stores/household";
import { useNetWorthStore } from "../stores/netWorth";
import { useTransactionStore } from "../stores/transaction";
import { useUserStore } from "../stores/user";

// Last-known dashboard data, kept in localStorage so a cold start paints
// immediately instead of showing a spinner until five API calls finish.
//
// iOS evicts a home-screen PWA from memory soon after it goes to the
// background, and the next open is a full cold start. There's no service
// worker to lean on (plain HTTP on a LAN IP isn't a secure context), so this
// is stale-while-revalidate by hand: dashboard.vue restores the snapshot,
// renders, then refetches everything and saves a fresh snapshot.
//
// Household-scoped data: it's tagged with the user id and only restored for
// that same user, and resetHouseholdStores() clears it on login and logout.

const KEY = "dashboard-snapshot:v1";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

interface Snapshot {
  userId: number;
  savedAt: number;
  household: ReturnType<typeof useHouseholdStore>["household"];
  accounts: ReturnType<typeof useAccountStore>["accounts"];
  users: ReturnType<typeof useUserStore>["users"];
  transactions: ReturnType<typeof useTransactionStore>["transactions"];
  netWorthItems: ReturnType<typeof useNetWorthStore>["items"];
  netWorthSummary: ReturnType<typeof useNetWorthStore>["summary"];
  budgetTargets: ReturnType<typeof useBudgetTargetStore>["targets"];
}

export function saveSnapshot(userId: number | undefined) {
  if (!userId) return;
  const netWorth = useNetWorthStore();
  const snapshot: Snapshot = {
    userId,
    savedAt: Date.now(),
    household: useHouseholdStore().household,
    accounts: useAccountStore().accounts,
    users: useUserStore().users,
    transactions: useTransactionStore().transactions,
    netWorthItems: netWorth.items,
    netWorthSummary: netWorth.summary,
    // BudgetTargets fetches its own on mount; this just fills the gap.
    budgetTargets: useBudgetTargetStore().targets,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    // Over quota (or storage disabled): a cold start just falls back to
    // the normal spinner, so drop the stale copy rather than keep it.
    clearSnapshot();
  }
}

// Fills the stores from the snapshot. Returns false (and touches nothing)
// when there's no usable snapshot for this user.
export function restoreSnapshot(userId: number | undefined): boolean {
  if (!userId) return false;
  let snapshot: Snapshot;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    snapshot = JSON.parse(raw);
  } catch {
    clearSnapshot();
    return false;
  }
  if (
    snapshot.userId !== userId ||
    !snapshot.household ||
    Date.now() - snapshot.savedAt > MAX_AGE_MS
  ) {
    return false;
  }
  useHouseholdStore().household = snapshot.household;
  useAccountStore().accounts = snapshot.accounts;
  useUserStore().users = snapshot.users;
  // earliestLoadedDate is deliberately left null, so the refetch that
  // follows isn't skipped as "already loaded".
  useTransactionStore().transactions = snapshot.transactions;
  const netWorth = useNetWorthStore();
  netWorth.items = snapshot.netWorthItems;
  netWorth.summary = snapshot.netWorthSummary;
  netWorth.loaded = true;
  if (snapshot.budgetTargets) {
    const targets = useBudgetTargetStore();
    targets.targets = snapshot.budgetTargets;
    targets.loaded = true;
  }
  return true;
}

export function clearSnapshot() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // storage unavailable, nothing to clear
  }
}
