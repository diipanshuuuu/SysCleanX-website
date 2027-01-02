"use client";

import { Play, RotateCcw } from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AppWindow, type WindowGroup } from "@/components/app-window";
import { openDemo } from "@/components/demo-player";
import { Sky } from "@/components/home/sky";
import { reducedMotion } from "@/components/motion";
import { hasFilm } from "@/lib/site";
import { CHAPTERS, READY, SCENE_SCREENS, SCROLL, advance, chapterAt, chapterOf, restAt } from "./film";
import s from "./scene.module.css";

/** One screen of the story, in pixels: the screen's smallest height (see scene.module.css). */
const screenOf = (section: HTMLElement, stage: HTMLElement) =>
  (section.getBoundingClientRect().height - stage.getBoundingClientRect().height) / (SCENE_SCREENS - 1) || window.innerHeight;

/** Where the opening starts on the page. */
const topOf = (section: HTMLElement) => section.getBoundingClientRect().top + window.scrollY;

/** Scroll distance (in screens) past takeover before handing back to the scroll tour (20% of a beat). */
const HAND_BACK_THRESHOLD = SCROLL.chapter * 0.2;

/** Short settle grace (ms) after takeover so decaying trackpad momentum never cancels a click. */
const TAKEOVER_SETTLE_MS = 250;

type StageMode = "scroll" | "interactive";
type WindowSignal =
  | { type: "time"; time: number }
  | { type: "mode"; mode: StageMode; time?: number; reset?: boolean };

const StaticSky = memo(Sky);

/**
 * Isolates high-frequency `time` ticks and ALL live interactive sandbox state so clicking
 * or scrolling inside the app mockup never re-renders the surrounding Scene or page.
 */
const LiveWindow = memo(function LiveWindow({
  subscribe,
  groups,
  selected,
  total,
  onEnterInteractive,
}: {
  subscribe: (fn: (signal: WindowSignal) => void) => () => void;
  groups: WindowGroup[];
  selected: number;
  total: number;
  onEnterInteractive: () => void;
}) {
  const [time, setTime] = useState<number>(READY);
  const [mode, setMode] = useState<StageMode>("scroll");
  const [resetSeq, setResetSeq] = useState(0);

  useEffect(
    () =>
      subscribe((signal) => {
        if (signal.type === "time") {
          setTime(signal.time);
          return;
        }
        setMode(signal.mode);
        if (signal.time !== undefined) setTime(signal.time);
        if (signal.reset) setResetSeq((n) => n + 1);
      }),
    [subscribe],
  );

  const handleInteract = useCallback(() => {
    setMode("interactive");
    onEnterInteractive();
  }, [onEnterInteractive]);

  return (
    <AppWindow
      groups={groups}
      selected={selected}
      total={total}
      time={time}
      interactive
      mode={mode}
      onInteract={handleInteract}
      resetSeq={resetSeq}
    />
  );
});

/**
 * The opening of the site, as a hybrid scroll-story and live interactive sandbox:
 * scrolling plays the SysCleanX story chapter by chapter while clicking anywhere inside
 * the window immediately hands live control to the visitor with zero scroll-fighting.
 */
