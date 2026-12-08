<script setup>
import { computed, ref } from "vue";
import { useAccountStore } from "../stores/account";
import { useCategoryRuleStore } from "../stores/categoryRule";

const props = defineProps({
  initialMatchText: {
    type: String,
    default: "",
  },
  initialCategory: {
    type: String,
    default: "",
  },
  initialSubCategory: {
    type: String,
    default: "",
  },
  initialNeed: {
    type: Boolean,
    default: false,
  },
  initialIncome: {
    type: Boolean,
    default: false,
  },
  // Prefilled when creating a rule from a transaction; null = any
  initialAmount: {
    type: Number,
    default: null,
  },
  initialBank: {
    type: String,
    default: null,
  },
});

const emit = defineEmits(["saved", "cancel"]);

const ruleStore = useCategoryRuleStore();
const accountStore = useAccountStore();
const matchText = ref(props.initialMatchText);
const category = ref(props.initialCategory);
const subCategory = ref(props.initialSubCategory);
const need = ref(props.initialNeed);
const income = ref(props.initialIncome);
// Optional exact amount, kept as text so an empty field means "any amount"
const amount = ref(props.initialAmount === null ? "" : String(props.initialAmount));
// Bank the transaction's account must be at; null = any bank
const bank = ref(props.initialBank || null);
const bankOptions = computed(() => {
  const banks = new Set(
    (accountStore.accounts?.accounts ?? []).map((a) => a.bank).filter(Boolean)
  );
  if (bank.value) banks.add(bank.value);
  return [...banks].sort((a, b) => a.localeCompare(b));
});
const saving = ref(false);
const error = ref(null);

async function save() {
  if (!matchText.value.trim() || !category.value.trim() || !subCategory.value.trim()) {
    error.value = "Match text, category, and sub-category are required";
    return;
  }
  const amountText = String(amount.value ?? "").trim();
  const exactAmount = amountText === "" ? null : Number(amountText);
  if (exactAmount !== null && !Number.isFinite(exactAmount)) {
    error.value = "Amount must be a number, or left blank to match any amount";
    return;
  }
  saving.value = true;
  error.value = null;
  try {
    await ruleStore.createRule({
      match_text: matchText.value.trim(),
      category: category.value.trim(),
      sub_category: subCategory.value.trim(),
      need: need.value,
      income: income.value,
      amount: exactAmount,
      bank: bank.value?.trim() || null,
    });
    emit("saved");
  } catch (err) {
    error.value = err.response?.data?.message || "Failed to save rule";
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="rule-form">
    <v-text-field
      v-model="matchText"
      label="Match text"
      hint="Applied when a transaction description contains this text (case-insensitive)"
      persistent-hint
      density="compact"
      variant="outlined"
      class="mb-3"
    />
    <div class="d-flex ga-3 mb-3 rule-form__categories">
      <v-text-field
        v-model="category"
        label="Category"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-text-field
        v-model="subCategory"
        label="Sub-category"
        density="compact"
        variant="outlined"
        hide-details
      />
    </div>
    <v-text-field
      v-model="amount"
      label="Exact amount (optional)"
      hint="Only match transactions of exactly this amount, for payees whose descriptions all look alike (e.g. Venmo). Negative = money out (-3300), positive = money in (2500). Leave blank to match any amount."
      persistent-hint
      type="number"
      prefix="$"
      density="compact"
      variant="outlined"
      class="mb-3"
    />
    <v-combobox
      v-model="bank"
      :items="bankOptions"
      label="Bank (optional)"
      hint="Only match transactions on accounts at this bank. Leave blank to match any bank."
      persistent-hint
      clearable
      density="compact"
      variant="outlined"
      class="mb-3"
    />
    <v-checkbox
      v-model="need"
      label="Essential expense (need)"
      density="compact"
      hide-details
      class="mb-2"
    />
    <v-checkbox
      v-model="income"
      label="Income source (e.g. payroll)"
      hint="Leave unchecked for merchants: money back from them is treated as a refund, not income"
      persistent-hint
      density="compact"
      class="mb-2"
    />
    <v-alert
      v-if="error"
      type="error"
      density="compact"
      class="mb-3"
    >
      {{ error }}
    </v-alert>
    <div class="d-flex justify-end ga-2">
      <v-btn
        variant="text"
        :disabled="saving"
        @click="emit('cancel')"
      >
        Cancel
      </v-btn>
      <v-btn
        color="primary"
        variant="flat"
        :loading="saving"
        @click="save"
      >
        Save Rule
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
@media (max-width: 600px) {
  .rule-form__categories {
    flex-direction: column;
  }
}
</style>
