"use client";

import dynamic from "next/dynamic";
import { Check, ChevronRight, Cog, LayoutGrid, ListFilter, Minus, Power, Settings, Shield, Square, SquareMinus, Wrench, X } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  CLEAN_ITEMS,
  GB,
  MB,
  detectPreset,
  presetSelection,
  type AccentSwatch,
  type CleanPreset,
  type CleanSubItem,
  type WindowTab,
} from "@/components/app-demo-data";
import { reducedMotion } from "@/components/motion";
import { formatBytes, formatCount } from "@/lib/format";
import s from "./app-window.module.css";

const AppWindowTabs = dynamic(() => import("@/components/app-window-tabs"), { ssr: false });

let tabsPreloaded = false;
function preloadTabs() {
  if (tabsPreloaded) return;
  tabsPreloaded = true;
  void import("@/components/app-window-tabs");
}

export type WindowGroup = { name: string; blurb: string; picked: number; total: number };

const FOUND = 13.1 * GB;
const DRIVE = 953 * GB;
const FREE = 412 * GB;
const FILES_SCANNED = 41_386;
const FILES_REMOVED = 23_418;
const BASE_FREED_TOTAL = 13.9 * GB;

// The window's story in seconds: scan, the cursor clicks "Clean now", clean, done.
// The page decides which moment to show (see components/home/scene.tsx).
export const SCAN_END = 3.6;
export const CLICK = 6.1;
export const CLEAN_START = 6.5;
export const CLEAN_END = 10.1;
export const END = 13;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2);
const easeOut = (v: number) => 1 - (1 - v) ** 3;

/** Keeps animated hero byte readouts in GB (0.0 GB → 6.6 GB) so tabular-nums never shifts the adjacent label. */
function formatHeroBytes(bytes: number, targetReady: number) {
  if (targetReady >= GB || bytes >= GB) return `${(bytes / GB).toFixed(1)} GB`;
  return formatBytes(bytes);
}

type Row = WindowGroup & {
  size: number;
  clean: number;
  check: "on" | "off" | "mixed";
  items: readonly CleanSubItem[];
};

type Phase = "scan" | "ready" | "clean" | "done";

function buildScrollRows(groups: WindowGroup[]): Row[] {
  return groups.map((g) => {
    const items = CLEAN_ITEMS[g.name] ?? [];
    const size = items.reduce((sum, it) => sum + it.size, 0) || 1 * GB;
    const clean = items.reduce((sum, it) => sum + (it.defaultOn ? it.size : 0), 0);
    const check = g.picked === 0 ? "off" : g.picked === g.total ? "on" : "mixed";
    return { ...g, size, clean, check, items };
  });
}

function buildInteractiveRows(groups: WindowGroup[], selection: Record<string, boolean>): { rows: Row[]; selectedCount: number } {
  let selectedCount = 0;
  const rows: Row[] = groups.map((g) => {
    const items = CLEAN_ITEMS[g.name] ?? [];
    let picked = 0;
    let total = 0;
    let size = 0;
    let clean = 0;
    for (const it of items) {
      total += it.count;
      size += it.size;
      if (selection[it.id]) {
        picked += it.count;
        clean += it.size;
      }
    }
    selectedCount += picked;
    const check = picked === 0 ? "off" : picked >= total ? "on" : "mixed";
    return { ...g, picked, total: total || g.total, size: size || 1 * GB, clean, check, items };
  });
  return { rows, selectedCount };
}

