<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
    <img src="docs/images/logo-light.svg" width="420" alt="Projectionist">
  </picture>
</h1>

**Run every video your way.**

**[Download for Chrome](https://github.com/octalpixel/projectionist/releases/latest/download/projectionist.zip)** · [Install](#install) · [Shortcuts](#shortcuts) · [All releases](https://github.com/octalpixel/projectionist/releases)

One Chrome extension for speed, volume, dubs, subtitles and picture, on almost any site. It also plays the videos on your disk, one after the other.

<p align="center">
  <img src="docs/images/popup.png" width="280" alt="The Projectionist popup on YouTube, with speed, volume, audio track and playback controls">
</p>

You have one extension for speed. Another one for volume. A third for picture-in-picture. The lecture is still too quiet, YouTube picked the wrong dub again, and the `.mkv` you downloaded plays in the wrong language with no way to change it.

Projectionist does all of that from one popup, and it remembers what you chose on each site.

## Who it is for

- **You watch lectures, talks and courses.** Play at 1.8× with one key. Make a quiet speaker clear with voice boost. Loop the hard part.
- **You watch in more than one language.** Pick a dub once, and the next video on that site uses the same language. Add your own subtitles from an `.srt` file and shift them until they fit.
- **You keep videos on your disk.** Drop in a folder. Episodes play in order, with the audio track you want, and each file continues where you stopped.

## Install

It takes about a minute. Projectionist is not in the Chrome Web Store, so you load it yourself.

1. Download **[projectionist.zip](https://github.com/octalpixel/projectionist/releases/latest/download/projectionist.zip)** and unzip it. Keep the folder, because Chrome runs the extension from there.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. Reload the tabs that you already had open.

Turn off other video speed extensions. Two of them on one page fight over the speed.

**To update:** download the new zip, replace the files in the same folder, and click the reload arrow on `chrome://extensions`. It does not update by itself. You need Chrome 123 or later.

## What it does

| | |
|---|---|
| **Speed** | 0.1× to 16×. It stays when a site tries to reset it. |
| **Volume** | Up to 600%, with a limiter against clipping. Voice boost lifts quiet speech more than loud speech. |
| **Audio track** | Switch between dubs and the original. |
| **Subtitles** | Load an `.srt` file, or pick a track inside an `.mkv` in the player. Shift the timing and change the size. |
| **Picture** | Zoom, fill away black bars, mirror, and change the brightness. |
| **Tools** | Picture-in-picture, A–B loop, single frame steps, and screenshots. |
| **Player** | A queue for the files and folders on your disk. |

Speed, volume, audio language and subtitle style are saved for each site. Picture changes last for one video.

## Shortcuts

| Key | Action |
|---|---|
| `S` / `D` | Slower / faster |
| `G` | 1.8× on and off |
| `R` | Back to normal speed |
| `Z` / `X` | Back / forward 10 seconds |
| `A` | Loop: start, end, off |
| `P` | Picture-in-picture |
| `,` / `.` | Previous / next frame |

They work when a page has a video, and never while you type. The switch at the top of the popup turns Projectionist off for a site.

## Play your own files

<img src="docs/images/player.png" alt="The Projectionist player with a video, subtitles, controls and an open queue of three episodes">

Click **Open player** in the popup, then drop in videos or a folder. If `Film.srt` is there too, it loads with `Film.mkv`.

The picture fills the window, and the controls hide while you watch. The queue, audio, subtitles and speed are one click away, also in fullscreen. All shortcuts above work here, and these too:

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `←` / `→` | Back / forward 10 seconds |
| `↑` / `↓` | Volume |
| `F` | Fullscreen |
| `M` | Mute |
| `N` | Next video |

**Subtitles inside an `.mkv`** are in the **Audio and subtitles** menu. Pick a language once, and the next episode uses it too. Subtitles that are stored as pictures, as on Blu-ray and DVD, do not work.

**Video:** what Chrome can play, for example H.264, VP9 or AV1. **Sound:** AAC, MP3, Opus, FLAC, Dolby Digital, Dolby Digital Plus and DTS. Dolby and DTS are played in stereo. A file with only Dolby TrueHD sound does not play yet; the queue shows the reason and goes on.

## Where it works

Speed, volume, picture and subtitles work on most sites with a normal web video. Audio tracks need support for each player:

| Player | Audio tracks |
|---|---|
| YouTube | Tested on the live site |
| hls.js, Shaka and Video.js players | Tested on their public demo pages. Some sites hide their player, and then the menu does not appear. |
| JW Player | Tested on a local page only |
| Netflix | Built, but **not yet tested with a real account** |
| Prime Video, Disney+ | Not supported |

On protected video, such as Netflix, screenshots are not possible.

## Privacy

Projectionist has no account, no analytics and no server. Your settings and your files stay on your computer.

Chrome warns that it can "read and change all your data on all websites". It needs that to find the video on any page that you open. `tabCapture` and `offscreen` are for the whole-tab boost, which you start yourself.

## Questions

**The volume does not change.** Some sites do not let an extension touch their sound. The popup then offers **Boost the whole tab**.

**It does not work on a video that I dragged into Chrome.** Open **Details** on `chrome://extensions` and turn on **Allow access to file URLs**. Or use the player, which does not need it.

**Something is broken on a site.** [Open an issue](https://github.com/octalpixel/projectionist/issues) with the address of the page and what you expected.

## Build it yourself

You need Node 22 and pnpm.

```sh
git clone https://github.com/octalpixel/projectionist.git
cd projectionist
pnpm install
pnpm build
```

Load `.output/chrome-mv3` as in step 3 above. `pnpm zip` makes the download file.

[`docs/architecture.md`](docs/architecture.md) explains how it works and records facts about each player. Run `pnpm typecheck`, `pnpm check:comments`, `pnpm test` and `pnpm e2e` before you send a change. `pnpm e2e` tests the built extension in a real browser.

## License and thanks

Projectionist is free to use, change and share under the [MIT license](LICENSE).

The player reads files with [Mediabunny](https://github.com/Vanilagy/mediabunny) and decodes Dolby and DTS sound with [FFmpeg](https://ffmpeg.org). The licenses of the libraries in the download are in [`THIRD_PARTY_NOTICES.md`](public/THIRD_PARTY_NOTICES.md).
