# Utku Dashboard

A small, glassy desktop dashboard for **macOS** and **Windows**: your apps, to-dos, a focus timer, radio, weather, clock and calendar in one tidy window that floats over your desktop.

<p align="center">
  <img src="docs/screenshot.png" alt="Utku Dashboard on Windows" width="360">
</p>

## Download

Get the newest version from the **[Releases page](https://github.com/keemlanbou/utku-dashboard/releases/latest)**:

| System | File | Size |
|---|---|---|
| macOS (Apple Silicon, macOS 11+) | `Utku-Dashboard-…-mac-apple-silicon.dmg` | about 3 MB |
| Windows 10 / 11 | `Utku-Dashboard-…-windows-setup.exe` | about 1.5 MB |

### Opening it the first time

The app isn't code-signed (that needs a paid developer account), so your computer will ask once:

- **macOS:** if it says the app "can't be opened", go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. If it says the app "is damaged", run this once in Terminal and open it again:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/Utku Dashboard.app"
  ```
- **Windows:** when SmartScreen says "Windows protected your PC", click **More info → Run anyway**.

## Features

Everything is a widget. Right-click an empty spot for the main menu, or right-click a widget for its own options.

- **Apps** – a mini stream deck with 2 to 15 tiles. Put an app, a picture or a web link on a tile; click to open it. Drag a link from your browser onto a tile.
- **To-do list** – up to 10 tasks; tick, edit (double-click), delete and drag to reorder.
- **Focus timer** – type a time or pick a preset (5–30 min). A soft chime and a notification when it's done.
- **Radio** – a handful of internet radio stations, with a volume control that's remembered.
- **Weather** – now and the next 3 days, for your approximate location (no GPS needed).
- **Clock and calendar** – local time for your city and today's date.
- **Profile** – your photo and name (double-click the name to change it).
- **Edit widgets** – drag widgets anywhere in the two-column grid, leave spaces empty, add or remove widgets.
- **Dark and light** themes, real frosted glass (Liquid Glass on macOS 26, Acrylic on Windows).
- **Export / import settings** to move your setup to another computer.
- **Check for updates** from the menu.

## Privacy

No account, no tracking. Everything is stored on your own computer. The app only goes online to:

- look up your approximate city from your internet address ([GeoJS](https://www.geojs.io)),
- get the weather ([Open-Meteo](https://open-meteo.com)),
- play the radio station you pick,
- show website icons on link tiles (Google's icon service),
- check GitHub for a newer version, only when you choose "Check for updates".

## Build it yourself

Built with [Tauri 2](https://tauri.app) (Rust + the system's own web view), which keeps it tiny: about 4.6 MB installed on macOS instead of 288 MB for the old Electron version.

```bash
cd tauri
npm install
npm run tauri dev      # run while developing
npm run tauri build    # make the installer
```

You'll need [Node.js](https://nodejs.org) and [Rust](https://rustup.rs). Windows installers are built automatically by GitHub Actions. More notes for developers are in [`tauri/README.md`](tauri/README.md).

## Credits

Made by **Utku** & **Claude**.
Icons: [Lucide](https://lucide.dev) (ISC licence). Drag and drop: [SortableJS](https://sortablejs.github.io/Sortable/) (MIT licence).

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE.md). Anyone may see, download, use, change and share the code for free, for personal use, study, hobby projects, schools and charities. **Selling it or using it commercially is not allowed** without permission from Utku. Please keep the `Required Notice` line when you share it.
