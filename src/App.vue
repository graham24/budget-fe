<template>
  <v-app>
    <router-view v-if="!authStore.user || authStore.previewing || route.path === '/'" />
    <div
      v-else
      class="app-frame"
    >
      <!-- desktop sidebar; on phones the dashboard's bottom tab bar takes over -->
      <aside class="sidebar">
        <div class="sidebar__brand">
          <div class="brand-mark">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.6"
              stroke-linecap="round"
            ><path d="M4 18h4M4 12h9M4 6h13" /></svg>
          </div>
          <div class="sidebar__brand-text">
            <span class="sidebar__name">Debrief</span>
            <span
              v-if="householdName"
              class="sidebar__household"
            >{{ householdName }}</span>
          </div>
        </div>

        <nav
          ref="navEl"
          class="side-nav"
          aria-label="Main"
        >
          <span
            class="side-nav__pill"
            :class="{ 'is-ready': pillReady, 'is-hidden': !activeNavKey }"
            :style="pillStyle"
          />
          <template
            v-for="item in navItems"
            :key="item.key"
          >
            <div
              v-if="item.divider"
              class="side-nav__divider"
            />
            <button
              :ref="(el) => setNavRef(item.key, el)"
              type="button"
              class="side-nav__item"
              :class="{ 'is-active': activeNavKey === item.key }"
              :aria-current="activeNavKey === item.key ? 'page' : undefined"
              @click="item.action()"
            >
              <v-icon
                :icon="item.icon"
                size="18"
              />
              <span class="side-nav__label">{{ item.label }}</span>
              <span
                v-if="item.badge"
                class="side-nav__badge"
              >{{ item.badge }}</span>
            </button>
          </template>
        </nav>

        <div class="sidebar__foot">
          <div
            v-if="focusNet"
            class="kept-card"
          >
            <div class="kept-card__label">
              Kept in {{ focusNet.month }}
            </div>
            <div
              class="kept-card__value"
              :class="focusNet.net < 0 ? 'text-error' : 'text-primary'"
            >
              {{ formatCurrency(focusNet.net) }}
            </div>
            <div class="kept-card__sub">
              {{ formatCurrency(focusNet.income) }} in · {{ formatCurrency(focusNet.spent) }} out
            </div>
          </div>

          <v-menu location="top start">
            <template #activator="{ props: userMenuProps }">
              <button
                v-bind="userMenuProps"
                type="button"
                class="user-row"
              >
                <span class="avatar">{{ initials }}</span>
                <span class="user-row__text">
                  <span class="user-row__name">{{ fullName }}</span>
                  <span class="user-row__email">{{ authStore.user?.email }}</span>
                </span>
                <v-icon
                  icon="mdi-dots-horizontal"
                  size="18"
                  class="user-row__more"
                />
              </button>
            </template>
            <v-list density="compact">
              <v-list-item
                prepend-icon="mdi-account-outline"
                title="Profile"
                @click="profileDialog = true"
              />
              <v-list-item
                prepend-icon="mdi-logout"
                title="Log out"
                @click="logout"
              />
            </v-list>
          </v-menu>
        </div>
      </aside>

      <div class="main-col">
        <header class="top-bar">
          <div class="top-bar__brand">
            <div class="brand-mark">
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.6"
                stroke-linecap="round"
              ><path d="M4 18h4M4 12h9M4 6h13" /></svg>
            </div>
            <span class="top-bar__name">Debrief</span>
          </div>
          <div class="top-bar__actions">
            <v-btn
              variant="text"
              density="comfortable"
              icon
              aria-label="Import errors"
              @click="importErrorsDialog = true"
            >
              <v-badge
                :model-value="importErrorStore.errors.length > 0"
                :content="importErrorStore.errors.length"
                color="error"
                floating
              >
                <v-icon icon="mdi-bell-outline" />
              </v-badge>
            </v-btn>
            <v-btn
              variant="text"
              density="comfortable"
              icon
              :aria-label="`Switch to ${isDark ? 'light' : 'dark'} mode`"
              @click="toggleTheme"
            >
              <v-icon :icon="isDark ? 'mdi-white-balance-sunny' : 'mdi-weather-night'" />
            </v-btn>
            <v-menu>
              <template #activator="{ props: menuProps }">
                <v-btn
                  v-bind="menuProps"
                  variant="text"
                  density="comfortable"
                  icon
                  aria-label="Settings"
                >
                  <v-icon icon="mdi-cog-outline" />
                </v-btn>
              </template>
              <v-list density="compact">
                <v-list-item
                  prepend-icon="mdi-account-outline"
                  title="Profile"
                  @click="profileDialog = true"
                />
                <v-list-item
                  prepend-icon="mdi-home-outline"
                  title="Household"
                  @click="householdDialog = true"
                />
                <v-list-item
                  prepend-icon="mdi-bank-outline"
                  title="Accounts"
                  @click="accountsDialog = true"
                />
                <v-list-item
                  prepend-icon="mdi-credit-card-outline"
                  title="Billing"
                  @click="billingDialog = true"
                />
                <v-list-item
                  prepend-icon="mdi-email-outline"
                  title="Contact / feedback"
                  to="/contact"
                />
                <v-list-item
                  class="top-bar__menu-logout"
                  prepend-icon="mdi-logout"
                  title="Log out"
                  @click="logout"
                />
              </v-list>
            </v-menu>
            <span
              class="avatar top-bar__avatar"
              :title="displayName"
            >{{ initials }}</span>
          </div>
        </header>
        <v-main class="app-main">
          <router-view />
        </v-main>
      </div>
      <Dialog
        v-model="profileDialog"
        title="Profile"
      >
        <ProfileForm
          :prompt="namePrompt"
          @saved="closeProfileDialog"
          @cancel="closeProfileDialog"
        />
      </Dialog>
      <Dialog
        v-model="householdDialog"
        title="Household"
      >
        <HouseholdForm
          @saved="householdDialog = false"
          @open-simplefin-wizard="openSimplefinWizard"
        />
      </Dialog>
      <Dialog
        v-model="accountsDialog"
        title="Accounts"
        max-width="1100"
      >
        <AccountsManager />
      </Dialog>
      <Dialog
        v-model="simplefinWizardDialog"
        title="Connect SimpleFin Accounts"
        max-width="760"
      >
        <SimplefinWizard
          v-if="householdStore.household?.household?.id"
          :household-id="householdStore.household.household.id"
          @done="simplefinWizardDialog = false"
        />
      </Dialog>
      <Dialog
        v-model="importErrorsDialog"
        title="Import Errors"
        max-width="600"
      >
        <ImportErrorsManager />
      </Dialog>
      <Dialog
        v-model="billingDialog"
        title="Billing"
        max-width="420"
      >
        <BillingSettings />
      </Dialog>
    </div>
  </v-app>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, computed, watch, nextTick } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { useHouseholdStore } from "@/stores/household";
