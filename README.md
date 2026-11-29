# Chrome-Dark-Mode

Dark mode for every website in Chromium browsers, with per-site control and brightness/contrast tuning. It works in Chrome, Brave, Edge and other Chromium-based browsers.

![icon](icon128.png)

> [!WARNING]
> **Made with AI, no warranty.** This extension was written with the help of an AI assistant (Claude by Anthropic). It is provided **"as is", without warranty of any kind**. The author is **not responsible** for any damage, data loss, broken websites, security issues or other problems that come from using it. Review the code yourself and use it at your own risk.

## Features

- **Works on every site.** Light pages turn dark, while photos, videos and canvases keep their real colours.
- **Skips sites that are already dark.** It checks each page's background and leaves dark sites alone, so they don't get flipped to light.
- **Per-site control.** Force dark mode on or off for any site, or reset it to the default.
- **Tuning.** Brightness, contrast and sepia sliders.
- **Applies to open tabs.** Tabs that were open before you installed the extension go dark without a reload.
- **Keyboard shortcuts:**
  - `Alt+Shift+D`: toggle the current site
  - `Alt+Shift+G`: toggle all sites
- **Private.** No tracking and no network requests. Settings are stored only in your browser.

## Install

1. Download or clone this repository:
   ```bash
   git clone https://github.com/eladth/Chrome-Dark-Mode.git
   ```
   Or click **Code → Download ZIP** and unzip it.
2. Open the extensions page: `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the cloned (or unzipped) folder, the one that contains `manifest.json`.

To update, pull the latest changes and click the reload ↻ icon on the extension's card.

## Usage

Click the toolbar icon to open the popup:

| Control | What it does |
| --- | --- |
| Top switch | Turns dark mode on or off for all sites |
| Site switch | Forces dark mode on or off for the current site |
| Reset to default | Clears the per-site setting |
| Brightness / Contrast / Sepia | Fine-tunes the dark theme |
| Skip sites that are already dark | Leaves sites that are already dark alone |

You can change the shortcuts at `chrome://extensions/shortcuts`.

## How it works

The content script runs at `document_start` in every frame. It applies `filter: invert(1) hue-rotate(180deg)` to the `<html>` element, then applies the same filter again to images, videos, iframes and background images, which restores their original colours. To spot sites that are already dark, it samples background colours at a few points on the page.

## Limitations

- Browsers don't let extensions change their own pages (`chrome://`, `brave://`, the new tab page, the Web Store, the built-in PDF viewer).
- To use it on local files, turn on **Allow access to file URLs** in the extension's details.
- Inverting colours works on any site but isn't perfect. Some logos or icons may come out inverted. If a site looks wrong, turn dark mode off for that site.

## Project structure

```
manifest.json      Extension manifest (Manifest V3)
content.js         Applies the dark theme and detects already-dark sites
background.js      Keyboard shortcuts, toolbar badge, applies to open tabs
popup.html/css/js  Toolbar popup UI
icon*.png          Toolbar and store icons
LICENSE            MIT license
```

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Saves your settings |
| `scripting` + all sites | Applies dark mode to pages and to tabs that are already open |

## License

[MIT](LICENSE). See the license for the full no-warranty terms.

## Disclaimer

This project was created with the help of AI. It is provided "as is", without warranty of any kind, express or implied, including but not limited to the warranties of merchantability, fitness for a particular purpose and noninfringement. In no event shall the author be liable for any claim, damages or other liability arising from the use of this software.
