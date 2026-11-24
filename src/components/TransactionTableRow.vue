<script setup>
import { ref, computed, watch } from "vue";
import { isReview, kindColor, kindLabel, useTransactionStore } from "../stores/transaction";

// One desktop row of TransactionsTable. Its own component so that typing in
// a category box re-renders this row only: the comboboxes edit a local draft,
// committed to the transaction (via `save`) when focus leaves the cell.
const props = defineProps({
  item: { type: Object, required: true },
  accountLabel: { type: String, required: true },
  gridTemplateColumns: { type: String, required: true },
  readOnly: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  editing: { type: Boolean, default: false },
});
const emit = defineEmits([
  "toggle-select",
  "start-edit",
  "stop-edit",
  "save",
  "open-type-menu",
  "open-action-menu",
]);

const transactionStore = useTransactionStore();

const draftCategory = ref("");
const draftSubCategory = ref("");
watch(
  () => props.editing,
  (editing) => {
    if (!editing) return;
    draftCategory.value = props.item.category;
    draftSubCategory.value = props.item.sub_category;
  },
  { immediate: true }
);

const categories = computed(() => {
  if (props.item.category === "Transfer") return transactionStore.categories.transfers ?? [];
  return (
    (props.item.income
      ? transactionStore.categories.income
      : transactionStore.categories.expenses) ?? []
  );
});
const categoryItems = computed(() => categories.value.map((c) => c.name));
const subCategoryItems = computed(
  () => categories.value.find((c) => c.name === draftCategory.value)?.sub_categories ?? []
);

function commit() {
  const category = draftCategory.value ?? "";
  const sub_category = draftSubCategory.value ?? "";
  if (category === props.item.category && sub_category === props.item.sub_category) return;
  emit("save", props.item, { category, sub_category });
}

// Leave edit mode once focus has left the cell, ignoring moves into the
// combobox dropdown (teleported into Vuetify's overlay container).
function onFocusOut(event) {
  const cell = event.currentTarget;
  setTimeout(() => {
    const active = document.activeElement;
    if (cell.contains(active) || active?.closest(".v-overlay-container")) return;
    commit();
    emit("stop-edit", props.item);
  });
}

function startEdit() {
  if (!props.readOnly) emit("start-edit", props.item);
}
</script>

<template>
  <div
    class="tx-row"
    :style="{ gridTemplateColumns }"
    :class="{
      'tx-row--review': isReview(item),
      'tx-row--selected': selected,
    }"
  >
    <div
      v-if="!readOnly"
      class="col-check"
    >
      <input
        type="checkbox"
        class="row-check"
        :aria-label="`Select ${item.description}`"
        :checked="selected"
        @change="emit('toggle-select', item, $event.target.checked)"
      >
    </div>
    <div>
      <div class="tx-description">
        {{ item.description }}
      </div>
    </div>
    <div
      v-if="editing"
      @focusout="onFocusOut"
    >
      <v-combobox
        v-model="draftCategory"
        density="compact"
        variant="plain"
        hide-details
        autofocus
        class="category-combo"
        :items="categoryItems"
      />
      <v-combobox
        v-model="draftSubCategory"
        density="compact"
        variant="plain"
        hide-details
        class="sub-category-combo"
        :items="subCategoryItems"
      />
    </div>
    <div
      v-else
      class="category-cell"
      :class="{ 'category-cell--editable': !readOnly }"
      :tabindex="readOnly ? undefined : 0"
      :role="readOnly ? undefined : 'button'"
      @click="startEdit"
      @keydown.enter.prevent="startEdit"
    >
      <div
        v-if="isReview(item)"
        class="review-label"
      >
        Needs a category
      </div>
      <template v-else>
        <div class="tx-category">
          {{ item.category }}
        </div>
        <div class="tx-subcategory muted">
          {{ item.sub_category }}
        </div>
      </template>
    </div>
    <div>
      <span class="account-pill">{{ accountLabel }}</span>
    </div>
    <div class="col-amount">
      <span
        class="amount mono"
        :class="{
          'amount-positive': item.amount >= 0,
          'amount-transfer': item.category === 'Transfer',
        }"
      >{{ formatCurrency(item.amount) }}</span>
    </div>
    <div>
      <v-chip
        v-if="item.category === 'Transfer'"
        size="small"
        variant="outlined"
      >
        Transfer
      </v-chip>
      <v-chip
        v-else-if="!readOnly"
        size="small"
        :color="kindColor(item)"
        variant="tonal"
        append-icon="mdi-chevron-down"
        @click="emit('open-type-menu', $event, item)"
      >
        {{ kindLabel(item) }}
      </v-chip>
      <v-chip
        v-else
        size="small"
        :color="kindColor(item)"
        variant="tonal"
      >
        {{ kindLabel(item) }}
      </v-chip>
    </div>
    <div
      v-if="!readOnly"
      class="col-actions"
    >
      <button
        type="button"
        class="icon-btn"
        aria-label="Row actions"
        @click="emit('open-action-menu', $event, item)"
      >
        <v-icon
          icon="mdi-dots-vertical"
          size="small"
        />
      </button>
    </div>
  </div>
</template>

<style scoped>
.tx-row {
  display: grid;
  align-items: center;
  border-bottom: 1px solid var(--hairline-soft);
}
.tx-row > div {
  padding: 8px 10px;
}
.tx-row:hover {
  background: var(--row-open);
}
.tx-row--review {
  background: rgba(var(--v-theme-warning), 0.08);
  box-shadow: inset 3px 0 0 rgb(var(--v-theme-warning));
}
.tx-row--selected {
  background: rgba(var(--v-theme-primary), 0.06);
}

.col-check {
  width: 36px;
}
.row-check {
  width: 16px;
  height: 16px;
  cursor: pointer;
  accent-color: rgb(var(--v-theme-primary));
}
.col-amount {
  text-align: right;
}
.col-actions {
  width: 40px;
}

.tx-description {
  font-size: 14px;
  font-weight: 600;
}
.review-label {
  color: rgb(var(--v-theme-warning));
  font-weight: 600;
}
.category-cell {
  margin: -4px -6px;
  padding: 4px 6px;
  border-radius: var(--radius-xs);
}
.category-cell--editable {
  cursor: pointer;
}
.category-cell--editable:hover,
.category-cell--editable:focus-visible {
  background: rgba(var(--v-theme-on-surface), 0.05);
  outline: none;
}
.category-combo,
.sub-category-combo {
  font-size: 0.85rem;
}
.sub-category-combo {
  margin-top: -8px;
}
.tx-category {
  font-weight: 600;
}
.tx-subcategory {
  font-size: 0.8rem;
}

.account-pill {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(var(--v-theme-on-surface), 0.06);
  font-size: 12.5px;
  white-space: nowrap;
}

.amount {
  font-weight: 700;
}
.amount-positive {
  color: rgb(var(--v-theme-success));
}
.amount-transfer {
  color: rgba(var(--v-theme-on-surface), 0.5);
  font-weight: 500;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.icon-btn:hover,
.icon-btn:focus-visible {
  background: rgba(var(--v-theme-on-surface), 0.08);
  outline: none;
}

.muted {
  color: rgba(var(--v-theme-on-background), 0.65);
}
</style>