import { useImportErrorStore } from "@/stores/importError";
import { useTransactionStore } from "@/stores/transaction";
import { resetHouseholdStores } from "@/utils/session";
import { useTheme } from "vuetify";
import Dialog from "./components/common/Dialog.vue";
import ProfileForm from "./components/ProfileForm.vue";
import HouseholdForm from "./components/HouseholdForm.vue";
import AccountsManager from "./components/AccountsManager.vue";
import SimplefinWizard from "./components/SimplefinWizard.vue";
import ImportErrorsManager from "./components/ImportErrorsManager.vue";
import BillingSettings from "./components/BillingSettings.vue";

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const householdStore = useHouseholdStore();
const importErrorStore = useImportErrorStore();
const transactionStore = useTransactionStore();
const theme = useTheme();
const themeName = ref(theme.global.name.value);
const profileDialog = ref(false);
const householdDialog = ref(false);
const accountsDialog = ref(false);
const simplefinWizardDialog = ref(false);
const importErrorsDialog = ref(false);
const billingDialog = ref(false);
const namePrompt = ref(false);

function openSimplefinWizard() {
  householdDialog.value = false;
  simplefinWizardDialog.value = true;
}
const displayName = computed(
  () => authStore.user?.first_name ?? "there"
);
const householdName = computed(
  () => householdStore.household?.household?.name ?? ""
);
// 32px avatar tile in the top bar, initials stand in for a photo
const initials = computed(() => {
  const user = authStore.user;
  const letters = `${user?.first_name?.[0] ?? ""}${user?.last_name?.[0] ?? ""}`;
  return letters.toUpperCase() || "?";
});

