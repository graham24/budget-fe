<script setup>
import { computed, ref, watch } from "vue";
import { useHouseholdStore } from "../stores/household";

// Notes only take effect on a fresh analysis, so the parent offers to
// regenerate once they're saved
const emit = defineEmits(["saved"]);

const MAX_LENGTH = 4000;

const householdStore = useHouseholdStore();
const savedNotes = computed(() => householdStore.household?.household?.notes || "");
const notes = ref(savedNotes.value);
const saving = ref(false);
const error = ref(null);
const justSaved = ref(false);

// Pick up the household once it loads (or after another save)
watch(savedNotes, (value) => {
  notes.value = value;
});

const dirty = computed(() => notes.value.trim() !== savedNotes.value.trim());

watch(notes, () => {
  justSaved.value = false;
});

async function save() {
  saving.value = true;
  error.value = null;
  try {
    await householdStore.updateNotes(notes.value);
    justSaved.value = true;
    emit("saved");
  } catch (err) {
    error.value = err.response?.data?.message || "Failed to save notes";
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="household-notes">
    <v-textarea
      v-model="notes"
      label="Context for your advisor"
      placeholder="Things the analysis can't tell from your transactions, e.g. &quot;We moved in October; rent is $3,300/month&quot; or &quot;the Chatham Bars Inn charges were one trip&quot;."
      hint="The analysis treats these as facts and trusts them over its own guesses."
      persistent-hint
      :counter="MAX_LENGTH"
      :maxlength="MAX_LENGTH"
      auto-grow
      rows="3"
      density="compact"
      variant="outlined"
      class="mb-2"
    />
    <v-alert
      v-if="error"
      type="error"
      density="compact"
      class="mb-2"
    >
      {{ error }}
    </v-alert>
    <div class="d-flex align-center justify-end ga-2">
      <span
        v-if="justSaved && !dirty"
        class="text-caption muted"
      >
        Saved
      </span>
      <v-btn
        color="primary"
        variant="flat"
        size="small"
        :disabled="!dirty"
        :loading="saving"
        @click="save"
      >
        Save notes
      </v-btn>
    </div>
  </div>
</template>
