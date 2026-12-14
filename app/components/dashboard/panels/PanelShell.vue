<script setup lang="ts">
/**
 * The box each dashboard panel lives in.
 *
 * There are two of them because the same four panels are read in two very
 * different places. On the Dashboard they are stacked inside one tall card
 * and read as a single column, so each is a `<section>` with a rule under
 * it. On Live Map they are spread across a grid and each has to stand on
 * its own, so each becomes a card with its own header.
 *
 * Keeping both here rather than in every panel means the panels only ever
 * describe their contents, and the Dashboard's appearance cannot drift out
 * of step with Live Map's one panel at a time.
 */
const props = withDefaults(
  defineProps<{
    /** Its own card with a header, rather than a section in a stack. */
    standalone?: boolean
    /** Last in the stack — no rule under it. Ignored when standalone. */
    last?: boolean
    /** Header text. Upper-cased by the card, left alone in a stack. */
    title: string
    /**
     * Header colour, for the one panel that is not routine.
     *
     * Alarms get a red header so a board glanced at from across the room
     * says "something is wrong" before anyone reads a word of it. Every
     * other panel stays blue, which is what makes the red mean anything.
     */
    tone?: 'default' | 'alert'
    /**
     * "blue" gives the card a dark header strip; its body stays white
     * either way.
     *
     * Only the header, because the body is where the numbers are read.
     * White behind them keeps the contrast the rest of the dashboard
     * already has, and means a panel can be read at a glance from across
     * the room rather than squinted at.
     *
     * A prop rather than something derived from `standalone`, because not
     * every standalone panel wants it: the alarm card keeps its red
     * header, where the colour is a warning rather than decoration.
     */
    surface?: 'white' | 'blue'
    /**
     * Drop the body's padding, for a panel that draws to its own edges.
     *
     * The Factory Map is the one that wants this: it fits its drawing to
     * whatever box it is handed, so a 16px inset is 16px of map lost on
     * all four sides rather than breathing room. Everything else is text
     * and tables, which need the inset.
     */
    flush?: boolean
  }>(),
  {
    standalone: false,
    last: false,
    tone: 'default',
    surface: 'white',
    flush: false,
  },
)

const isBlue = computed(() => props.surface === 'blue')
</script>

<template>
  <!-- Standalone: a card. The body scrolls rather than the card growing,
       so one busy panel cannot stretch the row its neighbours sit in. -->
  <div
    v-if="props.standalone"
    class="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-[#DCE6F5] bg-white"
  >
    <!-- The header carries the panel's identity: a tinted strip, a filled
         icon chip, and the name. Tinted rather than white so each card
         reads as a unit from a distance, which is how a wall board is
         actually read. -->
    <div
      class="flex flex-shrink-0 items-center justify-between gap-2 border-b px-4 py-3"
      :class="props.tone === 'alert'
        ? 'border-red-100 bg-red-50/70'
        : isBlue
          ? 'border-[#0B2A6B] bg-[#0E3270]'
          : 'border-[#E6EEF9] bg-[#F5F9FF]'"
    >
      <div class="flex min-w-0 items-center gap-2">
        <span
          class="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-white"
          :class="props.tone === 'alert' ? 'bg-red-500' : 'bg-[#2F6FED]'"
        >
          <slot name="icon" />
        </span>
        <p
          class="truncate text-sm font-bold tracking-tight"
          :class="props.tone === 'alert'
            ? 'text-red-600'
            : isBlue
              ? 'text-white'
              : 'text-[#0F1F52]'"
        >
          {{ props.title }}
        </p>
      </div>
      <slot name="badge" />
    </div>

    <div
      class="min-h-0 flex-1 overflow-y-auto"
      :class="props.flush ? '' : 'p-4'"
    >
      <slot />
    </div>

    <!-- A footer the panel only fills when it has one (the queue's legend). -->
    <div v-if="$slots.footer" class="flex-shrink-0 border-t border-[#E6EEF9] bg-[#FAFCFF] px-4 py-2.5">
      <slot name="footer" />
    </div>
  </div>

  <!-- Stacked: exactly the section the Dashboard has always rendered. -->
  <section v-else class="p-5" :class="props.last ? '' : 'border-b border-[#E2E8F0]'">
    <!-- Top-aligned only when there is a subtitle under the title. With a
         single line either side, centring is what the Dashboard has always
         shown and top-aligning would nudge the text against its badge. -->
    <div class="flex justify-between" :class="$slots.subtitle ? 'items-start' : 'items-center'">
      <div>
        <p class="font-semibold text-[#0F1F52]">{{ props.title }}</p>
        <slot name="subtitle" />
      </div>
      <slot name="badge" />
    </div>

    <slot />

    <slot name="footer" />
  </section>
</template>
