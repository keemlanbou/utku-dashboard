# Utku Dashboard 2.0

A small glass dashboard for macOS and Windows, built with [Tauri 2](https://tauri.app).
One codebase, two apps. The original Electron version (1.5.0) was removed from the project; it is still in the GitHub history (release tag `v2.0.0`, first commit).

## Size and memory (v2.0.0 vs. Electron 1.5.0)

Measured on the same Mac (Apple Silicon, macOS 27.2), app idle for 45 seconds after launch.

|                         | Electron 1.5.0 | Tauri 2.0.0 | Difference |
|-------------------------|---------------:|------------:|-----------:|
| Installer (.dmg)        | 114 MB         | **2.8 MB**  | 41× smaller |
| Installed app           | 288 MB         | **4.6 MB**  | 63× smaller |
| Memory when idle (all processes) | 147 MB | **78 MB** | about half |
| CPU when idle           | ~0%            | under 1%    | — |
| Windows installer (.exe) | not measured  | **1.5 MB**  | — |

Windows memory is measured during Windows testing.

## Run and build (on the Mac)

```bash
cd tauri
npm install                 # first time only
npm run tauri dev           # run while developing
npm run tauri build -- --bundles app,dmg   # release build → src-tauri/target.noindex/release/bundle/
```

The Windows installer is built by GitHub Actions (see `.github/workflows`).

## Opening the app the first time (it isn't code-signed)

**macOS**
- Built on your own Mac: opens normally.
- Downloaded (e.g. from GitHub): macOS says it "can't be opened" or "is damaged".
  1. Open **System Settings → Privacy & Security**, scroll down, click **Open Anyway** next to Utku Dashboard, confirm with your password.
  2. If it says "damaged" instead, run this once in Terminal, then open it again:
     `xattr -dr com.apple.quarantine "/Applications/Utku Dashboard.app"`

**Windows**
- SmartScreen shows "Windows protected your PC": click **More info → Run anyway**. Only needed once.

## Mac test checklist

- [ ] Opens with real glass (desktop blurred behind), clean rounded corners, active and inactive
- [ ] Window fits its content; drag from any empty spot moves it
- [ ] Right-click empty space → main menu: Add widget, Edit widgets, Dark/Light, Export/Import, Minimize ⌘M, Quit ⌘Q
- [ ] Edit widgets: wiggle, drag to reorder, ⊖ removes, Done; order is remembered after restart
- [ ] Apps: right-click a tile → assign app (real icon), image, link from clipboard, clear, + / −; 2–15 tiles; click launches; middle-click clears
- [ ] Drag a link from Chrome/Safari onto a tile → becomes a link tile
- [ ] To-Do: add (max 10), double-click to edit, tick, ✕ delete, drag to reorder
- [ ] Timer: ▶/⏸, ↺ reset, click the time to type one, right-click for presets; at 00:00 → beep + notification (allow once)
- [ ] Radio: every station plays (equaliser moves), volume bar + mute, volume remembered
- [ ] Weather + Clock show your city; 3-day forecast
- [ ] Light and dark both look right
- [ ] Export settings → file; Import it back (asks first)

## Where things are

| Path | What |
|------|------|
| `src/` | The page: `index.html`, `app.js` (widgets), `bridge.js` (talks to Rust), `styles.css` + `v2.css` (design) |
| `src/vendor/` | SortableJS and the Lucide icons, bundled so the app works offline |
| `src-tauri/src/` | Rust: `main.rs` (commands, each checks its input), `glass.rs`, `icons.rs`, `images.rs`, `notify.rs` |
| `src-tauri/capabilities/main.json` | The only commands the page is allowed to use |
| `src-tauri/tauri.conf.json` | Window, security policy (CSP), bundle settings |

Icons: [Lucide](https://lucide.dev) (ISC licence).