const fullName = computed(() => {
  const user = authStore.user;
  return [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "You";
});

// ---- Sidebar navigation -------------------------------------------------
// The dashboard's tabs live in the URL (?tab=), so the sidebar, the phone
// bottom bar and a reload all agree on which one is open.
const DASHBOARD_TABS = ["overview", "net-worth", "insights", "transactions"];

function goTab(tab) {
  router.push({ path: "/dashboard", query: tab === "overview" ? {} : { tab } });
}

const navItems = computed(() => [
  { key: "overview", label: "Overview", icon: "mdi-view-grid-outline", action: () => goTab("overview") },
  { key: "net-worth", label: "Net worth", icon: "mdi-scale-balance", action: () => goTab("net-worth") },
  { key: "insights", label: "Insights", icon: "mdi-chart-box-outline", action: () => goTab("insights") },
  {
    key: "transactions",
    label: "Transactions",
    icon: "mdi-swap-horizontal",
    badge: transactionStore.unknownTransactions.length || null,
    action: () => goTab("transactions"),
  },
  { key: "accounts", label: "Accounts", icon: "mdi-bank-outline", divider: true, action: () => (accountsDialog.value = true) },
  { key: "household", label: "Household", icon: "mdi-account-group-outline", action: () => (householdDialog.value = true) },
  { key: "billing", label: "Billing", icon: "mdi-credit-card-outline", action: () => (billingDialog.value = true) },
  { key: "help", label: "Help", icon: "mdi-help-circle-outline", divider: true, action: () => router.push("/contact") },
]);

const activeNavKey = computed(() => {
  if (route.path === "/dashboard") {
    const tab = route.query.tab;
    return DASHBOARD_TABS.includes(tab) ? tab : "overview";
  }
  if (route.path === "/contact") return "help";
  return null;
});

// The mint pill slides between items. Its two edges travel at different
// speeds, the leading edge first and the trailing edge catching up, so it
// stretches toward the target and settles there.
const navEl = ref(null);
const navRefs = {};
function setNavRef(key, el) {
  if (el) navRefs[key] = el;
  else delete navRefs[key];
}
const pill = ref({ top: 0, bottom: 0 });
const pillDown = ref(true);
const pillReady = ref(false);

function placePill() {
  const nav = navEl.value;
  const el = navRefs[activeNavKey.value];
  if (!nav || !el || !nav.clientHeight) return;
  const top = el.offsetTop;
  const bottom = nav.clientHeight - (el.offsetTop + el.offsetHeight);
  pillDown.value = top >= pill.value.top;
  pill.value = { top, bottom };
  if (!pillReady.value) {
    // first placement snaps; only later moves animate
    requestAnimationFrame(() => requestAnimationFrame(() => (pillReady.value = true)));
  }
}

const pillStyle = computed(() => {
  const lead = "0.3s cubic-bezier(0.3, 0.7, 0.2, 1)";
  const trail = "0.55s cubic-bezier(0.3, 0.7, 0.2, 1)";
  return {
    top: `${pill.value.top}px`,
    bottom: `${pill.value.bottom}px`,
    "--pill-transition": pillDown.value
      ? `top ${trail}, bottom ${lead}`
      : `top ${lead}, bottom ${trail}`,
  };
});

let navObserver = null;
watch(
  [activeNavKey, navEl],
  () => nextTick(placePill),
  { flush: "post", immediate: true }
);
watch(navEl, (el) => {
  navObserver?.disconnect();
  if (!el || typeof ResizeObserver === "undefined") return;
  // the sidebar is display:none on phones, so re-measure when it appears
  navObserver = new ResizeObserver(() => placePill());
  navObserver.observe(el);
});
onBeforeUnmount(() => navObserver?.disconnect());

// Sidebar foot card: what the household kept in the focus month
const focusNet = computed(() => {
  const offset = transactionStore.monthsAgo + 1;
  const month = transactionStore.net_incomes[offset];
  if (!month) return null;
  const spent = -(month.expensesNeed + month.expensesWant);
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - offset);
  return {
    month: d.toLocaleString(undefined, { month: "long" }),
    income: month.income,
    spent,
    net: month.income - spent,
  };
});

