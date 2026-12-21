<div align="center">
  <img src="src-tauri/icons/icon.png" alt="Downly" width="96" />
  <h1>Downly</h1>
  <p>A Windows desktop app for downloading videos and audio with yt-dlp.</p>
  <p>
    <a href="https://github.com/laot7490/downly/releases"><img src="https://img.shields.io/github/v/release/laot7490/downly?label=release" alt="Latest release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue.svg" alt="GPL-3.0 license" /></a>
    <img src="https://img.shields.io/badge/platform-Windows-0078D4" alt="Windows" />
  </p>
</div>

Downly supports sites handled by [yt-dlp](https://github.com/yt-dlp/yt-dlp). Support and available formats depend on the site.

## Download

Get the latest per-user Windows installer from [GitHub Releases](https://github.com/laot7490/downly/releases). It does not require administrator access. The installer is not code-signed, so Windows SmartScreen may show a warning.

On first launch, Downly downloads and verifies yt-dlp, FFmpeg, ffprobe, and Deno. These tools are stored under `%LOCALAPPDATA%\Downly\bin` and are not bundled with the installer.

## Use Downly

1. Paste a supported link into the queue.
2. Review the available formats and quality, then add the download to the queue.
3. Start the queue and find completed downloads in the folder you selected in Settings.

You can also add multiple links, choose videos from playlists, trim a clip, record a live stream, and use browser or `cookies.txt` cookies when a site requires a signed-in session.

## Features

- Video and audio format selection, download queue, and history
- Playlist selection, clip trimming, and live stream recording
- Configurable download folder and speed limit
- English and Turkish interface with system, light, and dark themes
- Third-party tool status and updates in Settings

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and build commands.
