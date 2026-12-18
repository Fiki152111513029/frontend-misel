<script setup lang="ts">
import { Bell, Search, Menu } from 'lucide-vue-next'
import brandLogoSrc from '~/assets/images/bisaantar.jpeg'

const { isCollapsed, isMobileOpen, toggleMobile, toggleCollapse } = useSidebar()
const searchQuery = ref('')
</script>

<template>
  <header
    class="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md px-4 md:px-6 transition-colors duration-300 flex-shrink-0"
  >
    <!-- Left: Sidebar toggle + Breadcrumb -->
    <div class="flex items-center gap-3 min-w-0">
      <!-- Opens and closes the sidebar, which is removed outright when
           closed rather than narrowed to a rail — so this button has to
           live out here, on the bar that stays put. Two buttons, not one,
           because the two breakpoints drive different state: an overlay on
           mobile (isMobileOpen), the layout itself on desktop
           (isCollapsed). -->
      <button
        aria-label="Toggle sidebar"
        class="flex lg:hidden h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-slate-500 hover:text-[#01ADEF] transition-colors focus:outline-none"
        @click="toggleMobile"
      >
        <Menu class="h-[18px] w-[18px]" />
      </button>
      <button
        aria-label="Toggle sidebar"
        class="hidden lg:flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-slate-500 hover:text-[#01ADEF] transition-colors focus:outline-none"
        @click="toggleCollapse"
      >
        <Menu class="h-[18px] w-[18px]" />
      </button>

      <!-- Stands in for the sidebar's branding while the sidebar is away:
           shown only when it is closed, hidden again the moment it opens,
           so the mark is never on screen twice. Two elements for the same
           reason as the two buttons above — the breakpoints read different
           state, isMobileOpen below lg and isCollapsed from lg up. v-show
           rather than v-if so the file is fetched once and toggling costs
           no flicker. -->
      <img
        v-show="!isMobileOpen"
        :src="brandLogoSrc"
        alt="Bisa Antar!"
        class="h-9 w-auto flex-shrink-0 object-contain lg:hidden"
        @error="($event.target as HTMLImageElement).style.display = 'none'"
      />
      <img
        v-show="isCollapsed"
        :src="brandLogoSrc"
        alt="Bisa Antar!"
        class="hidden h-9 w-auto flex-shrink-0 object-contain lg:block"
        @error="($event.target as HTMLImageElement).style.display = 'none'"
      />
      <LayoutAppBreadcrumb />
    </div>
    <!-- Right: Actions -->
    <div class="flex items-center gap-2 flex-shrink-0">
      <!-- User dropdown -->
      <LayoutUserDropdown />
    </div>
  </header>
</template>