onMounted(() => {
  const storedTheme = localStorage.getItem("preferred-theme");
  if (storedTheme) {
    themeName.value = storedTheme;
    theme.global.name.value = storedTheme;
  }
});

function closeProfileDialog() {
  profileDialog.value = false;
  namePrompt.value = false;
}

// Placeholder users (added to a household by email) have no name yet , 
// prompt for it on first login
watch(
  () => authStore.user,
  (user) => {
    if (user && !user.first_name) {
      namePrompt.value = true;
      profileDialog.value = true;
    }
  },
  { immediate: true }
);

watch(
  () => householdStore.household?.household?.id,
  (householdId) => {
    if (householdId) importErrorStore.fetchErrors();
  },
  { immediate: true }
);

function logout() {
  authStore.logout();
  // Clear per-user data so a different login doesn't see stale state
  resetHouseholdStores();
  router.push("/");
}

const isDark = computed(() => theme.global.current.value.dark);

function toggleTheme() {
  themeName.value = isDark.value ? "light" : "dark";
}

watch(themeName, (val) => {
  theme.global.name.value = val;
  localStorage.setItem("preferred-theme", val);
});
</script>

<style scoped>
/* Shell: frosted sidebar left, the page right, over a tinted canvas */
.app-frame {
  min-height: 100vh;
  display: grid;
  grid-template-columns: var(--sidebar-w) minmax(0, 1fr);
  background:
    radial-gradient(1100px 620px at 12% -8%, rgba(var(--v-theme-primary), 0.11), transparent 62%),
    radial-gradient(900px 700px at 96% 12%, rgba(var(--v-theme-primary), 0.06), transparent 60%),
    radial-gradient(1200px 800px at 50% 115%, rgba(var(--v-theme-primary), 0.07), transparent 60%),
    rgb(var(--v-theme-background));
  background-attachment: fixed;
}