export function Scene({ children, groups, selected, total }: { children: ReactNode; groups: WindowGroup[]; selected: number; total: number }) {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [chapter, setChapter] = useState<number>(() => chapterOf(READY));
  const [interactive, setInteractive] = useState(false);
  const [isStill, setIsStill] = useState(false);
  const touched = useRef(false);
  const listenerRef = useRef<((signal: WindowSignal) => void) | null>(null);
  const controllerRef = useRef<{
    enterInteractive: () => void;
    resumeScroll: (targetChapter?: number) => void;
  } | null>(null);

  const subscribe = useCallback((fn: (signal: WindowSignal) => void) => {
    listenerRef.current = fn;
    return () => {
      if (listenerRef.current === fn) listenerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const frame = stage?.querySelector<HTMLElement>("[data-frame]");
    const copy = stage?.querySelector<HTMLElement>("[data-copy]");
    if (!section || !stage || !frame || !copy) return;

    const still = reducedMotion();
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    // On touch devices, cap AppWindow React commits to ~30fps while scroll CSS vars stay 60/120Hz.
    const commitInterval = coarse ? 33 : 0;
    setIsStill(still);

    const intros = stage.querySelectorAll<HTMLElement>("[data-intro]");
    const exits = stage.querySelectorAll<HTMLElement>("[data-exit]");
    const written = new Map<string, string>();
    const put = (key: string, value: string, targets: Iterable<HTMLElement>) => {
      if (written.get(key) === value) return;
      written.set(key, value);
      for (const target of targets) target.style.setProperty(key, value);
    };

    const goal = { intro: 0, exit: 0, chapter: 0 };
    const now = { intro: -1, exit: 0 };
    let mode: StageMode = still ? "interactive" : "scroll";
    let t = READY;
    let lastCommittedChapter = chapterOf(t);
    let lastTimeCommit = 0;
    let arrived = false;
    let visible = true;
    let settled = false;
    let scrollDirty = false;
    let screensNow = 0;
    let takeoverScreens = 0;
    let takeoverChapter = 0;
    let takeoverAt = 0;
    let raf = 0;
    let last = 0;
    let screen = screenOf(section, stage);
    let top = topOf(section);

    const emitTime = (val: number, stamp: number, force = false) => {
      const ch = chapterOf(val);
      if (ch !== lastCommittedChapter) {
        lastCommittedChapter = ch;
        setChapter(ch);
      }
      if (force || !commitInterval || stamp - lastTimeCommit >= commitInterval) {
        lastTimeCommit = stamp;
        listenerRef.current?.({ type: "time", time: val });
      }
    };

    const measure = () => {
      screen = screenOf(section, stage);
      top = topOf(section);
      const start = Math.max(copy.offsetTop + copy.offsetHeight + 40, Math.min(screen * 0.62, screen - 120));
      put("--drop", `${Math.max(0, start - frame.offsetTop).toFixed(1)}px`, [frame]);
    };

    const write = () => {
      put("--intro", now.intro.toFixed(4), intros);
      put("--exit", now.exit.toFixed(4), exits);
      const rest = now.intro > 0.98;
      if (rest !== settled) {
        settled = rest;
        stage.toggleAttribute("data-settled", rest);
      }
    };

    const wake = () => {
      if (!raf && visible) raf = requestAnimationFrame(tick);
    };

    const syncScrollGoal = (stamp: number) => {
      screensNow = Math.max(0, window.scrollY - top) / screen;
      goal.intro = Math.min(1, screensNow / SCROLL.intro);
      const exitFrom = SCENE_SCREENS - 1 - SCROLL.exit;
      goal.exit = Math.min(1, Math.max(0, (screensNow - exitFrom) / SCROLL.exit));
      const scrollChapter = chapterAt(screensNow);

      if (mode === "interactive") {
        // Under prefers-reduced-motion, keep interactive mode active without forced scroll choreography.
        if (!still && stamp - takeoverAt >= TAKEOVER_SETTLE_MS) {
          const delta = Math.abs(screensNow - takeoverScreens);
          const crossedBeat = scrollChapter !== takeoverChapter;
          const exitedTop = takeoverScreens >= SCROLL.intro * 0.7 && screensNow < SCROLL.intro * 0.55;
          const exitedBottom = takeoverScreens <= exitFrom && screensNow > exitFrom + SCROLL.exit * 0.25;
          if (delta >= HAND_BACK_THRESHOLD && (crossedBeat || exitedTop || exitedBottom)) {
            resumeScroll(scrollChapter);
          }
        }
      } else {
        goal.chapter = scrollChapter;
      }
    };

    const enterInteractive = () => {
      if (mode === "interactive") return;
      mode = "interactive";
      screensNow = Math.max(0, window.scrollY - top) / screen;
      takeoverScreens = screensNow;
      takeoverChapter = chapterAt(screensNow);
      takeoverAt = performance.now();
      touched.current = true;
      setInteractive(true);
    };

    const resumeScroll = (targetChapter?: number) => {
      screensNow = Math.max(0, window.scrollY - top) / screen;
      const ch = targetChapter ?? chapterAt(screensNow);
      mode = "scroll";
      goal.chapter = ch;
      t = still ? CHAPTERS[ch].to : CHAPTERS[ch].from;
      lastCommittedChapter = ch;
      setChapter(ch);
      setInteractive(false);
      listenerRef.current?.({ type: "mode", mode: "scroll", time: t, reset: true });
      wake();
    };

    controllerRef.current = { enterInteractive, resumeScroll };

    const tick = (stamp: number) => {
      if (scrollDirty) {
        scrollDirty = false;
        syncScrollGoal(stamp);
      }

      const dt = last ? Math.min(0.05, (stamp - last) / 1000) : 1 / 60;
      last = stamp;
      if (still || now.intro < 0) {
        now.intro = goal.intro;
        now.exit = goal.exit;
      } else {
        now.intro += (goal.intro - now.intro) * (1 - Math.exp(-dt * 9));
        now.exit += (goal.exit - now.exit) * (1 - Math.exp(-dt * 9));
      }

      let storyMoving = false;
      if (mode === "scroll") {
        if (!arrived && goal.intro >= 1) {
          arrived = true;
          if (!still && !touched.current && goal.chapter === 0 && t >= READY) t = 0;
        }
        const end = CHAPTERS[goal.chapter].to;
        const next = still ? end : advance(t, goal.chapter, dt);
        storyMoving = next !== end;
        if (next !== t) {
          t = next;
          emitTime(t, stamp, !storyMoving || next === end);
        }
      }

      const stageMoving = Math.abs(goal.intro - now.intro) > 0.0005 || Math.abs(goal.exit - now.exit) > 0.0005;
      const moving = stageMoving || storyMoving || scrollDirty;
      if (!stageMoving) {
        now.intro = goal.intro;
        now.exit = goal.exit;
      }
      write();
      if (moving && visible) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
        last = 0;
      }
    };

    const onScroll = () => {
      scrollDirty = true;
      wake();
    };

    let wide = window.innerWidth;
    const resize = () => {
      if (window.innerWidth === wide) return;
      wide = window.innerWidth;
      measure();
      scrollDirty = true;
      wake();
    };

    const sight = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      stage.toggleAttribute("data-paused", !visible);
      if (visible) wake();
    });
    sight.observe(stage);

    const grow = new ResizeObserver(() => {
      measure();
      scrollDirty = true;
      wake();
    });
    grow.observe(copy);

    measure();
    // Apply initial scroll position immediately without running the scan loop during first paint.
    screensNow = Math.max(0, window.scrollY - top) / screen;
    goal.intro = Math.min(1, screensNow / SCROLL.intro);
    goal.exit = Math.min(1, Math.max(0, (screensNow - (SCENE_SCREENS - 1 - SCROLL.exit)) / SCROLL.exit));
    goal.chapter = chapterAt(screensNow);
    now.intro = goal.intro;
    now.exit = goal.exit;
    write();

    let startTimer = 0;
    if (still) {
      setInteractive(true);
      listenerRef.current?.({ type: "mode", mode: "interactive", time: READY });
    } else {
      startTimer = window.setTimeout(() => {
        if (mode === "scroll") {
          emitTime(t, performance.now(), true);
          wake();
        }
      }, 120);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resize, { passive: true });
    return () => {
      controllerRef.current = null;
      window.clearTimeout(startTimer);
      grow.disconnect();
      sight.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const onEnterInteractive = useCallback(() => {
    controllerRef.current?.enterInteractive();
  }, []);

  /** Jumps directly to a story beat and hands control back to the scroll tour. */
  const go = useCallback((i: number) => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    if (!section || !stage) return;
    touched.current = true;
    controllerRef.current?.resumeScroll(i);
    window.scrollTo({
      top: topOf(section) + screenOf(section, stage) * restAt(i),
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  }, []);

  const resumeTour = useCallback(() => {
    controllerRef.current?.resumeScroll();
  }, []);

  return (
    <section ref={sectionRef} className={s.scene} style={{ "--screens": SCENE_SCREENS } as CSSProperties} aria-labelledby="hero-title">
      <div ref={stageRef} className={s.stage}>
        <StaticSky className={s.sky} />

        <div className={s.copy} data-intro data-copy>
          {children}
        </div>

        <div className={s.frame} data-intro data-frame>
          <a href="#features" className={s.skip}>
            Skip the demo
          </a>
          <LiveWindow
            subscribe={subscribe}
            groups={groups}
            selected={selected}
            total={total}
            onEnterInteractive={onEnterInteractive}
          />
        </div>

        <div className={s.under} data-intro>
          <div className={s.caption} aria-live="polite">
            {CHAPTERS.map((c, i) => (
              <p key={c.label} data-on={(!interactive && i === chapter) || undefined} aria-hidden={interactive || i !== chapter}>
                <b>{c.title}</b>
                <span>{c.text}</span>
              </p>
            ))}
            <p data-on={interactive || undefined} aria-hidden={!interactive}>
              <b>Try SysCleanX live.</b>
              <span>
                {isStill
                  ? "Click any tab, preset or toggle inside the window to explore."
                  : "Click any tab, preset or toggle — scroll anytime to resume the tour."}
              </span>
            </p>
          </div>
          <nav className={s.steps} aria-label="Chapters of the demo">
            {CHAPTERS.map((c, i) => (
              <button
                key={c.label}
                type="button"
                data-on={(!interactive && i === chapter) || undefined}
                data-past={(interactive ? i <= chapter : i < chapter) || undefined}
                aria-current={!interactive && i === chapter ? "step" : undefined}
                aria-label={`${i + 1}. ${c.label}: ${c.title}`}
                onClick={() => go(i)}
              >
                {c.label}
              </button>
            ))}
            {interactive && !isStill && (
              <button type="button" className={s.resume} onClick={resumeTour}>
                <RotateCcw className="size-3" aria-hidden="true" />
                Resume tour
              </button>
            )}
            <button type="button" className={s.watch} onClick={openDemo}>
              <Play className="size-3.5" aria-hidden="true" />
              {hasFilm() ? "Watch the film" : "Watch it play"}
            </button>
            <a href="#features" className={s.skipInline}>
              Skip demo
            </a>
          </nav>
        </div>

        <span className={s.dusk} aria-hidden="true" data-exit />
      </div>
    </section>
  );
}