function frame(t: number, rows: Row[]) {
  const ready = rows.reduce((sum, r) => sum + r.clean, 0);
  const scanP = ease(clamp(t / SCAN_END));
  const cleanP = ease(clamp((t - CLEAN_START) / (CLEAN_END - CLEAN_START)));
  const phase: Phase = t < SCAN_END ? "scan" : t < CLEAN_START ? "ready" : t < CLEAN_END ? "clean" : "done";
  const order = rows.flatMap((r, i) => (r.clean > 0 ? [i] : []));
  const cleaned = ready * cleanP;

  const rowStates = rows.map((r, i) => {
    const since = t - 0.25 - i * 0.42;
    const share = order.includes(i) ? clamp(cleanP * order.length - order.indexOf(i)) : 0;
    return {
      shown: phase === "scan" ? easeOut(clamp(since / 0.5)) : 1,
      size: phase === "scan" ? r.size * easeOut(clamp(since / 1.4)) : r.size - r.clean * share,
      active: phase === "clean" && share > 0 && share < 1,
      done: share >= 1 && r.clean >= r.size && r.size > 0,
    };
  });
  const current = rows[order[Math.min(order.length - 1, Math.floor(cleanP * order.length))]];

  return {
    phase,
    ready,
    number: phase === "scan" ? ready * scanP : phase === "ready" ? ready : phase === "clean" ? cleaned : ready,
    progress: phase === "scan" ? scanP : cleanP,
    scanned: { files: FILES_SCANNED * scanP, bytes: FOUND * scanP },
    removed: FILES_REMOVED * cleanP,
    current: current?.name ?? "",
    restoreStep: false,
    free: FREE + (phase === "clean" || phase === "done" ? cleaned : 0),
    junk: phase === "scan" ? ready * scanP : ready - (phase === "clean" || phase === "done" ? cleaned : 0),
    rows: rowStates,
    cursor: {
      toPreset: ease(clamp((t - 4.4) / 0.6)),
      toButton: ease(clamp((t - 5.45) / 0.55)),
      opacity: clamp((t - 4.3) / 0.25) * (1 - clamp((t - CLEAN_START - 0.5) / 0.3)),
      presetDown: t >= 5.1 && t < 5.32,
      down: t >= CLICK - 0.1 && t < CLICK + 0.15,
    },
    toast: clamp((t - CLEAN_END - 0.1) / 0.3),
  };
}

function interactiveFrame(
  phase: Phase,
  progress: number,
  rows: Row[],
  restorePoint: boolean,
  freedBytes: number,
  toastShown: boolean,
) {
  const ready = rows.reduce((sum, r) => sum + r.clean, 0);
  const scanP = phase === "scan" ? ease(clamp(progress)) : 1;
  const restoreSplit = restorePoint ? 0.2 : 0;
  const rawCleanP = phase === "clean" ? clamp((progress - restoreSplit) / (1 - restoreSplit)) : phase === "done" ? 1 : 0;
  const cleanP = ease(rawCleanP);
  const restoreStep = phase === "clean" && restorePoint && progress < restoreSplit;
  const order = rows.flatMap((r, i) => (r.clean > 0 ? [i] : []));
  const cleanedNow = phase === "clean" ? ready * cleanP : phase === "done" ? freedBytes : 0;
  const scaleFiles = Math.max(0.15, ready / (6.6 * GB));

  const rowStates = rows.map((r, i) => {
    const share =
      phase === "clean" || phase === "done"
        ? order.includes(i)
          ? clamp(cleanP * order.length - order.indexOf(i))
          : 0
        : 0;
    return {
      shown: phase === "scan" ? easeOut(clamp(progress * 1.6 - i * 0.1)) : 1,
      size: phase === "scan" ? r.size * easeOut(clamp(progress * 1.3 - i * 0.06)) : Math.max(0, r.size - r.clean * share),
      active: phase === "clean" && !restoreStep && share > 0 && share < 1,
      done: (phase === "clean" || phase === "done") && share >= 1 && r.clean > 0 && r.clean >= r.size,
    };
  });
  const current = rows[order[Math.min(order.length - 1, Math.floor(cleanP * order.length))]];

  return {
    phase,
    ready,
    number: phase === "scan" ? ready * scanP : phase === "ready" ? ready : phase === "clean" ? cleanedNow : freedBytes,
    progress: phase === "scan" ? scanP : clamp(progress),
    scanned: { files: FILES_SCANNED * scanP, bytes: FOUND * scanP },
    removed: Math.round(FILES_REMOVED * scaleFiles * cleanP),
    current: current?.name ?? "",
    restoreStep,
    free: FREE + cleanedNow,
    junk: phase === "scan" ? ready * scanP : phase === "done" ? 0 : Math.max(0, ready - cleanedNow),
    rows: rowStates,
    cursor: {
      toPreset: 0,
      toButton: 0,
      opacity: 0,
      presetDown: false,
      down: false,
    },
    toast: phase === "done" && toastShown ? 1 : 0,
  };
}

const NAV: readonly { label: WindowTab; icon: typeof ListFilter }[] = [
  { label: "Clean", icon: ListFilter },
  { label: "Apps", icon: LayoutGrid },
  { label: "Startup", icon: Power },
  { label: "Services", icon: Cog },
  { label: "Debloat", icon: SquareMinus },
  { label: "Tools", icon: Wrench },
  { label: "Settings", icon: Settings },
];