/* ---- Sidebar ---------------------------------------------------------- */
.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 18px 14px 14px;
  background: rgba(var(--v-theme-surface), 0.35);
  backdrop-filter: var(--glass-blur);
  -webkit-backdrop-filter: var(--glass-blur);
  border-right: 1px solid var(--glass-edge);
  overflow-y: auto;
}
.sidebar__brand {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 2px 6px 6px;
  min-width: 0;
}
.sidebar__brand-text {
  display: grid;
  min-width: 0;
}
.sidebar__name {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 17px;
  letter-spacing: -0.01em;
  line-height: 1.15;
}
.sidebar__household {
  font-size: 11.5px;
  color: rgba(var(--v-theme-on-surface), 0.55);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.side-nav {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.side-nav__pill {
  position: absolute;
  left: 0;
  right: 0;
  border-radius: var(--radius-sm);
  background: rgb(var(--v-theme-primary));
  box-shadow: 0 6px 22px rgba(var(--v-theme-primary), 0.28);
  z-index: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}
.side-nav__pill.is-ready {
  transition: var(--pill-transition), opacity 0.2s ease;
}
.side-nav__pill.is-hidden {
  opacity: 0;
}
.side-nav__item {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
  padding: 0 12px;
  border-radius: var(--radius-sm);
  font-size: 14px;
  font-weight: 500;
  color: rgba(var(--v-theme-on-surface), 0.72);
  text-align: left;
  transition: color 0.25s ease, background-color 0.15s ease;
}
.side-nav__item:hover:not(.is-active) {
  background: rgba(var(--v-theme-on-surface), 0.05);
  color: rgb(var(--v-theme-on-surface));
}
.side-nav__item:focus-visible {
  outline: 2px solid rgba(var(--v-theme-primary), 0.6);
  outline-offset: 1px;
}
.side-nav__item.is-active {
  color: rgb(var(--v-theme-on-primary));
  font-weight: 600;
}
.side-nav__label {
  flex: 1;
  min-width: 0;
}
.side-nav__badge {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 700;
  background: rgba(var(--v-theme-primary), 0.16);
  color: rgb(var(--v-theme-primary));
}
.side-nav__item.is-active .side-nav__badge {
  background: rgba(var(--v-theme-on-primary), 0.16);
  color: rgb(var(--v-theme-on-primary));
}
.side-nav__divider {
  height: 1px;
  margin: 10px 8px;
  background: var(--glass-edge);
}

.sidebar__foot {
  margin-top: auto;
  display: grid;
  gap: 10px;
}
.kept-card {
  padding: 14px;
  border-radius: 14px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  border: 1px solid var(--glass-edge);
}
.kept-card__label {
  font-size: 12px;
  color: rgba(var(--v-theme-on-surface), 0.6);
}
.kept-card__value {
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 500;
  letter-spacing: -0.01em;
  margin: 2px 0;
}
.kept-card__sub {
  font-size: 11.5px;
  color: rgba(var(--v-theme-on-surface), 0.5);
}

.user-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px;
  border-radius: var(--radius-sm);
  text-align: left;
}
.user-row:hover {
  background: rgba(var(--v-theme-on-surface), 0.05);
}
.user-row__text {
  display: grid;
  flex: 1;
  min-width: 0;
}
.user-row__name {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-row__email {
  font-size: 11px;
  color: rgba(var(--v-theme-on-surface), 0.5);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-row__more {
  opacity: 0.5;
}

/* ---- Top bar ---------------------------------------------------------- */
.main-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.top-bar {
  position: sticky;
  top: 0;
  z-index: 10;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  padding: 0 32px;
  background: rgba(var(--v-theme-background), 0.55);
  backdrop-filter: var(--glass-blur);
  -webkit-backdrop-filter: var(--glass-blur);
}
/* the brand shows in the top bar only when the sidebar is gone */
.top-bar__brand {
  display: none;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.top-bar__name {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 17px;
  letter-spacing: -0.01em;
}
.top-bar__actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
/* desktop logs out from the sidebar's user row; phones from this menu */
.top-bar__menu-logout {
  display: none;
}

.brand-mark {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-xs);
  display: grid;
  place-items: center;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  flex: none;
}

.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: rgba(var(--v-theme-primary), 0.85);
  color: rgb(var(--v-theme-on-primary));
  font-size: 12px;
  font-weight: 700;
  flex: none;
}

.app-main {
  padding: 0 0 16px;
}

@media (prefers-reduced-motion: reduce) {
  .side-nav__pill.is-ready {
    transition: opacity 0.2s ease;
  }
}

/* phones and small tablets: no sidebar, the dashboard's bottom bar navigates */
@media (max-width: 959.98px) {
  .app-frame {
    grid-template-columns: minmax(0, 1fr);
  }
  .sidebar {
    display: none;
  }
  .top-bar {
    justify-content: space-between;
    padding: 0 20px;
  }
  .top-bar__brand {
    display: flex;
  }
  .top-bar__menu-logout {
    display: flex;
  }
}

@media (max-width: 600px) {
  .top-bar {
    padding: 0 12px;
    gap: 8px;
  }
}

/* very narrow phones: the wordmark is the first thing that can go */
@media (max-width: 380px) {
  .top-bar__name {
    display: none;
  }
  .app-main {
    padding: 0 0 12px;
  }
}
</style>
