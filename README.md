# Video Toolkit

A Chrome extension for watching video on any site. It is for personal use and is loaded unpacked.

## Install

1. Run `pnpm install` and `pnpm build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose `.output/chrome-mv3`.
4. Turn off other speed, volume and picture-in-picture extensions. Two speed controllers fight each other.

After a new build, click the reload arrow on the extension's card, then reload open pages.

For videos that you open in a normal tab from your disk, open the extension's **Details** and turn on **Allow access to file URLs**. The audio track menu for those tabs also needs **Experimental Web Platform features** in `chrome://flags`. The player page needs neither.

## Features

| Feature | Where | Remembered |
|---|---|---|
| Speed 0.1× to 16× | keys, popup | per site |
| Volume up to 600%, voice boost | popup | per site |
| Audio track | popup, on YouTube, Netflix, JW Player, Video.js, hls.js, Shaka and local files | language, per site |
| Picture-in-picture, A–B loop, frame step, screenshot | keys, popup | no |
| Zoom, fill, mirror, brightness | popup | no, one video |
| Subtitles from an `.srt` file, with timing shift | popup | size and background, per site |
| Player with a queue for files and folders | **Open player** in the popup | position in each file |

The player loads `Film.srt` or `Film.en.srt` for `Film.mkv` by itself when you add them together. Chrome cannot play Dolby or DTS sound. Such files show the reason and are skipped. Subtitles inside an `.mkv` file are not read.

| Key | Action |
|---|---|
| `S` / `D` | slower / faster |
| `R` | normal speed |
| `G` | 1.8× on and off |
| `Z` / `X` | 10 seconds back / forward |
| `P` | picture-in-picture |
| `A` | loop start, loop end, loop off |
| `,` / `.` | previous / next frame |

## Work on it

Read `docs/architecture.md` and `AGENTS.md`. Checks: `pnpm typecheck`, `pnpm check:comments`, `pnpm test`, `pnpm build && pnpm e2e`. `pnpm e2e:live` checks the real sites and can fail when a site changes.