const PRESETS: readonly { id: CleanPreset; label: string }[] = [
  { id: "safe", label: "Safe" },
  { id: "recommended", label: "Recommended" },
  { id: "custom", label: "Custom" },
];

const DOT_VAR: Record<CleanSubItem["level"], string> = {
  safe: "var(--dot-safe)",
  recommended: "var(--dot-mid)",
  expert: "var(--dot-high)",
};

type Props = {
  groups: WindowGroup[];
  selected: number;
  total: number;
  /** The moment of the story to show, in seconds. */
  time: number;
  /** Clicking Clean now or Rescan in non-interactive playback jumps the demo there. */
  onClean?: () => void;
  onRescan?: () => void;
  /** Kept for compatibility with DemoModal; framing stays strictly bounded at zoom = 1. */
  camera?: boolean;
  /** Enables full live sandbox interactivity inside the pinned window. */
  interactive?: boolean;
  /** Active stage mode when `interactive` is true. */
  mode?: "scroll" | "interactive";
  /** Fired when the user interacts with any control inside the window while in scroll mode. */
  onInteract?: () => void;
  /** Incremented whenever the stage hands back to scroll mode so sandbox view resets cleanly. */
  resetSeq?: number;
};

const TITLEBAR = (
  <div className={s.titlebar}>
    <span className={s.titleApp}>
      <img src="/logo-64.webp" width={16} height={16} decoding="async" alt="" />
      SysCleanX
    </span>
    <span className={s.controls} aria-hidden="true">
      <span><Minus /></span>
      <span><Square /></span>
      <span><X /></span>
    </span>
  </div>
);

const SIDEBAR_BRAND = (
  <div className={s.wordmark}>
    <img src="/logo-64.webp" width={24} height={24} decoding="async" alt="" />
    <span className={s.brandText}>
      SysCleanX<span className={s.version}>v2.1</span>
    </span>
  </div>
);

const SIDEBAR_ADMIN = (
  <>
    <span className={s.driveTotal}>of {formatBytes(DRIVE)} total</span>
    <span className={s.admin}>
      <Shield aria-hidden="true" /> Administrator
    </span>
  </>
);

const LIST_HEAD = (
  <div className={s.listHead}>
    What to clean
    <span className={s.legend}>
      <span><i style={{ background: "var(--dot-safe)" }} />Safe</span>
      <span><i style={{ background: "var(--dot-mid)" }} />Recommended</span>
      <span><i style={{ background: "var(--dot-high)" }} />Expert</span>
    </span>
  </div>
);

