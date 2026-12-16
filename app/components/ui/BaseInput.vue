<script setup lang="ts">
interface Props {
  modelValue: string
  type?: 'text' | 'email' | 'password' | 'number'
  label?: string
  placeholder?: string
  error?: string
  disabled?: boolean
  required?: boolean
  id?: string
  icon?: 'email' | 'lock' | 'user'
  /**
   * 'sm' is a tighter variant for cramped forms (the login card). Every
   * existing caller gets 'md', which is the field exactly as it was.
   */
  size?: 'md' | 'sm'
}

const props = withDefaults(defineProps<Props>(), {
  type: 'text',
  disabled: false,
  required: false,
  size: 'md',
})

const isSmall = computed(() => props.size === 'sm')

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const showPassword = ref(false)
const isFocused = ref(false)

const inputType = computed(() =>
  props.type === 'password' && showPassword.value ? 'text' : props.type,
)

const inputId = computed(
  () => props.id ?? `input-${Math.random().toString(36).slice(2, 9)}`,
)
</script>

<template>
  <div class="w-full" :class="isSmall ? 'space-y-1' : 'space-y-1.5'">
    <label
      v-if="label"
      :for="inputId"
      class="block font-medium text-slate-700"
      :class="isSmall ? 'text-xs' : 'text-sm'"
    >
      {{ label }}
      <span v-if="required" class="ml-0.5 text-[#01ADEF]">*</span>
    </label>

    <div
      class="relative flex items-center rounded-xl border transition-all duration-200"
      :class="[
 isFocused
 ? 'border-[#01ADEF] ring-2 ring-[#01ADEF]/15 '
 : error
 ? 'border-red-400 ring-2 ring-red-400/10'
 : 'border-[#E2E8F0] hover:border-slate-300 ',
 'bg-white ',
 ]"
    >
      <!-- Left icon -->
      <div
        v-if="icon"
        class="pointer-events-none absolute flex items-center transition-colors duration-200"
        :class="[
          isFocused ? 'text-[#01ADEF]' : 'text-slate-400 ',
          isSmall ? 'left-3' : 'left-3.5',
        ]"
      >
        <svg v-if="icon === 'email'" :class="isSmall ? 'h-4 w-4' : 'h-[18px] w-[18px]'" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
        </svg>
        <svg v-else-if="icon === 'lock'" :class="isSmall ? 'h-4 w-4' : 'h-[18px] w-[18px]'" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
        </svg>
        <svg v-else-if="icon === 'user'" :class="isSmall ? 'h-4 w-4' : 'h-[18px] w-[18px]'" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
        </svg>
      </div>

      <input
        :id="inputId"
        :type="inputType"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :required="required"
        :aria-describedby="error ? `${inputId}-error` : undefined"
        :aria-invalid="!!error"
        class="w-full rounded-xl bg-transparent text-[#0F1F52] placeholder-slate-400 outline-none disabled:cursor-not-allowed disabled:opacity-50"
        :class="[
          isSmall ? 'py-2 text-[13px]' : 'py-3 text-sm',
          icon ? (isSmall ? 'pl-9' : 'pl-10') : 'pl-4',
          type === 'password' ? (isSmall ? 'pr-9' : 'pr-11') : 'pr-4',
        ]"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        @focus="isFocused = true"
        @blur="isFocused = false"
      />

      <!-- Show/hide password -->
      <button
        v-if="type === 'password'"
        type="button"
        class="absolute text-slate-400 hover:text-slate-600 transition-colors focus:outline-none"
        :class="isSmall ? 'right-3' : 'right-3.5'"
        :aria-label="showPassword ? 'Hide password' : 'Show password'"
        @click="showPassword = !showPassword"
      >
        <svg v-if="!showPassword" :class="isSmall ? 'h-4 w-4' : 'h-[18px] w-[18px]'" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        <svg v-else :class="isSmall ? 'h-4 w-4' : 'h-[18px] w-[18px]'" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
        </svg>
      </button>
    </div>

    <p v-if="error"
      :id="`${inputId}-error`"
      role="alert"
      class="font-medium flex items-center gap-1.5 text-xs text-red-500"
    >
      <svg class="h-3.5 w-3.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
        <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clip-rule="evenodd" />
      </svg>
      {{ error }}
    </p>
  </div>
</template>
