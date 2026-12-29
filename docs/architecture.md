# Architecture

One Chrome extension (Manifest V3, WXT, TypeScript) that controls the video you are watching.

## Where code runs

```
Popup ──► Background ──► Relay (isolated) ──► Page script (page's own world)
             ▲               │                        │
             └── saves ◄─────┴──────── reports ◄──────┘
```

| Part | Folder | Job |
|---|---|---|
| Page script | `src/page`, feature folders | Finds videos and changes them. It runs in the page's world because YouTube, Netflix and web players expose their controls only there. It has no extension access. |
| Relay | `src/relay` | Connects the page script to the background. It holds no video logic. |
| Background | `src/background` | The only writer of saved settings. It knows which frame has the active video in each tab. |
| Popup | `src/popup` | Shows the active video's state and sends commands. |

Files in `src/entrypoints` only connect these parts.

## Contracts

- `src/shared/protocol.ts` is the only definition of messages. Types come from the schemas. Every receiver parses its input, and unknown input throws.
- `src/shared/prefs.ts` is the only definition of saved settings. Settings are stored per site under `site:<hostname>`. The site is the tab's hostname, also for videos inside frames.
- A `Command` asks the active video to do something. A `Snapshot` describes its state. Every command returns a new snapshot.

## Facts that shape the design

- **Private channel.** The page script and the relay both run before any page code. The page script listens first, then the relay sends it a random event name. Chrome runs the two scripts in manifest order, and WXT sorts them by file name, so `page` must stay before `relay`. `e2e/foundation.spec.ts` fails if this order breaks.
- **Focus.** A tab has at most one active video. The background stores its frame ID and tells every frame whether focus is `here`, `elsewhere` or `none`. A frame handles shortcuts itself for `here` and forwards them for `elsewhere`.
- **Startup order.** The relay reports an active video only after the background has registered the frame. Registering the top frame clears the tab's old focus, so the opposite order would lose the report.
- **Removed frames.** A removed frame cannot reliably say goodbye. When a message to the focused frame fails, the background clears the focus.
- **Worker sleep.** Chrome stops the background worker when it is idle. All its state is in `chrome.storage`.

## YouTube audio tracks (checked live on 2026-12-30)

- `#movie_player` has `getAvailableAudioTracks()`, `getAudioTrack()` and `setAudioTrack(track)`.
- `track.getLanguageInfo()` returns `{ id, name, isDefault, isAutoDubbed }`. The ID is a language and a type, for example `en.4` or `ar.3`. Type 4 is the original and type 3 is a dub.
- Before playback settles, `getAudioTrack().id` is `und`. A switch in this state returns `true` but has no effect. Wait for another ID, then switch, then read the track again.
