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

## Finding media (`src/video`)

- The page script runs before all page code, so it needs no MutationObserver. It listens for media events in the capture phase on `document` and on each shadow root. Media events do not cross shadow roots.
- It wraps `attachShadow` and `HTMLMediaElement.prototype.play` in a `Proxy`. This finds closed roots, late roots and `new Audio()`. A closed declarative shadow root stays hidden.
- The active media is the last one played or pressed. Muted media that starts by itself does not replace media that is playing. Live streams from `MediaStream` and decorative loops are ignored.
- An event from inside a closed shadow root shows only the host. `focusedElement()` therefore looks through the known roots to find out if the user is typing.

## Settings

- The background stores only what the user chose for a site, and adds the defaults when it reads. A new setting needs no change to stored data.
- The page script owns the live value and sends each change. The background does not echo a save to the sender: an old echo would overwrite a newer value when the user presses a key quickly.
- Reads and writes run in one queue, so a read never misses a save that is waiting.

## Speed (`src/speed`)

- A saved speed of `null` means that the user has no opinion, and then the site controls the speed.
- A `ratechange` that differs from the saved speed has one of three causes:
  1. A pointer or key is down: the change is temporary, for example YouTube's hold for 2x. It is ignored.
  2. The user just used the page, away from the media, and the media did not load, play or seek since: the user chose a speed in the site's menu. It is saved.
  3. Anything else is a reset by the site. It is corrected, at most four times in three seconds, until the user acts or new media loads.
- From the second correction, the page does not see the event. A page that always resets the speed then has nothing to react to.
- macOS sends no `keyup` for a key pressed with Cmd, so keys with a modifier never count as held.
- Shortcuts register before the gesture tracking. A handled shortcut is therefore never seen as a gesture.

## Page safety

- `src/shared/natives.ts` keeps the built-ins that connect the page script to the relay. A page may replace them later. Never lock or change other built-ins, because sites load polyfills.
- The overlay uses the top layer and a constructed stylesheet. A page's content security policy can block a `<style>` element, but not a constructed stylesheet.
- Writing `currentTime` breaks Netflix. If its player is not found, seeking does nothing.

## YouTube audio tracks (checked live on 2026-12-30)

- `#movie_player` has `getAvailableAudioTracks()`, `getAudioTrack()` and `setAudioTrack(track)`.
- `track.getLanguageInfo()` returns `{ id, name, isDefault, isAutoDubbed }`. The ID is a language and a type, for example `en.4` or `ar.3`. Type 4 is the original and type 3 is a dub.
- Before playback settles, `getAudioTrack().id` is `und`. A switch in this state returns `true` but has no effect. Wait for another ID, then switch, then read the track again.
