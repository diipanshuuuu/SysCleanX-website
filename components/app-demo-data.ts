export const GB = 1024 ** 3;
export const MB = 1024 ** 2;

export type SafetyTier = "safe" | "recommended" | "expert";
export type CleanPreset = "safe" | "recommended" | "custom";
export type WindowTab = "Clean" | "Apps" | "Startup" | "Services" | "Debloat" | "Tools" | "Settings";
export type AccentSwatch = "monochrome" | "silver" | "teal" | "emerald" | "amber";

export type CleanSubItem = {
  id: string;
  name: string;
  blurb: string;
  level: SafetyTier;
  count: number;
  size: number;
  defaultOn: boolean;
  customOn?: boolean;
};

/**
 * Curated per-category items matching `data/targets.json` counts and the v2.1 Clean
 * baseline:
 * - Safe: 30 of 81 selected · 4.7 GB
 * - Recommended: 42 of 81 selected · 6.6 GB (exact match with hero baseline)
 * - Custom: 50 of 81 selected · 8.2 GB (adds Developer caches + GPU shader cache)
 */
export const CLEAN_ITEMS: Record<string, readonly CleanSubItem[]> = {
  System: [
    {
      id: "sys-temp",
      name: "User & Windows temporary files",
      blurb: "Temp folders older than 24 hours across accounts",
      level: "safe",
      count: 2,
      size: 420 * MB,
      defaultOn: true,
    },
    {
      id: "sys-recycle",
      name: "Recycle Bin, WER & Delivery Optimization",
      blurb: "Empties Recycle Bin, error queues & shared update cache",
      level: "safe",
      count: 3,
      size: 450 * MB,
      defaultOn: true,
    },
    {
      id: "sys-wu",
      name: "Windows Update & upgrade leftovers",
      blurb: "Already-installed update downloads & feature setup files",
      level: "recommended",
      count: 3,
      size: 620 * MB,
      defaultOn: true,
    },
    {
      id: "sys-logs",
      name: "GPU installers, dumps, logs & thumbnails",
      blurb: "NVIDIA/AMD setup files, crash dumps & Explorer cache",
      level: "recommended",
      count: 4,
      size: 353 * MB,
      defaultOn: true,
    },
    {
      id: "sys-shader",
      name: "DirectX & GPU shader caches",
      blurb: "Rebuilt automatically when games launch",
      level: "recommended",
      count: 1,
      size: 103 * MB,
      defaultOn: false,
      customOn: true,
    },
  ],
  Browsers: [
    {
      id: "br-chrome",
      name: "Google Chrome",
      blurb: "Cache, code cache & GPU caches for every profile",
      level: "safe",
      count: 1,
      size: 980 * MB,
      defaultOn: true,
    },
    {
      id: "br-edge",
      name: "Microsoft Edge",
      blurb: "Cache, code cache & GPU caches for every profile",
      level: "safe",
      count: 1,
      size: 560 * MB,
      defaultOn: true,
    },
    {
      id: "br-firefox",
      name: "Mozilla Firefox",
      blurb: "Profile cache, startup cache & crash reports",
      level: "safe",
      count: 1,
      size: 410 * MB,
      defaultOn: true,
    },
    {
      id: "br-others",
      name: "Brave, Vivaldi, Opera & 8 others",
      blurb: "Chromium profiles, LibreWolf, Waterfox & WinINet cache",
      level: "safe",
      count: 11,
      size: 405 * MB,
      defaultOn: true,
    },
  ],
  Applications: [
    {
      id: "app-discord",
      name: "Discord",
      blurb: "App cache, code cache and GPU cache",
      level: "safe",
      count: 1,
      size: 380 * MB,
      defaultOn: true,
    },
    {
      id: "app-launchers",
      name: "Steam, Epic & Battle.net",
      blurb: "Web caches and crash dumps — games untouched",
      level: "safe",
      count: 3,
      size: 640 * MB,
      defaultOn: true,
    },
    {
      id: "app-work",
      name: "VS Code, Teams, Slack & 3 others",
      blurb: "Old compiled data, logs, Zoom & Java cache",
      level: "safe",
      count: 6,
      size: 468 * MB,
      defaultOn: true,
    },
    {
      id: "app-media",
      name: "Spotify & Adobe media cache",
      blurb: "Streaming & media cache rebuilt on open",
      level: "recommended",
      count: 2,
      size: 560 * MB,
      defaultOn: true,
    },
  ],
  Developer: [
    {
      id: "dev-js",
      name: "npm & Yarn caches",
      blurb: "Downloaded JS package tarballs",
      level: "recommended",
      count: 2,
      size: 490 * MB,
      defaultOn: false,
      customOn: true,
    },
    {
      id: "dev-py-net",
      name: "pip & NuGet HTTP caches",
      blurb: "Python wheels and .NET package caches",
      level: "recommended",
      count: 2,
      size: 310 * MB,
      defaultOn: false,
      customOn: true,
    },
    {
      id: "dev-build",
      name: "Gradle & Go build caches",
      blurb: "Rebuilt automatically on next compile",
      level: "recommended",
      count: 2,
      size: 426 * MB,
      defaultOn: false,
      customOn: true,
    },
    {
      id: "dev-cargo",
      name: "Cargo registry cache",
      blurb: "Downloaded crate archives (sources kept)",
      level: "recommended",
      count: 1,
      size: 310 * MB,
      defaultOn: false,
      customOn: true,
    },
  ],
  "Deep Clean": [
    {
      id: "deep-crash",
      name: "App crash reports",
      blurb: "Crash dumps left behind by closed apps",
      level: "safe",
      count: 1,
      size: 120 * MB,
      defaultOn: true,
    },
    {
      id: "deep-caches",
      name: "Other app caches (auto-detected)",
      blurb: "Chromium, Electron & WebView2 caches under AppData",
      level: "recommended",
      count: 1,
      size: 240 * MB,
      defaultOn: true,
    },
    {
      id: "deep-temp-logs",
      name: "Stray temp & old log files",
      blurb: "*.tmp older than 7d & logs untouched 14d",
      level: "recommended",
      count: 2,
      size: 152 * MB,
      defaultOn: true,
    },
    {
      id: "deep-empty",
      name: "Empty folders",
      blurb: "Empty AppData folders untouched for 30 days",
      level: "expert",
      count: 1,
      size: 128 * MB,
      defaultOn: false,
    },
  ],
};

