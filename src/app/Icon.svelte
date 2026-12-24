<script lang="ts">
  // Lucide icons (lucide.dev), by the names the app uses.
  import { ArrowDown, ArrowUp, Bell, BookOpen, CalendarCheck, ChartColumn, ChevronDown, ChevronRight, CircleCheck, Clock, Download, GraduationCap, Image, Plus, CalendarDays, CircleHelp, CircleX, FileText, FlaskConical, House, Menu, Monitor, Moon, Plug, Search, Settings, Sun, TrendingUp, TriangleAlert, Upload, X } from '@lucide/svelte';
  let { name, size = 16 }: { name: string; size?: number } = $props();
  const ICONS: Record<string, typeof X> = {
    home: House, marks: FileText, calendar: CalendarCheck, chart: ChartColumn, pulse: TrendingUp, bell: Bell, settings: Settings, help: CircleHelp,
    search: Search, menu: Menu, sun: Sun, moon: Moon, monitor: Monitor, chevron: ChevronRight, down: ChevronDown, ok: CircleCheck, alert: TriangleAlert,
    stop: CircleX, up: ArrowUp, dn: ArrowDown, book: BookOpen, flask: FlaskConical, plug: Plug, upload: Upload, x: X, plus: Plus, clock: Clock, download: Download, image: Image, week: CalendarDays, exam: GraduationCap
  };
  const Glyph = $derived(ICONS[name]);
</script>

<Glyph {size} strokeWidth={1.8} aria-hidden="true" />
