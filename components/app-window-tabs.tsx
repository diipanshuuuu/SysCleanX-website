"use client";

import { Check, FileWarning, Lock, RotateCcw, Search, Terminal } from "lucide-react";
import { useMemo, useState } from "react";
import {
  ACCENT_SWATCHES,
  APPS_LIST,
  BROKEN_ITEMS,
  DEBLOAT_ITEMS,
  DISK_DRIVES,
  DUPLICATE_GROUPS,
  GB,
  SERVICE_CATALOG,
  SERVICE_GROUPS,
  STARTUP_ITEMS,
  type AccentSwatch,
  type WindowTab,
} from "@/components/app-demo-data";
import { formatBytes, formatCount } from "@/lib/format";
import s from "./app-window.module.css";

export type TabsProps = {
  tab: Exclude<WindowTab, "Clean">;
  restorePoint: boolean;
  onToggleRestorePoint: () => void;
  theme: "dark" | "light";
  onThemeChange: (next: "dark" | "light") => void;
  accent: AccentSwatch;
  onAccentChange: (next: AccentSwatch) => void;
};

function Checkbox({ on }: { on: boolean }) {
  return (
    <span className={`${s.check} ${on ? s.checkOn : ""}`} aria-hidden="true">
      {on && <Check />}
    </span>
  );
}

function Switch({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`${s.toggle} ${checked ? s.toggleOn : ""}`}
    />
  );
}

export default function AppWindowTabs({
  tab,
  restorePoint,
  onToggleRestorePoint,
  theme,
  onThemeChange,
  accent,
  onAccentChange,
}: TabsProps) {
  switch (tab) {
    case "Apps":
      return <AppsView />;
    case "Startup":
      return <StartupView />;
    case "Services":
      return <ServicesView />;
    case "Debloat":
      return <DebloatView restorePoint={restorePoint} onToggleRestorePoint={onToggleRestorePoint} />;
    case "Tools":
      return <ToolsView />;
    case "Settings":
      return (
        <SettingsView
          restorePoint={restorePoint}
          onToggleRestorePoint={onToggleRestorePoint}
          theme={theme}
          onThemeChange={onThemeChange}
          accent={accent}
          onAccentChange={onAccentChange}
        />
      );
  }
}