export function presetSelection(preset: CleanPreset): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const items of Object.values(CLEAN_ITEMS)) {
    for (const item of items) {
      if (preset === "safe") map[item.id] = item.level === "safe";
      else if (preset === "recommended") map[item.id] = item.defaultOn;
      else map[item.id] = item.defaultOn || Boolean(item.customOn);
    }
  }
  return map;
}

export function detectPreset(selection: Record<string, boolean>): CleanPreset {
  let matchesSafe = true;
  let matchesRec = true;
  for (const items of Object.values(CLEAN_ITEMS)) {
    for (const item of items) {
      const on = Boolean(selection[item.id]);
      if (on !== (item.level === "safe")) matchesSafe = false;
      if (on !== item.defaultOn) matchesRec = false;
    }
  }
  if (matchesSafe) return "safe";
  if (matchesRec) return "recommended";
  return "custom";
}

export const APPS_LIST = [
  { id: "discord", name: "Discord", publisher: "Discord Inc.", version: "1.0.9163", size: 362 * MB, leftovers: 146 * MB },
  { id: "chrome", name: "Google Chrome", publisher: "Google LLC", version: "130.0.6723", size: 582 * MB, leftovers: 194 * MB },
  { id: "vscode", name: "Visual Studio Code", publisher: "Microsoft Corporation", version: "1.95.1", size: 391 * MB, leftovers: 112 * MB },
  { id: "steam", name: "Steam", publisher: "Valve Corporation", version: "2.10.91.91", size: 782 * MB, leftovers: 218 * MB },
  { id: "spotify", name: "Spotify", publisher: "Spotify AB", version: "1.2.50.335", size: 277 * MB, leftovers: 98 * MB },
  { id: "7zip", name: "7-Zip 24.08 (x64)", publisher: "Igor Pavlov", version: "24.08", size: 5.5 * MB, leftovers: 1.2 * MB },
  { id: "vlc", name: "VLC media player", publisher: "VideoLAN", version: "3.0.21", size: 153 * MB, leftovers: 18 * MB },
] as const;

export const STARTUP_ITEMS = [
  { name: "Discord", where: "Your account", command: "\"C:\\Users\\demo\\AppData\\Local\\Discord\\Update.exe\"", final: true, missing: false },
  { name: "Steam", where: "Your account", command: "\"C:\\Program Files (x86)\\Steam\\steam.exe\" -silent", final: false, missing: false },
  { name: "Spotify", where: "Startup folder", command: "\"C:\\Users\\demo\\AppData\\Roaming\\Spotify\\Spotify.exe\"", final: true, missing: false },
  { name: "Microsoft Teams", where: "Your account", command: "\"C:\\Users\\demo\\AppData\\Local\\Microsoft\\Teams\\Update.exe\"", final: false, missing: false },
  { name: "OldUpdater", where: "All users", command: "\"C:\\Program Files\\Gone\\updater.exe\" --background", final: false, missing: true },
] as const;

