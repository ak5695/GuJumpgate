---
name: run-desktop
description: Build, run, and drive the 京麦选品工具 Electron desktop app. Use when asked to start the desktop app, take a screenshot of it, build it, or interact with its UI.
---

京麦选品工具 is an Electron desktop app built with electron-vite + React + Tailwind.
For agent/automated use, drive it via the Playwright REPL at `.claude/skills/run-desktop/driver.mjs`
under xvfb. All paths are relative to `desktop-app/`.

## Prerequisites

```bash
apt-get install -y xvfb libgtk-3-0 libxss1 libxkbcommon0 libatk-bridge2.0-0 libcups2 libdrm2 libnss3 libgbm1 libasound2t64
```

## Build

```bash
cd desktop-app
npm install
# Rebuild better-sqlite3 native module for Electron's Node ABI:
ELECTRON_VERSION=$(node -e "console.log(require('./node_modules/electron/package.json').version)")
npm rebuild better-sqlite3 --runtime=electron --target=$ELECTRON_VERSION --dist-url=https://electronjs.org/headers
npx electron-vite build
```

## Run (agent path)

```bash
cd desktop-app
xvfb-run -a -s '-screen 0 1280x800x24' node .claude/skills/run-desktop/driver.mjs
```

Wrap in tmux for agent use:

```bash
tmux new-session -d -s app -x 220 -y 60
tmux send-keys -t app 'cd /home/user/GuJumpgate/desktop-app && xvfb-run -a -s '"'"'-screen 0 1280x800x24'"'"' node .claude/skills/run-desktop/driver.mjs' Enter
timeout 15 bash -c 'until tmux capture-pane -t app -p | grep -q "driver>"; do sleep 0.5; done'
tmux send-keys -t app 'launch' Enter
timeout 40 bash -c 'until tmux capture-pane -t app -p | grep -q "launched\|ERROR"; do sleep 1; done'
tmux send-keys -t app 'ss landing' Enter
timeout 10 bash -c 'until tmux capture-pane -t app -p | grep -q "screenshot:"; do sleep 0.5; done'
tmux capture-pane -t app -p
```

Screenshots land in `/tmp/shots/` (override: `SCREENSHOT_DIR`).

### Commands

| command | what it does |
|---|---|
| `launch` | launch the app, wait for first window |
| `ss [name]` | screenshot → `/tmp/shots/<name>.png` |
| `click <css-sel>` | click element via DOM (bypasses coordinate issues) |
| `click-text <text>` | click button/link containing text |
| `wait <css-sel>` | wait for element, 10s timeout |
| `eval <js>` | evaluate JS in page, print JSON |
| `text [css-sel]` | print innerText of element (or whole body) |
| `windows` | list all windows + webContents |
| `quit` | close app, exit driver |

### Navigate to pages

Nav uses hash routes. Click sidebar links directly:

```
eval (document.querySelector("a[href='#/dashboard']")).click()  # 概览
eval (document.querySelector("a[href='#/products']")).click()   # 找品
eval (document.querySelector("a[href='#/suppliers']")).click()  # 供应商
eval (document.querySelector("a[href='#/pricing']")).click()    # 加价模板
eval (document.querySelector("a[href='#/stores']")).click()     # 店铺铺货
eval (document.querySelector("a[href='#/messages']")).click()   # 沟通记录
eval (document.querySelector("a[href='#/settings']")).click()   # 设置
```

## Gotchas

- **`better-sqlite3` ABI mismatch**: compiled for system Node but Electron uses different version → `npm rebuild better-sqlite3 --runtime=electron --target=<VERSION>` before first run
- **`package.json` main field**: must be `out/main/main.js` (electron-vite names it after the source file, not `index.js`)
- **preload path**: `main.ts` must reference `../preload/preload.js` (matches electron-vite output) not `index.js`
- **Sidebar click-text fails**: nav links contain emoji + newlines; use hash-href `eval` clicks instead
- **`file://` + `crossorigin` + CSP**: React bundle loads fine despite `type="module" crossorigin`; the app renders once preload path is correct
- **dbus errors**: harmless `bus.cc(407)` messages in stderr; app runs fine without dbus

## Troubleshooting

- **Launch timeout**: check that `npm rebuild better-sqlite3` was run for Electron target
- **`#root` empty after launch**: check preload path in `electron/main.ts` — should be `../preload/preload.js`
- **Missing X server**: forgot `xvfb-run`; or stale lock → `rm -f /tmp/.X*-lock; pkill Xvfb`
