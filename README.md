# BookOS Settings

<div align="center">
  <img src="src/assets/settings.svg" alt="BookOS Settings Logo" width="96" height="96">
  <p><em>Native system settings application for the BookOS desktop environment, tailored for Samsung Galaxy Book laptops running BookOS (Arch-based Linux).</em></p>

  [![Version](https://img.shields.io/badge/version-0.7.0-blue?style=flat-square)](https://github.com/bookos-os/BookOS-Settings/releases)
  [![Platform](https://img.shields.io/badge/platform-Arch%20%7C%20Debian%20%7C%20Ubuntu-1793D1?style=flat-square)](#installation)
  [![Tauri](https://img.shields.io/badge/Tauri-2.0-orange?style=flat-square)](https://tauri.app)
  [![License](https://img.shields.io/badge/license-GPLv3-green?style=flat-square)](LICENSE)
</div>

---

![BookOS Settings](s2.png)

## Overview

**BookOS Settings** is a lightweight, responsive system control center that unifies hardware-level configurations, desktop preferences, and Samsung Galaxy Book system features into a cohesive, elegant interface.

Built with **Tauri 2**, vanilla JavaScript ES modules, and native Rust backend services, it connects directly to Linux subsystems via D-Bus (`zbus`) and sysfs to provide immediate, hardware-aware management without unnecessary overhead.

---

## Features

BookOS Settings organizes configuration into 23 specialized panels:

| Category | Description & Capabilities |
|---|---|
| **Connections** | Wi-Fi management with hidden SSID filtering, Bluetooth pairing and device controls, Ethernet/wired connection details, airplane mode. |
| **Connected Devices** | **Book Share** (seamless local wireless file transfer protocol with Android Quick Share interoperability) and **Galaxy Buds** manager (noise control modes, touch controls, battery levels). |
| **Recovery** | System snapshots management powered by Btrfs and Snapper; create restoration points and perform system rollbacks. |
| **Keyboard** | Key repeat delay and speed, keyboard layout switching (xkb), and system shortcut configuration. |
| **Touchpad & Mouse** | Sensitivity and acceleration tuning, natural scrolling, button reversal, multi-finger gesture options, and shake-to-find cursor helper. |
| **Sound** | Per-application volume mixing, input/output device selector with human-friendly naming («Laptop speakers», «HDMI»), audio profiles, volume key feedback, and system event sounds (lock, unlock, screenshots). |
| **Notifications** | Focus modes (Work, Study, Gaming), automatic gaming detection, Do Not Disturb (DND) scheduling, per-app alert silencing. |
| **Display** | Screen brightness, resolution, refresh rates, display scaling, multi-monitor topology, Variable Refresh Rate (VRR) with EDID capability filtering, and interactive screensavers (DVD bounce, clock, waves). |
| **Battery & Power** | Samsung performance modes (Silent, Normal, High Performance), fan profile control, adaptive charging limiter (80%), USB-C charging behavior, and unified low-power mode. |
| **Lock Screen** | Native clock customization, media playback controls, inactivity timeout, and integrated visual SDDM theme editor. |
| **Desktop** | Dock sizing and positioning, virtual desktop workspace manager, and top bar widget management (reorder/toggle widgets: desktops, privacy, battery, Bluetooth, network, volume, brightness, users, notifications, control center, clock). |
| **Wallpaper** | Official BookOS wallpaper gallery with automatic light/dark pair switching, custom image picker, and palette extraction. |
| **Themes** | BookOS accent selector (10 calibrated hues), automatic accent synchronization extracted from wallpaper colors, and scheduled light/dark theme switching. |
| **Fingerprint & Security** | Biometric enrollment with animated scanner feedback (`fprintd`), password management, and lock screen security policies. |
| **Security & Privacy** | UFW firewall state and rule configuration, camera and microphone application access permissions. |
| **Accounts** | User profile avatar, full name, username, hostname modification, and account security. |
| **Advanced Features** | Dynamic Activities («Dynamic Island»), persistent timer overlays, window animation behaviors, and screenshot settings (delay, include cursor). |
| **Maintenance** | Storage analyzer, cache and trash cleaning, memory diagnostics, hardware checks, and system journal logs viewer. |
| **Applications** | Default application associations for web browser, email, PDF viewer, image viewer, and media player. |
| **General** | Multilingual support (Spanish & English with automatic locale detection and manual switch), date, time, and login autostart manager. |
| **Accessibility** | Visual aids, screen magnifier/zoom, high-contrast themes, animation reduction, and cursor locator. |
| **Software Updates** | Package updates via `paru` / `pacman`, Flatpak application updates, and release channel selection (Stable, Beta, Dev). |
| **About This Laptop** | Hardware inventory (CPU, GPU, RAM, battery health, NVMe drive), kernel release, and BookOS desktop version. |

---

## Architecture & Technology

```
┌────────────────────────────────────────────────────────┐
│                   BookOS Settings UI                   │
│        (Vanilla JS ES Modules + CSS Variables)         │
└───────────────────────────┬────────────────────────────┘
                            │ Tauri IPC (Commands & Events)
┌───────────────────────────▼────────────────────────────┐
│                  Rust Backend (Tauri 2)                │
│             src-tauri/src/ & bookshare/ crate          │
└─────────────┬───────────────────────────┬──────────────┘
              │ zbus (D-Bus)              │ sysfs & systemd
┌─────────────▼──────────────┐ ┌──────────▼──────────────┐
│       D-Bus Services       │ │     Kernel & System     │
│ • org.bookos.Desktop       │ │ • Samsung platform sysfs│
│ • org.bookos.System1       │ │ • udev & power rules    │
│ • org.bookos.BookShare     │ │ • systemd timers/units  │
│ • org.bookos.Assistant     │ │ • PipeWire / BlueZ      │
└────────────────────────────┘ └─────────────────────────┘
```

- **Application Shell:** [Tauri 2](https://tauri.app) with WebKit2GTK 4.1 frontend.
- **Frontend Layer:** Zero-framework vanilla JavaScript with ES modules, dynamic UI component rendering, and custom CSS design system.
- **System Integration:** Asynchronous D-Bus communication using `zbus 4` with live event subscriptions (`OutputsChanged`, `AppearanceChanged`, `StateChanged`).
- **Book Share Engine:** Dedicated Rust microservice (`bookos-bookshare`) handling local discovery (Avahi/mDNS), Bluetooth LE wakeups, Protobuf payloads, and peer-to-peer file transfer.

---

## Getting the Code

Clone the repository with git:

```bash
git clone https://github.com/bookos-os/BookOS-Settings.git
cd BookOS-Settings
```

---

## Prerequisites

### Build Dependencies

Install required build packages on Arch Linux:

```bash
sudo pacman -S --needed \
  rust \
  cargo \
  protobuf \
  webkit2gtk-4.1 \
  gtk3 \
  libsoup3 \
  python \
  upower \
  imagemagick \
  avahi \
  git
```

Verify your environment before compiling:

```bash
rustc --version
cargo --version
protoc --version
```

### Runtime Services

For full functionality, ensure the following core desktop services are available:
- **`bookos-desktop`**: Compositor exposing `org.bookos.Desktop`.
- **`bookos-system`**: Session service exposing `org.bookos.System1` (NetworkManager, BlueZ, PipeWire/WirePlumber integration).
- **`avahi-daemon`**: Required for Book Share network discovery (`sudo systemctl enable --now avahi-daemon`).
- **`bluez`**: Required for Bluetooth discovery and Galaxy Buds controls.

---

## Getting Started (Development & Running)

### Running in Development Mode

To run BookOS Settings locally with hot-reloading:

```bash
# Compile and run via Tauri CLI
cargo tauri dev
```

### Building From Source

To build optimized release binaries:

```bash
# 1. Build the Book Share background service
cargo build --release --manifest-path src-tauri/bookshare/Cargo.toml

# 2. Build the main Settings application
cargo build --release --manifest-path src-tauri/Cargo.toml
```

> [!NOTE]
> If you build using `cargo tauri build`, the `beforeBuildCommand` defined in `src-tauri/tauri.conf.json` automatically compiles `bookshare` before packing the application.

The compiled binaries will be generated at:
- Settings UI: `src-tauri/target/release/bookos-settings`
- Book Share daemon: `src-tauri/bookshare/target/release/bookos-bookshare`

---

## Installation

### Arch Linux (AUR)

```bash
yay -S bookos-settings
```

The AUR package installs the desktop application, Book Share user service, D-Bus service manifests, systemd power units, and hardware udev rules.

### Debian and Ubuntu (APT Repository)

```bash
sudo install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://evelynx08.github.io/BookOS-Settings/KEY.gpg \
    | sudo tee /etc/apt/keyrings/bookos.asc > /dev/null

echo "deb [signed-by=/etc/apt/keyrings/bookos.asc] https://evelynx08.github.io/BookOS-Settings bookworm main" \
    | sudo tee /etc/apt/sources.list.d/bookos.list

sudo apt update
sudo apt install bookos-settings
```

### Standalone Release Packages

Pre-built packages are distributed via [GitHub Releases](https://github.com/bookos-os/BookOS-Settings/releases):

| Distribution | Package Format |
|---|---|
| Arch Linux | `bookos-settings-<version>-x86_64.pkg.tar.zst` |
| Debian / Ubuntu | `bookos-settings_<version>_amd64.deb` |
| Fedora / openSUSE | `bookos-settings-<version>.x86_64.rpm` |

---

## Project Structure

```
BookOS-Settings/
├── src/
│   ├── index.html               # Main application container
│   ├── main.js                  # Application lifecycle, routing, and search
│   ├── style.css                # Interface styles, animations, design tokens
│   ├── tauri-api.js             # Thin IPC abstraction layer for Tauri
│   ├── assets/                  # Icons, illustrations, sound assets
│   └── modules/
│       ├── home.js              # Home page state, cards, and search index
│       ├── i18n.js              # Localization engine (ES/EN)
│       ├── dynamic-color.js     # Accent color extraction & theme integration
│       ├── system-events.js     # Global D-Bus event listeners
│       ├── pages.js             # Core page registry
│       └── pages/               # Individual feature modules
│           ├── _common.js       # Reusable UI controls (toggles, sliders, cards)
│           ├── acerca.js        # Device hardware and OS specifications
│           ├── asistente.js     # Voice assistant configuration
│           ├── bookshare.js     # Book Share file transfer page
│           ├── desktop.js       # Sound, displays, dock, power, themes
│           ├── iconos.js        # Desktop icon preferences
│           ├── mantenimiento.js # Disk cleaner, logs, memory diagnostic
│           ├── recuperacion.js  # Btrfs/Snapper snapshot restoration
│           ├── sddm-editor.js   # SDDM login screen customizer
│           └── wallpaper-previews.js # Wallpaper gallery manager
├── src-tauri/
│   ├── Cargo.toml               # Tauri backend dependencies & profile
│   ├── tauri.conf.json          # Tauri application configuration
│   ├── bookshare/               # Book Share standalone service crate
│   │   ├── Cargo.toml
│   │   ├── proto/               # Protobuf wire format definitions
│   │   ├── sistema/             # systemd & D-Bus service descriptors
│   │   └── src/                 # P2P engine, Avahi mDNS, BLE advertiser
│   ├── extra/                   # Systemd units, udev rules, ACPI scripts
│   └── src/
│       ├── main.rs              # Tauri command handlers & entry point
│       ├── asistente.rs         # D-Bus client for org.bookos.Assistant
│       ├── bookos_desktop.rs    # D-Bus client for org.bookos.Desktop
│       ├── bookshare.rs         # IPC bridge to org.bookos.BookShare
│       ├── buds.rs              # Galaxy Buds BlueZ controller
│       ├── hardware_control.rs  # Samsung Galaxy Book sysfs interface
│       ├── palette.rs           # Wallpaper color palette extractor
│       ├── system_client.rs     # Client for org.bookos.System1
│       ├── system_extras.rs     # System locale, timezone, keyboard layouts
│       ├── system_settings.rs   # Persistent user preferences
│       └── wallpaper_preview.rs # Thumbnail generation & caching
├── tests/                       # Automated Node.js and UI test suites
├── PKGBUILD                     # Arch Linux package build script
└── bookos-settings.install      # Post-install hooks (udev, units reload)
```

---

## Testing

Run the test suites to verify functionality:

```bash
# Rust backend unit and integration tests
cargo test --manifest-path src-tauri/Cargo.toml

# UI, compositor integration, and internationalization tests
node --test tests/compositor-ajustes.mjs
node --test tests/salvapantallas.mjs
node tests/wallpaper-picker.mjs
node tests/wallpaper-previews.mjs
```

### Testing in a Nested Compositor

To run Settings in an isolated nested session without interfering with your active desktop:

```bash
mkdir -p -m700 /tmp/bks-rt
WAYLAND_DISPLAY=$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY XDG_RUNTIME_DIR=/tmp/bks-rt \
  ../bookos-desktop/target/debug/bookos-comp src-tauri/target/release/bookos-settings
```

---

## Bundled System Services

The package installs systemd units for advanced Samsung hardware management:

- **Carga adaptativa**. Con el historial del registrador de batería, aplaza los últimos cinco puntos del límite configurado (80 % por defecto). Reanuda la carga con el tiempo estimado a la potencia que recibe la batería y 15 minutos de margen antes de la hora habitual de desenchufar. Si faltan datos, aplica el límite habitual desde el principio.
  ```bash
  sudo systemctl enable --now bookos-battery-adaptive.timer
  ```
- **Battery Health Logger**:
  ```bash
  sudo systemctl enable --now bookos-battery-logger.timer
  ```
- **Hardware Permissions Service** (enables user-space keyboard backlight and sensor access):
  ```bash
  sudo systemctl enable --now bookos-hw-perms.service
  ```
- **Thermal Management Logger**:
  ```bash
  sudo systemctl enable --now bookos-thermal-logger.service
  ```

---

## Hardware Support

Optimized for Samsung Galaxy Book laptops:
- **Samsung Galaxy Book 5 Pro / 360** (Intel Core Ultra)
- **Samsung Galaxy Book 4 series**
- **Samsung Galaxy Book 3 / 2 series** (supported features vary by kernel sysfs availability)

Desktop appearance, sound, networking, and generic Linux controls are compatible across any modern Arch, Debian, or Ubuntu installation running BookOS.

---

## Contributing

Contributions, bug reports, and suggestions are welcome!

1. Fork the repository and create your feature branch (`git checkout -b feature/amazing-feature`).
2. Commit your changes with descriptive commit messages.
3. Verify tests pass.
4. Submit a Pull Request to `main`.

---

## License

Released under the **GNU General Public License v3.0**. See the [LICENSE](LICENSE) file for details.

Copyright (c) 2026 Jose Reyes (Evelynx08).