function AppsView() {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"name" | "size">("name");
  const [selected, setSelected] = useState<Record<string, boolean>>({ discord: true });
  const [removed, setRemoved] = useState<Record<string, boolean>>({});

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = APPS_LIST.filter((a) => !q || a.name.toLowerCase().includes(q) || a.publisher.toLowerCase().includes(q));
    return [...list].sort((a, b) => (sort === "size" ? b.size - a.size : a.name.localeCompare(b.name)));
  }, [query, sort]);

  const picked = APPS_LIST.filter((a) => selected[a.id] && !removed[a.id]);
  const removedCount = Object.values(removed).filter(Boolean).length;
  const pickedBytes = picked.reduce((sum, a) => sum + a.size + a.leftovers, 0);

  const toggle = (id: string) => setSelected((prev) => ({ ...prev, [id]: !prev[id] }));

  const uninstall = () => {
    if (!picked.length) return;
    setRemoved((prev) => {
      const next = { ...prev };
      for (const a of picked) next[a.id] = true;
      return next;
    });
    setSelected((prev) => {
      const next = { ...prev };
      for (const a of picked) next[a.id] = false;
      return next;
    });
  };

  const restoreAll = () => setRemoved({});

  return (
    <>
      <div className={s.head}>
        <div>
          <div className={s.title}>Apps</div>
          <div className={s.subtitle}>Uninstall programs together with leftover folders and registry keys</div>
        </div>
      </div>

      <div className={s.tabToolbar}>
        <label className={s.searchBox}>
          <Search aria-hidden="true" />
          <input
            type="search"
            name="search-programs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search programs"
            aria-label="Search installed programs"
          />
        </label>
        <div className={s.segmented} role="group" aria-label="Sort programs">
          <button type="button" className={`${s.segBtn} ${sort === "name" ? s.segOn : ""}`} aria-pressed={sort === "name"} onClick={() => setSort("name")}>
            Name
          </button>
          <button type="button" className={`${s.segBtn} ${sort === "size" ? s.segOn : ""}`} aria-pressed={sort === "size"} onClick={() => setSort("size")}>
            Size
          </button>
        </div>
        {removedCount > 0 && (
          <button type="button" className={s.rescan} onClick={restoreAll}>
            Undo ({removedCount})
          </button>
        )}
        <button type="button" className={s.cleanBtn} disabled={!picked.length} data-disabled={!picked.length ? "" : undefined} onClick={uninstall}>
          Uninstall{picked.length ? ` (${picked.length})` : ""}
        </button>
      </div>

      <div className={s.listHead}>
        <span>
          {APPS_LIST.length - removedCount} programs · {picked.length ? `${picked.length} selected (${formatBytes(pickedBytes)} incl. leftovers)` : "Leftovers go to Recycle Bin"}
        </span>
      </div>

      <div className={`${s.list} ${s.scrollList}`}>
        {visible.map((app) => {
          const isRemoved = Boolean(removed[app.id]);
          const isPicked = Boolean(selected[app.id]) && !isRemoved;
          return (
            <button
              key={app.id}
              type="button"
              role="checkbox"
              aria-checked={isPicked}
              disabled={isRemoved}
              onClick={() => toggle(app.id)}
              className={`${s.row} ${s.rowInteractive} ${isRemoved ? s.rowMuted : ""}`}
            >
              <Checkbox on={isPicked} />
              <span className={s.rowText}>
                <span className={s.rowName}>{app.name}</span>
                <span className={s.rowSub}>
                  {isRemoved ? "Uninstalled · leftovers sent to Recycle Bin" : `${app.publisher} · v${app.version} · +${formatBytes(app.leftovers)} leftovers`}
                </span>
              </span>
              <span className={s.rowRight}>
                {isRemoved ? (
                  <span className={s.cleaned}>
                    <Check aria-hidden="true" /> Gone
                  </span>
                ) : (
                  <span className={s.rowSize}>{formatBytes(app.size)}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function StartupView() {
  const [enabled, setEnabled] = useState<boolean[]>(() => STARTUP_ITEMS.map((item) => item.final));
  const activeCount = enabled.filter(Boolean).length;

  return (
    <>
      <div className={s.head}>
        <div>
          <div className={s.title}>Startup</div>
          <div className={s.subtitle}>Control what launches with Windows — every change is reversible</div>
        </div>
      </div>

      <div className={s.listHead}>
        <span>
          {activeCount} of {STARTUP_ITEMS.length} start automatically · 1 missing (fix in Tools › Repair)
        </span>
      </div>

      <div className={`${s.list} ${s.scrollList}`}>
        {STARTUP_ITEMS.map((item, i) => (
          <div key={item.name} className={s.row}>
            <Switch
              checked={enabled[i]}
              label={`Start ${item.name} with Windows`}
              onToggle={() => setEnabled((prev) => prev.map((v, j) => (j === i ? !v : v)))}
            />
            <span className={s.rowText}>
              <span className={s.rowNameLine}>
                <span className={`${s.rowName} ${!enabled[i] ? s.rowNameDim : ""}`}>{item.name}</span>
                {item.missing && <span className={s.badgeWarn}>Missing</span>}
              </span>
              <span className={s.rowSub}>{item.command}</span>
            </span>
            <span className={s.rowRight}>
              <span className={s.rowMetaText}>{item.where}</span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function ServicesView() {
  const [mode, setMode] = useState<"optimize" | "all">("optimize");
  const [preset, setPreset] = useState<"safe" | "recommended" | "custom">("recommended");
  const [ticked, setTicked] = useState<boolean[]>(() => SERVICE_GROUPS.map(() => true));
  const [applied, setApplied] = useState<boolean[]>(() => SERVICE_GROUPS.map(() => false));

  const pickPreset = (next: "safe" | "recommended" | "custom") => {
    setPreset(next);
    setApplied(SERVICE_GROUPS.map(() => false));
    if (next === "safe") setTicked(SERVICE_GROUPS.map((g) => g.tier === "safe"));
    else setTicked(SERVICE_GROUPS.map(() => true));
  };

  const toggleGroup = (i: number) => {
    setPreset("custom");
    setTicked((prev) => prev.map((v, j) => (j === i ? !v : v)));
    setApplied((prev) => prev.map((v, j) => (j === i ? false : v)));
  };

  const waitingCount = SERVICE_GROUPS.reduce((sum, g, i) => sum + (ticked[i] && !applied[i] ? g.services : 0), 0);
  const activeRam = SERVICE_GROUPS.reduce((sum, g, i) => sum + (ticked[i] ? g.ram : 0), 0);
  const appliedCount = applied.filter(Boolean).length;

  const optimize = () => setApplied(ticked.slice());
  const rollback = () => {
    setApplied(SERVICE_GROUPS.map(() => false));
    setTicked(SERVICE_GROUPS.map(() => true));
    setPreset("recommended");
  };

  return (
    <>
      <div className={s.head}>
        <div>
          <div className={s.title}>Services</div>
          <div className={s.subtitle}>Pause unnecessary Windows background services — automatic backup before changes</div>
        </div>
        <div className={s.segmented} role="tablist" aria-label="Services view">
          <button type="button" role="tab" aria-selected={mode === "optimize"} className={`${s.segBtn} ${mode === "optimize" ? s.segOn : ""}`} onClick={() => setMode("optimize")}>
            Optimize
          </button>
          <button type="button" role="tab" aria-selected={mode === "all"} className={`${s.segBtn} ${mode === "all" ? s.segOn : ""}`} onClick={() => setMode("all")}>
            All services
          </button>
        </div>
      </div>

      {mode === "optimize" ? (
        <>
          <div className={s.summary}>
            <div className={s.sumTop}>
              <div>
                <div className={s.big}>
                  <span className={s.bigNum}>{waitingCount || (appliedCount ? SERVICE_GROUPS.reduce((a, g, i) => a + (applied[i] ? g.services : 0), 0) : 0)} services</span>
                  <span className={s.bigLabel}>{waitingCount ? "ready to optimize" : appliedCount ? "paused safely" : "selected"}</span>
                </div>
                <div className={s.statLine}>
                  <span>~{activeRam} MB active RAM · {appliedCount ? "Pre-apply snapshot saved" : "Automatic backup before every change"}</span>
                </div>
              </div>
              <div className={s.actions}>
                <button type="button" className={s.rescan} disabled={!appliedCount} data-disabled={!appliedCount ? "" : undefined} onClick={rollback}>
                  <RotateCcw className={s.inlineIcon} aria-hidden="true" /> Rollback
                </button>
                <button type="button" className={s.cleanBtn} disabled={!waitingCount} data-disabled={!waitingCount ? "" : undefined} onClick={optimize}>
                  Optimize{waitingCount ? ` (${waitingCount})` : ""}
                </button>
              </div>
            </div>
            <div className={s.divider} />
            <div className={s.sumFoot}>
              <div className={s.segmented} role="group" aria-label="Service preset">
                {(["safe", "recommended", "custom"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={preset === p}
                    className={`${s.segBtn} ${preset === p ? s.segOn : ""}`}
                    onClick={() => pickPreset(p)}
                  >
                    {p[0].toUpperCase() + p.slice(1)}
                  </button>
                ))}
              </div>
              <span className={s.lastClean}>38 core &amp; security services hard-locked</span>
            </div>
          </div>

          <div className={`${s.list} ${s.scrollList}`}>
            {SERVICE_GROUPS.map((g, i) => (
              <button
                key={g.id}
                type="button"
                role="checkbox"
                aria-checked={ticked[i]}
                onClick={() => toggleGroup(i)}
                className={`${s.row} ${s.rowInteractive}`}
              >
                <Checkbox on={ticked[i]} />
                <span className={s.rowText}>
                  <span className={s.rowName}>{g.name}</span>
                  <span className={s.rowSub}>{g.detail}</span>
                </span>
                <span className={s.rowRight}>
                  <span className={applied[i] ? s.badgeSafe : ticked[i] ? s.badgeAccent : s.badgeMuted}>
                    {applied[i] ? g.target : `${g.ram} MB`}
                  </span>
                </span>
              </button>
            ))}
            <div className={s.row}>
              <Lock className={s.lockIcon} aria-hidden="true" />
              <span className={s.rowText}>
                <span className={`${s.rowName} ${s.rowNameDim}`}>Microsoft Defender &amp; Windows Update</span>
                <span className={s.rowSub}>Boot, sign-in, firewall and security services stay protected</span>
              </span>
              <span className={s.rowRight}>
                <span className={s.badgeDanger}>Locked</span>
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className={`${s.list} ${s.scrollList}`}>
          {SERVICE_CATALOG.map((svc) => (
            <div key={svc.name} className={s.row}>
              {svc.locked ? <Lock className={s.lockIcon} aria-hidden="true" /> : <span className={s.dotMid} aria-hidden="true" />}
              <span className={s.rowText}>
                <span className={s.rowName}>{svc.name}</span>
                <span className={s.rowSub}>{svc.desc}</span>
              </span>
              <span className={s.rowRight}>
                <span className={s.rowMetaText}>{svc.ram}</span>
                <span className={svc.locked ? s.badgeDanger : s.badgeMuted}>{svc.target}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function DebloatView({ restorePoint, onToggleRestorePoint }: { restorePoint: boolean; onToggleRestorePoint: () => void }) {
  const [filter, setFilter] = useState<"all" | "tweaks" | "apps">("all");
  const [preset, setPreset] = useState<"recommended" | "extreme">("recommended");
  const [ticked, setTicked] = useState<boolean[]>(() => DEBLOAT_ITEMS.map((item) => item.preset));
  const [applied, setApplied] = useState<boolean[]>(() => DEBLOAT_ITEMS.map(() => false));
  const [previewOpen, setPreviewOpen] = useState(false);

  const visible = DEBLOAT_ITEMS.map((item, index) => ({ item, index })).filter(({ item }) => {
    if (filter === "apps") return item.kind === "Store apps";
    if (filter === "tweaks") return item.kind !== "Store apps";
    return true;
  });

  const applyPreset = (next: "recommended" | "extreme") => {
    setPreset(next);
    setTicked(DEBLOAT_ITEMS.map((item) => (next === "extreme" ? item.extreme : item.preset)));
    setApplied(DEBLOAT_ITEMS.map(() => false));
  };

  const waitingIndices = DEBLOAT_ITEMS.map((_, i) => i).filter((i) => ticked[i] && !applied[i]);
  const doneCount = applied.filter(Boolean).length;

  const runSelected = () => setApplied(ticked.slice());
  const revertAll = () => {
    setApplied(DEBLOAT_ITEMS.map(() => false));
    setTicked(DEBLOAT_ITEMS.map((item) => item.preset));
    setPreset("recommended");
  };

  return (
    <>
      <div className={s.head}>
        <div>
          <div className={s.title}>Debloat</div>
          <div className={s.subtitle}>Toggle reversible Windows settings and remove preinstalled Store apps</div>
        </div>
        <div className={s.segmented} role="tablist" aria-label="Debloat filter">
          {(
            [
              ["all", "All"],
              ["tweaks", "Tweaks"],
              ["apps", "Store apps"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={filter === id} className={`${s.segBtn} ${filter === id ? s.segOn : ""}`} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={s.tabToolbar}>
        <div className={s.segmented} role="group" aria-label="Debloat preset">
          <button type="button" aria-pressed={preset === "recommended"} className={`${s.segBtn} ${preset === "recommended" ? s.segOn : ""}`} onClick={() => applyPreset("recommended")}>
            Recommended
          </button>
          <button type="button" aria-pressed={preset === "extreme"} className={`${s.segBtn} ${preset === "extreme" ? s.segOn : ""}`} onClick={() => applyPreset("extreme")}>
            Extreme
          </button>
        </div>
        <span className={s.toolbarSwitch}>
          <Switch checked={restorePoint} label="Create restore point before debloating" onToggle={onToggleRestorePoint} />
          Restore point
        </span>
        <button type="button" className={s.rescan} aria-expanded={previewOpen} onClick={() => setPreviewOpen((v) => !v)}>
          <Terminal className={s.inlineIcon} aria-hidden="true" /> Preview
        </button>
        {doneCount > 0 && (
          <button type="button" className={s.rescan} onClick={revertAll}>
            Revert ({doneCount})
          </button>
        )}
        <button type="button" className={s.cleanBtn} disabled={!waitingIndices.length} data-disabled={!waitingIndices.length ? "" : undefined} onClick={runSelected}>
          Run{waitingIndices.length ? ` (${waitingIndices.length})` : ""}
        </button>
      </div>

      {previewOpen && (
        <div className={s.cmdDrawer}>
          <div className={s.cmdHead}>Dry-run command preview ({waitingIndices.length || doneCount} queued)</div>
          {DEBLOAT_ITEMS.filter((_, i) => ticked[i]).map((item) => (
            <div key={item.id} className={s.cmdLine}>
              {item.command}
            </div>
          ))}
        </div>
      )}

      <div className={`${s.list} ${s.scrollList}`}>
        {visible.map(({ item, index }) => (
          <button
            key={item.id}
            type="button"
            role="checkbox"
            aria-checked={ticked[index]}
            onClick={() => {
              setTicked((prev) => prev.map((v, j) => (j === index ? !v : v)));
              setApplied((prev) => prev.map((v, j) => (j === index ? false : v)));
            }}
            className={`${s.row} ${s.rowInteractive}`}
          >
            <Checkbox on={ticked[index]} />
            <span className={s.rowText}>
              <span className={`${s.rowName} ${applied[index] && item.kind === "Store apps" ? s.strikeDim : ""}`}>{item.name}</span>
              <span className={s.rowSub}>{item.kind === "Store apps" ? "Appx package · reinstallable from Microsoft Store" : "Reversible registry policy · backup saved"}</span>
            </span>
            <span className={s.rowRight}>
              <span className={applied[index] ? s.badgeSafe : s.badgeMuted}>
                {applied[index] ? (item.kind === "Store apps" ? "Removed" : "Active") : item.kind}
              </span>
            </span>
          </button>
        ))}
        <div className={s.row}>
          <Lock className={s.lockIcon} aria-hidden="true" />
          <span className={s.rowText}>
            <span className={`${s.rowName} ${s.rowNameDim}`}>Microsoft Store</span>
            <span className={s.rowSub}>40 protected system packages are never removed</span>
          </span>
          <span className={s.rowRight}>
            <span className={s.badgeMuted}>Protected</span>
          </span>
        </div>
      </div>
    </>
  );
}

function ToolsView() {
  const [sub, setSub] = useState<"repair" | "disk" | "duplicates">("repair");
  const [brokenTicked, setBrokenTicked] = useState<boolean[]>(() => BROKEN_ITEMS.map(() => true));
  const [brokenFixed, setBrokenFixed] = useState<boolean[]>(() => BROKEN_ITEMS.map(() => false));
  const [drive, setDrive] = useState<keyof typeof DISK_DRIVES>("C:");
  const [keep, setKeep] = useState<"newest" | "oldest">("newest");

  const waiting = BROKEN_ITEMS.map((_, i) => i).filter((i) => brokenTicked[i] && !brokenFixed[i]);
  const fixedCount = brokenFixed.filter(Boolean).length;
  const d = DISK_DRIVES[drive];
  const keptIdx = keep === "newest" ? 1 : 0;

  return (
    <>
      <div className={s.head}>
        <div>
          <div className={s.title}>Tools</div>
          <div className={s.subtitle}>Fix broken shortcuts, inspect drive usage and find duplicate files by content</div>
        </div>
        <div className={s.segmented} role="tablist" aria-label="Tools section">
          {(
            [
              ["repair", "Repair"],
              ["disk", "Disk usage"],
              ["duplicates", "Duplicates"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={sub === id} className={`${s.segBtn} ${sub === id ? s.segOn : ""}`} onClick={() => setSub(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {sub === "repair" && (
        <>
          <div className={s.listHead}>
            <span>Broken items &amp; leftovers · registry backed up before deletion</span>
            <div className={s.actions}>
              {fixedCount > 0 && (
                <button
                  type="button"
                  className={s.rescan}
                  onClick={() => {
                    setBrokenFixed(BROKEN_ITEMS.map(() => false));
                    setBrokenTicked(BROKEN_ITEMS.map(() => true));
                  }}
                >
                  Undo
                </button>
              )}
              <button
                type="button"
                className={s.cleanBtn}
                disabled={!waiting.length}
                data-disabled={!waiting.length ? "" : undefined}
                onClick={() => setBrokenFixed(brokenTicked.slice())}
              >
                Fix{waiting.length ? ` (${waiting.length})` : ""}
              </button>
            </div>
          </div>
          <div className={`${s.list} ${s.scrollList}`}>
            {BROKEN_ITEMS.map((item, i) => (
              <button
                key={item.name}
                type="button"
                role="checkbox"
                aria-checked={brokenTicked[i]}
                onClick={() => {
                  setBrokenTicked((prev) => prev.map((v, j) => (j === i ? !v : v)));
                  setBrokenFixed((prev) => prev.map((v, j) => (j === i ? false : v)));
                }}
                className={`${s.row} ${s.rowInteractive}`}
              >
                <Checkbox on={brokenTicked[i]} />
                <span className={s.rowText}>
                  <span className={s.rowName}>{item.name}</span>
                  <span className={s.rowSub}>{item.what}</span>
                </span>
                <span className={s.rowRight}>
                  {brokenFixed[i] ? (
                    <span className={s.cleaned}>
                      <Check aria-hidden="true" /> Fixed
                    </span>
                  ) : (
                    <span className={s.badgeMuted}>Leftover</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {sub === "disk" && (
        <div className={`${s.summary} ${s.scrollList}`}>
          <div className={s.tabToolbar}>
            <div className={s.segmented} role="group" aria-label="Select drive">
              {(Object.keys(DISK_DRIVES) as (keyof typeof DISK_DRIVES)[]).map((k) => (
                <button key={k} type="button" aria-pressed={drive === k} className={`${s.segBtn} ${drive === k ? s.segOn : ""}`} onClick={() => setDrive(k)}>
                  {k}
                </button>
              ))}
            </div>
            <span className={s.rowMetaText}>
              {formatBytes(d.total)} in {formatCount(d.files)} files
            </span>
          </div>
          <div className={s.diskList}>
            {d.folders.map((folder) => (
              <div key={folder.name} className={s.diskFolder}>
                <div className={s.diskRowTop}>
                  <span>{folder.name}</span>
                  <span className={s.rowMetaText}>{formatBytes(folder.size)}</span>
                </div>
                <div className={s.diskBar}>
                  <i style={{ transform: `scaleX(${folder.pct / 100})` }} />
                </div>
              </div>
            ))}
          </div>
          <div className={s.divider} />
          <div className={s.sumFoot}>
            <FileWarning className={s.lockIcon} aria-hidden="true" />
            <span>Largest file: {d.largest.name}</span>
            <span className={s.lastClean}>{formatBytes(d.largest.size)}</span>
          </div>
        </div>
      )}

      {sub === "duplicates" && (
        <>
          <div className={s.listHead}>
            <span>2 duplicate groups · {formatBytes(1.5 * GB)} reclaimable by content hash</span>
            <button type="button" className={s.rescan} onClick={() => setKeep((k) => (k === "newest" ? "oldest" : "newest"))}>
              {keep === "newest" ? "Keep newest" : "Keep oldest"}
            </button>
          </div>
          <div className={`${s.list} ${s.scrollList}`}>
            {DUPLICATE_GROUPS.map((group) =>
              group.copies.map((copy, idx) => {
                const keepThis = idx === keptIdx;
                return (
                  <div key={group.name + copy.where} className={s.row}>
                    <Checkbox on={!keepThis} />
                    <span className={s.rowText}>
                      <span className={s.rowName}>{group.name}</span>
                      <span className={s.rowSub}>
                        {copy.where} · {copy.date}
                      </span>
                    </span>
                    <span className={s.rowRight}>
                      {keepThis ? <span className={s.badgeSafe}>Kept</span> : <span className={s.rowSize}>{formatBytes(group.size)}</span>}
                    </span>
                  </div>
                );
              }),
            )}
          </div>
        </>
      )}
    </>
  );
}

function SettingsView({
  restorePoint,
  onToggleRestorePoint,
  theme,
  onThemeChange,
  accent,
  onAccentChange,
}: {
  restorePoint: boolean;
  onToggleRestorePoint: () => void;
  theme: "dark" | "light";
  onThemeChange: (next: "dark" | "light") => void;
  accent: AccentSwatch;
  onAccentChange: (next: AccentSwatch) => void;
}) {
  const [updateCheck, setUpdateCheck] = useState<"idle" | "checked">("idle");
  const [autoCheck, setAutoCheck] = useState(false);
  const [deleteOnRestart, setDeleteOnRestart] = useState(false);
  const activeSwatch = ACCENT_SWATCHES.find((sw) => sw.id === accent) ?? ACCENT_SWATCHES[0];

  return (
    <>
      <div className={s.head}>
        <div>
          <div className={s.title}>Settings</div>
          <div className={s.subtitle}>Preferences save automatically</div>
        </div>
      </div>

      <div className={`${s.settingsStack} ${s.scrollList}`}>
        <div className={s.settingCard}>
          <div className={s.settingTitle}>Appearance</div>
          <div className={s.settingRow}>
            <div className={s.segmented} role="group" aria-label="App theme">
              <button type="button" aria-pressed={theme === "dark"} className={`${s.segBtn} ${theme === "dark" ? s.segOn : ""}`} onClick={() => onThemeChange("dark")}>
                Dark
              </button>
              <button type="button" aria-pressed={theme === "light"} className={`${s.segBtn} ${theme === "light" ? s.segOn : ""}`} onClick={() => onThemeChange("light")}>
                Light
              </button>
            </div>
            <div className={s.swatchRow} role="group" aria-label="Accent swatch">
              {ACCENT_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  aria-label={`${sw.label} accent`}
                  aria-pressed={accent === sw.id}
                  onClick={() => onAccentChange(sw.id)}
                  className={`${s.swatch} ${accent === sw.id ? s.swatchOn : ""}`}
                  style={{ background: theme === "light" ? sw.light : sw.dark }}
                />
              ))}
              <span className={s.rowMetaText}>{activeSwatch.label}</span>
            </div>
          </div>
        </div>

        <div className={s.settingCard}>
          <div className={s.settingRow}>
            <div>
              <div className={s.settingTitle}>
                Updates <span className={s.badgeMuted}>v2.1.1</span>
              </div>
              <div className={s.rowSub}>
                {updateCheck === "checked" ? "Up to date (2.1.1) · checked GitHub Releases" : "Offline by default — SysCleanX only connects when you check"}
              </div>
            </div>
            <button type="button" className={s.rescan} onClick={() => setUpdateCheck("checked")}>
              {updateCheck === "checked" ? "Up to date" : "Check for updates"}
            </button>
          </div>
          <div className={s.settingToggleRow}>
            <Switch checked={autoCheck} label="Check for updates on app startup" onToggle={() => setAutoCheck((v) => !v)} />
            <span>Check for updates on app startup</span>
          </div>
        </div>

        <div className={s.settingCard}>
          <div className={s.settingTitle}>Cleaning</div>
          <div className={s.settingToggleRow}>
            <Switch checked={restorePoint} label="Create a restore point before cleaning and debloating" onToggle={onToggleRestorePoint} />
            <span>Create a restore point before cleaning and debloating</span>
          </div>
          <div className={s.settingToggleRow}>
            <Switch checked={deleteOnRestart} label="Delete files that are in use at the next restart" onToggle={() => setDeleteOnRestart((v) => !v)} />
            <span>Delete files that are in use at the next restart</span>
          </div>
        </div>
      </div>
    </>
  );
}