export const SERVICE_GROUPS = [
  { id: "telemetry", name: "Telemetry & Diagnostics", detail: "5 services · usage & crash uploads", services: 5, ram: 71, target: "Disabled", tier: "safe" as const },
  { id: "xbox", name: "Xbox & Gaming Services", detail: "3 services · background auth & saves", services: 3, ram: 32, target: "Manual", tier: "recommended" as const },
  { id: "sync", name: "Apps & Cross-Device Sync", detail: "2 services · offline maps & sync host", services: 2, ram: 24, target: "Disabled", tier: "recommended" as const },
] as const;

export const SERVICE_CATALOG = [
  { name: "DiagTrack", desc: "Connected User Experiences and Telemetry", status: "Running", target: "Disabled", ram: "42 MB", locked: false },
  { name: "XblAuthManager", desc: "Xbox Live Auth Manager", status: "Running", target: "Manual", ram: "18 MB", locked: false },
  { name: "MapsBroker", desc: "Downloaded Maps Manager", status: "Running", target: "Disabled", ram: "14 MB", locked: false },
  { name: "WinDefend", desc: "Microsoft Defender Antivirus Service", status: "Running", target: "Protected", ram: "94 MB", locked: true },
  { name: "wuauserv", desc: "Windows Update", status: "Running", target: "Protected", ram: "28 MB", locked: true },
] as const;

export const DEBLOAT_ITEMS = [
  {
    id: "copilot",
    name: "Disable Windows Copilot",
    kind: "AI tweak" as const,
    preset: true,
    extreme: true,
    command: "reg add HKCU\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot /v TurnOffWindowsCopilot /t REG_DWORD /d 1 /f",
  },
  {
    id: "recall",
    name: "Disable Windows Recall snapshots",
    kind: "AI tweak" as const,
    preset: true,
    extreme: true,
    command: "reg add HKCU\\Software\\Policies\\Microsoft\\Windows\\WindowsAI /v DisableAIDataAnalysis /t REG_DWORD /d 1 /f",
  },
  {
    id: "telemetry",
    name: "Set diagnostic telemetry to minimum",
    kind: "Privacy" as const,
    preset: true,
    extreme: true,
    command: "reg add HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection /v AllowTelemetry /t REG_DWORD /d 0 /f",
  },
  {
    id: "store-apps",
    name: "Candy Crush Saga & Clipchamp",
    kind: "Store apps" as const,
    preset: true,
    extreme: true,
    command: "Get-AppxPackage *Clipchamp* | Remove-AppxPackage",
  },
  {
    id: "bing",
    name: "Disable Bing web search in Start",
    kind: "Privacy" as const,
    preset: false,
    extreme: true,
    command: "reg add HKCU\\Software\\Policies\\Microsoft\\Windows\\Explorer /v DisableSearchBoxSuggestions /t REG_DWORD /d 1 /f",
  },
] as const;

export const BROKEN_ITEMS = [
  { name: "Photoshop CS6", what: "Shortcut to a missing program" },
  { name: "OldUpdater", what: "Starts a program that's gone" },
  { name: "Some Tool 1.2", what: "Uninstaller no longer exists" },
] as const;

export const DISK_DRIVES = {
  "C:": {
    total: 451 * GB,
    files: 968_003,
    folders: [
      { name: "Users", size: 212 * GB, pct: 100 },
      { name: "Games", size: 148 * GB, pct: 70 },
      { name: "Windows", size: 31 * GB, pct: 15 },
      { name: "Program Files", size: 27 * GB, pct: 13 },
    ],
    largest: { name: "hiberfil.sys", size: 12.8 * GB },
  },
  "D:": {
    total: 893 * GB,
    files: 412_356,
    folders: [
      { name: "Games", size: 610 * GB, pct: 100 },
      { name: "Videos", size: 166 * GB, pct: 27 },
      { name: "Backups", size: 96 * GB, pct: 16 },
      { name: "Music", size: 21 * GB, pct: 3.5 },
    ],
    largest: { name: "Backup 2026-10.zip", size: 64 * GB },
  },
} as const;

export const DUPLICATE_GROUPS = [
  { name: "Project final.mp4", size: 1.2 * GB, copies: [{ where: "Videos", date: "Sep 22" }, { where: "Downloads", date: "Oct 20" }] },
  { name: "setup.exe", size: 300 * MB, copies: [{ where: "Downloads", date: "Aug 3" }, { where: "Desktop", date: "Oct 2" }] },
] as const;

export const ACCENT_SWATCHES: readonly { id: AccentSwatch; label: string; dark: string; light: string }[] = [
  { id: "monochrome", label: "Monochrome", dark: "#ededed", light: "#18181b" },
  { id: "silver", label: "Silver", dark: "#c4c4cc", light: "#52525b" },
  { id: "teal", label: "Teal", dark: "#2dd4bf", light: "#0d9488" },
  { id: "emerald", label: "Emerald", dark: "#4cc38a", light: "#15803d" },
  { id: "amber", label: "Amber", dark: "#f09035", light: "#d97706" },
];
