# Cinejoy Desktop

An unofficial desktop app for [cinejoy.pk](https://cinejoy.pk/) with ad and popup blocking built in.

This project is not affiliated with Cinejoy. It is a small browser window dedicated to one site; it hosts and downloads nothing.

## Features

- **Ad blocking**: network and cosmetic filtering using EasyList-style lists via [Ghostery's adblocker](https://github.com/ghostery/adblocker). Lists refresh every 3 days and are cached for offline starts.
- **Popup and redirect guard**: new windows and off-site redirects are dropped, so a click never opens an ad tab.
- **Live counter**: the shield in the toolbar shows how many requests were blocked. Click it to turn blocking off or on.
- **Native feel**: slim dark toolbar, back / forward / reload / home, fullscreen video, remembered window size.
- **Private by default**: notification and other permission prompts are refused. Only fullscreen is allowed.

## Install

Download the latest build from [Releases](https://github.com/voidedlegacy/cinejoy-desktop/releases):

| Platform | File |
| --- | --- |
| macOS (Apple Silicon) | `Cinejoy-Desktop-…-mac-arm64.dmg` |
| macOS (Intel) | `Cinejoy-Desktop-…-mac-x64.dmg` |
| Windows | `Cinejoy-Desktop-…-win-x64.exe` |
| Linux | `Cinejoy-Desktop-…-linux-x86_64.AppImage` |

The builds are not code signed. On macOS, if the app is reported as damaged or unverified, run:

```sh
xattr -cr "/Applications/Cinejoy Desktop.app"
```

On Windows, choose **More info → Run anyway** on the SmartScreen prompt.

## Shortcuts

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Back / Forward | `⌘[` / `⌘]` | `Alt+←` / `Alt+→` |
| Reload | `⌘R` | `Ctrl+R` |
| Home | `⌘⇧H` | `Ctrl+Shift+H` |
| Toggle ad block | `⌘⇧B` | `Ctrl+Shift+B` |

## Develop

```sh
npm install
npm start        # run the app
npm run pack     # build an unpacked app into dist/
npm run dist     # build installers for this platform
npm run icon     # regenerate build/icon.png
```

Layout:

- `src/main.js`: window, ad-block engine, menu.
- `src/policy.js`: which popups and navigations are allowed. Add login providers to `TRUSTED_HOSTS` here.
- `src/chrome/`: the toolbar UI and the offline page.

Pushing a tag like `v1.0.1` builds all platforms in GitHub Actions and publishes a release.

## License

MIT
