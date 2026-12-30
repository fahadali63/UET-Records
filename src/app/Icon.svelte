<script lang="ts" module>
  // Phosphor icons (MIT): solid shapes for places and settings, bold strokes for arrows, search and close.
  // Only the files imported here are bundled. An icon earns its place by pointing (arrows, close, search) or by
  // marking a place in the navigation; never beside a status or inside a coloured disc.
  import home from '@phosphor-icons/core/fill/house-simple-fill.svg?raw';
  import marks from '@phosphor-icons/core/fill/exam-fill.svg?raw';
  import calendar from '@phosphor-icons/core/fill/calendar-check-fill.svg?raw';
  import gpa from '@phosphor-icons/core/fill/graduation-cap-fill.svg?raw';
  import fees from '@phosphor-icons/core/fill/wallet-fill.svg?raw';
  import surveys from '@phosphor-icons/core/fill/list-checks-fill.svg?raw';
  import requests from '@phosphor-icons/core/fill/tray-fill.svg?raw';
  import timetable from '@phosphor-icons/core/fill/table-fill.svg?raw';
  import sheet from '@phosphor-icons/core/fill/clipboard-text-fill.svg?raw';
  import bell from '@phosphor-icons/core/fill/bell-fill.svg?raw';
  import settings from '@phosphor-icons/core/fill/sliders-horizontal-fill.svg?raw';
  import help from '@phosphor-icons/core/fill/lifebuoy-fill.svg?raw';
  import sun from '@phosphor-icons/core/fill/sun-fill.svg?raw';
  import moon from '@phosphor-icons/core/fill/moon-fill.svg?raw';
  import more from '@phosphor-icons/core/bold/dots-three-bold.svg?raw';
  import search from '@phosphor-icons/core/bold/magnifying-glass-bold.svg?raw';
  import x from '@phosphor-icons/core/bold/x-bold.svg?raw';
  import open from '@phosphor-icons/core/bold/arrow-up-right-bold.svg?raw';
  import up from '@phosphor-icons/core/bold/arrow-up-bold.svg?raw';
  import dn from '@phosphor-icons/core/bold/arrow-down-bold.svg?raw';
  import down from '@phosphor-icons/core/bold/caret-down-bold.svg?raw';
  import chevron from '@phosphor-icons/core/bold/caret-right-bold.svg?raw';
  const raw = { home, marks, calendar, gpa, fees, surveys, requests, timetable, sheet, bell, settings, help, sun, moon, more, search, x, open, up, dn, down, chevron };
  export type IconName = keyof typeof raw;
  const ICONS = Object.fromEntries(Object.entries(raw).map(([k, svg]) => [k, svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '')])) as Record<IconName, string>;
</script>

<script lang="ts">
  let { name, size = 16 }: { name: IconName; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">{@html ICONS[name]}</svg>
