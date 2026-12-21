# Contributing

## Development setup

Downly is a Windows desktop app built with Tauri 2, React, TypeScript, and Rust. Install:

- [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/)
- [Rust](https://www.rust-lang.org/tools/install)
- [Windows prerequisites for Tauri 2](https://v2.tauri.app/start/prerequisites/)

From the repository root, install dependencies and start the desktop app:

```powershell
pnpm install
pnpm tauri dev
```

## Build

```powershell
pnpm build
pnpm tauri build
```

`pnpm build` checks TypeScript and builds the frontend. `pnpm tauri build` packages the Windows application and runs the frontend build as part of the Tauri build.

## Changes

- Keep changes focused and follow the surrounding TypeScript and Rust conventions.
- Run the relevant build command for the code you changed.
- In a pull request, describe the user-visible change and list the checks you ran. Include screenshots for visible UI changes.