function Window({
  groups,
  selected,
  total,
  time,
  onClean,
  onRescan,
  interactive = false,
  mode = "scroll",
  onInteract,
  resetSeq = 0,
}: Props) {
  const isLive = interactive && mode === "interactive";

  const [activeTab, setActiveTab] = useState<WindowTab>("Clean");
  const [preset, setPreset] = useState<CleanPreset>("recommended");
  const [selection, setSelection] = useState<Record<string, boolean>>(() => presetSelection("recommended"));
  const customSelectionRef = useRef<Record<string, boolean>>(presetSelection("custom"));
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [restorePoint, setRestorePoint] = useState(true);
  const [livePhase, setLivePhase] = useState<Phase>("ready");
  const [liveProgress, setLiveProgress] = useState(1);
  const [lastFreed, setLastFreed] = useState(0);
  const [toastOpen, setToastOpen] = useState(false);
  const [cleanDetailsOpen, setCleanDetailsOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [accent, setAccent] = useState<AccentSwatch>("monochrome");

  const animRafRef = useRef(0);
  const navRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const cancelAnim = useCallback(() => {
    if (animRafRef.current) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = 0;
    }
  }, []);

  useEffect(() => cancelAnim, [cancelAnim]);

  // Reset sandbox cleanly whenever control hands back to the scroll tour ("Resume tour" or scroll threshold).
  const prevResetRef = useRef(resetSeq);
  useEffect(() => {
    if (resetSeq === prevResetRef.current) return;
    prevResetRef.current = resetSeq;
    cancelAnim();
    setActiveTab("Clean");
    setExpandedGroup(null);
    setLivePhase("ready");
    setLiveProgress(1);
    setLastFreed(0);
    setToastOpen(false);
    setCleanDetailsOpen(false);
    setTheme("dark");
    setAccent("monochrome");
    setPreset("recommended");
    setSelection(presetSelection("recommended"));
    setRestorePoint(true);
  }, [resetSeq, cancelAnim]);

  const scrollRows = useMemo(() => buildScrollRows(groups), [groups]);
  const liveData = useMemo(() => buildInteractiveRows(groups, selection), [groups, selection]);
  const rows = isLive ? liveData.rows : scrollRows;
  const maxRow = useMemo(() => Math.max(...rows.map((r) => r.size), 1), [rows]);

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLElement>(null);
  const presetRef = useRef<HTMLElement>(null);
  const [target, setTarget] = useState({ x: 62, y: 12 });
  const [presetPos, setPresetPos] = useState({ x: 52, y: 4.5 });

  // Measure "Recommended" and "Clean now" in em so the scroll-mode cursor lands cleanly on them.
  useLayoutEffect(() => {
    if (activeTab !== "Clean") return;
    const root = rootRef.current;
    const button = buttonRef.current;
    const seg = presetRef.current;
    if (!root || !button || !seg) return;
    const measure = () => {
      const r = root.getBoundingClientRect();
      const em = (parseFloat(getComputedStyle(root).fontSize) || 16) * (r.width / root.offsetWidth || 1);
      const at = (el: Element, fx: number, fy: number) => {
        const b = el.getBoundingClientRect();
        return { x: (b.left - r.left + b.width * fx) / em, y: (b.top - r.top + b.height * fy) / em };
      };
      setTarget(at(button, 0.5, 0.55));
      setPresetPos(at(seg, 0.55, 0.6));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [activeTab]);

  const engage = useCallback(() => {
    if (interactive && mode !== "interactive") {
      onInteract?.();
    }
  }, [interactive, mode, onInteract]);

  const runLiveProgress = useCallback(
    (targetPhase: "scan" | "clean", durationMs: number, onFinish: () => void) => {
      cancelAnim();
      setToastOpen(false);
      setCleanDetailsOpen(false);
      setLivePhase(targetPhase);
      if (reducedMotion()) {
        setLiveProgress(1);
        onFinish();
        return;
      }
      setLiveProgress(0);
      const start = performance.now();
      const step = (now: number) => {
        const p = clamp((now - start) / durationMs);
        setLiveProgress(p);
        if (p < 1) {
          animRafRef.current = requestAnimationFrame(step);
        } else {
          animRafRef.current = 0;
          onFinish();
        }
      };
      animRafRef.current = requestAnimationFrame(step);
    },
    [cancelAnim],
  );

  const handleSelectTab = (tab: WindowTab) => {
    if (!interactive) return;
    if (tab !== "Clean") preloadTabs();
    engage();
    setActiveTab(tab);
  };

  const handleNavKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (e.key === "ArrowDown") next = (index + 1) % NAV.length;
    else if (e.key === "ArrowUp") next = (index - 1 + NAV.length) % NAV.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = NAV.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const item = NAV[next];
    handleSelectTab(item.label);
    navRefs.current[next]?.focus();
  };

  const handlePresetClick = (nextPreset: CleanPreset) => {
    if (!interactive) return;
    engage();
    cancelAnim();
    setLivePhase("ready");
    setLiveProgress(1);
    setToastOpen(false);
    setCleanDetailsOpen(false);
    setPreset(nextPreset);
    if (nextPreset === "custom") {
      setSelection({ ...customSelectionRef.current });
    } else {
      setSelection(presetSelection(nextPreset));
    }
  };

  const applySelection = (nextSelection: Record<string, boolean>) => {
    const nextPreset = detectPreset(nextSelection);
    if (nextPreset === "custom") customSelectionRef.current = nextSelection;
    setSelection(nextSelection);
    setPreset(nextPreset);
    setLivePhase("ready");
    setLiveProgress(1);
    setToastOpen(false);
    setCleanDetailsOpen(false);
  };

  const handleToggleGroup = (groupName: string) => {
    if (!interactive) return;
    engage();
    cancelAnim();
    const items = CLEAN_ITEMS[groupName] ?? [];
    const anySelected = items.some((it) => selection[it.id]);
    const nextSelection = { ...selection };
    for (const it of items) nextSelection[it.id] = !anySelected;
    applySelection(nextSelection);
  };

  const handleToggleSubItem = (itemId: string) => {
    if (!interactive) return;
    engage();
    cancelAnim();
    applySelection({ ...selection, [itemId]: !selection[itemId] });
  };

  const handleToggleExpand = (groupName: string) => {
    if (!interactive) return;
    engage();
    if (livePhase === "scan") {
      cancelAnim();
      setLivePhase("ready");
      setLiveProgress(1);
    }
    setExpandedGroup((curr) => (curr === groupName ? null : groupName));
  };

  const handleToggleRestore = () => {
    if (!interactive) return;
    engage();
    setRestorePoint((v) => !v);
  };

  const handleRescan = () => {
    if (!interactive) {
      onRescan?.();
      return;
    }
    engage();
    setLastFreed(0);
    runLiveProgress("scan", 900, () => {
      setLivePhase("ready");
      setLiveProgress(1);
    });
  };

  const handleCleanNow = () => {
    if (!interactive) {
      onClean?.();
      return;
    }
    const targetBytes = isLive
      ? liveData.rows.reduce((sum, r) => sum + r.clean, 0)
      : scrollRows.reduce((sum, r) => sum + r.clean, 0);
    if (targetBytes <= 0) return;
    engage();
    setExpandedGroup(null);
    runLiveProgress("clean", restorePoint ? 2050 : 1700, () => {
      setLastFreed(targetBytes);
      setLivePhase("done");
      setLiveProgress(1);
      setToastOpen(true);
    });
  };

  const handleCancelBusy = () => {
    if (!interactive) return;
    engage();
    cancelAnim();
    setLivePhase("ready");
    setLiveProgress(1);
    setToastOpen(false);
  };

  const f = isLive
    ? interactiveFrame(livePhase, liveProgress, rows, restorePoint, lastFreed, toastOpen)
    : frame(time, rows);

  const busy = f.phase === "scan" || f.phase === "clean";
  const finished = f.phase === "done";
  const ready = f.phase === "ready";
  const selectedCount = isLive ? liveData.selectedCount : selected;
  const activePreset: CleanPreset = isLive ? preset : "recommended";

  const usedPct = ((DRIVE - f.free) / DRIVE) * 100;
  const junkPct = (f.junk / DRIVE) * 100;
  const junkVisible = f.junk > 1 * MB;
  const junkStartPct = Math.max(0, usedPct - junkPct);
  const junkScale = junkVisible ? Math.max(0.008, junkPct / 100) : 0;

  const cursorFrom = { x: target.x + 6, y: target.y + 16 };
  const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) => ({
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
  });
  const { x: cx, y: cy } =
    f.cursor.toButton > 0 ? lerp(presetPos, target, f.cursor.toButton) : lerp(cursorFrom, presetPos, f.cursor.toPreset);

  const canClean = interactive ? (isLive ? ready && f.ready > 0 : ready || f.phase === "scan") : ready && Boolean(onClean);
  const canRescan = interactive ? !busy : !busy && Boolean(onRescan);

  const windowA11y = interactive
    ? { role: "region" as const, "aria-label": "SysCleanX v2.1 interactive preview" }
    : { role: "img" as const, "aria-label": `SysCleanX scanning a PC, finding ${formatBytes(f.ready)} of junk and cleaning it` };

  return (
    <div className={s.frame}>
      <div
        className={s.window}
        data-theme={isLive ? theme : "dark"}
        data-accent={isLive ? accent : "monochrome"}
        data-interactive={interactive ? "" : undefined}
        {...windowA11y}
      >
        {/* Lens stays strictly constrained to full-window bounds (zoom = 1) so header and sidebar never clip. */}
        <div ref={rootRef} className={s.lens}>
          {TITLEBAR}

          <div className={s.body}>
            <aside className={s.sidebar}>
              {SIDEBAR_BRAND}
              {interactive ? (
                <div className={s.nav} role="tablist" aria-label="SysCleanX sections" aria-orientation="vertical">
                  {NAV.map(({ label, icon: Icon }, i) => {
                    const active = (isLive ? activeTab : "Clean") === label;
                    return (
                      <button
                        key={label}
                        ref={(el) => {
                          navRefs.current[i] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        tabIndex={active ? 0 : -1}
                        onPointerEnter={label !== "Clean" ? preloadTabs : undefined}
                        onFocus={label !== "Clean" ? preloadTabs : undefined}
                        onClick={() => handleSelectTab(label)}
                        onKeyDown={(e) => handleNavKeyDown(e, i)}
                        className={`${s.navItem} ${s.navBtn} ${active ? s.navActive : ""}`}
                      >
                        <Icon aria-hidden="true" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <nav className={s.nav} aria-hidden="true">
                  {NAV.map(({ label, icon: Icon }, i) => (
                    <span key={label} className={`${s.navItem} ${i === 0 ? s.navActive : ""}`}>
                      <Icon />
                      {label}
                    </span>
                  ))}
                </nav>
              )}
              <div className={s.sideFoot}>
                <div className={s.sideDivider} />
                <div className={s.driveRow}>
                  <span className={s.driveLabel}>C:</span>
                  <span>{formatBytes(f.free)} free</span>
                </div>
                <div className={s.track}>
                  <i style={{ transform: `scaleX(${clamp(usedPct / 100)})` }} />
                </div>
                {SIDEBAR_ADMIN}
              </div>
            </aside>

            <div className={s.main} role={interactive ? "tabpanel" : undefined} aria-label={interactive ? (isLive ? activeTab : "Clean") : undefined}>
              {isLive && activeTab !== "Clean" ? (
                <AppWindowTabs
                  tab={activeTab}
                  restorePoint={restorePoint}
                  onToggleRestorePoint={handleToggleRestore}
                  theme={theme}
                  onThemeChange={setTheme}
                  accent={accent}
                  onAccentChange={setAccent}
                />
              ) : (
                <>
                  <div className={s.head}>
                    <div>
                      <div className={s.title}>Clean</div>
                      <div className={s.subtitle}>Remove junk files, caches and leftovers</div>
                    </div>
                    <div className={s.segmented} role={interactive ? "group" : undefined} aria-label={interactive ? "Cleaning preset" : undefined}>
                      {PRESETS.map((p) => {
                        const on = activePreset === p.id;
                        const pressed = !isLive && p.id === "recommended" && f.cursor.presetDown;
                        return interactive ? (
                          <button
                            key={p.id}
                            ref={p.id === "recommended" ? (presetRef as React.RefObject<HTMLButtonElement | null>) : undefined}
                            type="button"
                            aria-pressed={on}
                            onClick={() => handlePresetClick(p.id)}
                            className={`${s.segBtn} ${on ? s.segOn : ""}`}
                            data-pressed={pressed ? "" : undefined}
                          >
                            {p.label}
                          </button>
                        ) : (
                          <span
                            key={p.id}
                            ref={p.id === "recommended" ? (presetRef as React.RefObject<HTMLSpanElement | null>) : undefined}
                            className={on ? s.segOn : undefined}
                            data-pressed={pressed ? "" : undefined}
                          >
                            {p.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className={s.summary}>
                    <div className={s.sumTop}>
                      <div>
                        <div className={s.big}>
                          <span className={s.bigNum}>{busy ? formatHeroBytes(f.number, f.ready) : formatBytes(f.number)}</span>
                          <span className={s.bigLabel}>{f.phase === "clean" || finished ? "freed" : "ready to clean"}</span>
                        </div>
                        <div className={s.statLine}>
                          {busy ? (
                            <>
                              <span className={s.statBusy}>
                                {f.phase === "scan" ? "Scanning…" : f.restoreStep ? "Creating restore point…" : `Cleaning ${f.current}…`}
                                {!f.restoreStep && (
                                  <span className={s.dim}>
                                    {"  ·  "}
                                    {f.phase === "scan"
                                      ? `${formatCount(f.scanned.files)} files, ${formatBytes(f.scanned.bytes)}`
                                      : `${formatCount(f.removed)} files removed`}
                                  </span>
                                )}
                              </span>
                              <span className={s.progress}>
                                <i style={{ transform: `scaleX(${clamp(f.progress)})` }} />
                              </span>
                              {interactive ? (
                                <button type="button" className={`${s.cancel} ${s.cancelBtn}`} onClick={handleCancelBusy}>
                                  Cancel
                                </button>
                              ) : (
                                <span className={s.cancel}>Cancel</span>
                              )}
                            </>
                          ) : finished ? (
                            <span>
                              {cleanDetailsOpen
                                ? `${formatCount(f.removed || FILES_REMOVED)} files logged · ${restorePoint ? "Restore point created" : "No restore point"} · 0 locked files touched`
                                : `${formatCount(f.removed || FILES_REMOVED)} files removed. Every deleted file is in the log.`}
                            </span>
                          ) : (
                            <span>
                              {formatBytes(FOUND)} found in total · {selectedCount} of {total} items selected
                            </span>
                          )}
                        </div>
                      </div>
                      <div className={s.actions}>
                        {interactive ? (
                          <button
                            type="button"
                            className={s.rescan}
                            disabled={busy}
                            data-disabled={busy ? "" : undefined}
                            data-clickable={canRescan ? "" : undefined}
                            onClick={handleRescan}
                          >
                            Rescan
                          </button>
                        ) : (
                          <span className={s.rescan} data-clickable={canRescan ? "" : undefined} onClick={canRescan ? handleRescan : undefined}>
                            Rescan
                          </span>
                        )}
                        {interactive ? (
                          <button
                            ref={buttonRef as React.RefObject<HTMLButtonElement | null>}
                            type="button"
                            className={s.cleanBtn}
                            disabled={!canClean}
                            data-disabled={!canClean ? "" : undefined}
                            data-pressed={f.cursor.down ? "" : undefined}
                            data-clickable={canClean ? "" : undefined}
                            onClick={handleCleanNow}
                          >
                            {f.phase === "clean" ? "Cleaning…" : "Clean now"}
                          </button>
                        ) : (
                          <span
                            ref={buttonRef as React.RefObject<HTMLSpanElement | null>}
                            className={s.cleanBtn}
                            data-disabled={busy || finished ? "" : undefined}
                            data-pressed={f.cursor.down ? "" : undefined}
                            data-clickable={canClean ? "" : undefined}
                            onClick={canClean ? handleCleanNow : undefined}
                          >
                            {f.phase === "clean" ? "Cleaning…" : "Clean now"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className={s.drive}>
                      <div className={s.driveBar}>
                        <i className={s.used} style={{ transform: `scaleX(${clamp(junkStartPct / 100)})` }} />
                        <i
                          className={s.junk}
                          style={{
                            transform: `translateX(${junkStartPct.toFixed(3)}%) scaleX(${junkScale.toFixed(4)})`,
                            opacity: junkVisible ? 1 : 0,
                          }}
                        />
                      </div>
                      <div className={s.driveText}>
                        <b>Drive C:</b> {formatBytes(f.free)} free of {formatBytes(DRIVE)}
                        {junkVisible && <span className={s.gain}>{`  ·  +${formatBytes(f.junk)} after cleaning`}</span>}
                      </div>
                    </div>

                    <div className={s.divider} />
                    <div className={s.sumFoot}>
                      {interactive ? (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={restorePoint}
                          onClick={handleToggleRestore}
                          className={s.restoreBtn}
                        >
                          <span className={`${s.toggle} ${restorePoint ? s.toggleOn : ""}`} aria-hidden="true" />
                          <span>Create a restore point first</span>
                        </button>
                      ) : (
                        <>
                          <span className={`${s.toggle} ${s.toggleOn}`} />
                          Create a restore point first
                        </>
                      )}
                      <span className={s.lastClean}>
                        {finished
                          ? `Last clean just now · ${formatBytes(BASE_FREED_TOTAL + (isLive ? lastFreed : f.ready))} freed in total`
                          : "Last clean 3 days ago · 13.9 GB freed in total"}
                      </span>
                    </div>
                  </div>

                  {LIST_HEAD}

                  <div className={`${s.list} ${isLive && expandedGroup ? s.scrollList : ""}`}>
                    {rows.map((r, i) => {
                      const st = f.rows[i];
                      const expanded = isLive && expandedGroup === r.name;
                      return (
                        <div key={r.name} className={s.groupBlock}>
                          <div
                            className={`${s.row} ${interactive ? s.rowHoverable : ""}`}
                            data-active={st.active || expanded ? "" : undefined}
                            style={{ opacity: st.shown, transform: `translateY(${(1 - st.shown) * 0.6}em)` }}
                          >
                            {interactive ? (
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={r.check === "on" ? true : r.check === "mixed" ? "mixed" : false}
                                aria-label={`Select ${r.name}`}
                                onClick={() => handleToggleGroup(r.name)}
                                className={`${s.check} ${s.checkBtn} ${r.check !== "off" ? s.checkOn : ""}`}
                              >
                                {r.check === "on" && <Check aria-hidden="true" />}
                                {r.check === "mixed" && <Minus aria-hidden="true" />}
                              </button>
                            ) : (
                              <span className={`${s.check} ${r.check !== "off" ? s.checkOn : ""}`}>
                                {r.check === "on" && <Check />}
                                {r.check === "mixed" && <Minus />}
                              </span>
                            )}

                            {interactive ? (
                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() => handleToggleExpand(r.name)}
                                className={s.rowTrigger}
                              >
                                <span className={s.rowText}>
                                  <span className={s.rowName}>{r.name}</span>
                                  <span className={s.rowSub}>
                                    {r.picked} of {r.total} selected · {r.blurb}
                                  </span>
                                </span>
                                <span className={s.rowRight}>
                                  {st.done ? (
                                    <span className={s.cleaned}>
                                      <Check aria-hidden="true" /> Cleaned
                                    </span>
                                  ) : (
                                    <span className={s.rowSize}>{formatBytes(st.size)}</span>
                                  )}
                                  <span className={s.mini}>
                                    <i style={{ transform: `scaleX(${clamp(st.size / maxRow)})` }} />
                                  </span>
                                  <ChevronRight className={`${s.chev} ${expanded ? s.chevOpen : ""}`} aria-hidden="true" />
                                </span>
                              </button>
                            ) : (
                              <>
                                <span className={s.rowText}>
                                  <span className={s.rowName}>{r.name}</span>
                                  <span className={s.rowSub}>
                                    {r.picked} of {r.total} selected · {r.blurb}
                                  </span>
                                </span>
                                <span className={s.rowRight}>
                                  {st.done ? (
                                    <span className={s.cleaned}>
                                      <Check /> Cleaned
                                    </span>
                                  ) : (
                                    <span className={s.rowSize}>{formatBytes(st.size)}</span>
                                  )}
                                  <span className={s.mini}>
                                    <i style={{ transform: `scaleX(${clamp(st.size / maxRow)})` }} />
                                  </span>
                                  <ChevronRight className={s.chev} />
                                </span>
                              </>
                            )}
                          </div>

                          {expanded && (
                            <div className={s.subList}>
                              {r.items.map((item) => {
                                const on = Boolean(selection[item.id]);
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    role="checkbox"
                                    aria-checked={on}
                                    onClick={() => handleToggleSubItem(item.id)}
                                    className={s.subRow}
                                  >
                                    <span className={`${s.check} ${on ? s.checkOn : ""}`} aria-hidden="true">
                                      {on && <Check />}
                                    </span>
                                    <span className={s.subDot} style={{ background: DOT_VAR[item.level] }} aria-hidden="true" />
                                    <span className={s.subInfo}>
                                      <span className={s.subName}>{item.name}</span>
                                      <span className={s.subDesc}>{item.blurb}</span>
                                    </span>
                                    <span className={s.subSize}>{formatBytes(item.size)}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {(!isLive || activeTab === "Clean") && (
            <div
              className={s.toast}
              style={{
                opacity: f.toast,
                transform: `translateY(${(1 - f.toast) * 0.8}em)`,
                pointerEvents: f.toast > 0.5 ? "auto" : "none",
              }}
              aria-hidden={f.toast <= 0.1}
            >
              <span className={s.ok} aria-hidden="true">
                <Check />
              </span>
              Freed {formatBytes(isLive ? lastFreed : f.ready)}
              {interactive ? (
                <button
                  type="button"
                  className={s.toastLink}
                  onClick={() => {
                    setCleanDetailsOpen((v) => !v);
                    setToastOpen(false);
                  }}
                >
                  Details
                </button>
              ) : (
                <span className={s.toastLink}>Details</span>
              )}
            </div>
          )}

          <svg
            className={s.cursor}
            viewBox="0 0 24 24"
            aria-hidden="true"
            style={{
              transform: `translate(${cx}em, ${cy}em) scale(${f.cursor.down ? 0.86 : 1})`,
              opacity: isLive ? 0 : f.cursor.opacity,
            }}
          >
            <path d="M4 2.5 19.5 13l-6.8 1.3 3.9 7.2-2.6 1.4-3.9-7.3L5 20.5Z" />
          </svg>
        </div>
      </div>
    </div>
  );
}

/** The window re-renders only when its moment (or its data) actually changes. */
export const AppWindow = memo(Window);
