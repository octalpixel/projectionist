# Architecture

One Chrome extension (Manifest V3, WXT, TypeScript) that controls the video you are watching.

## Where code runs

```
Popup ── settings, view ──► Background ──► Relay (isolated) ──► Page script (page's own world)
  │                             ▲              ▲ │                     │
  │                             └── saves ◄────│─┴───── reports ◄──────┘
  └── commands ────────────────────────────────┘
```

| Part | Folder | Job |
|---|---|---|
| Page script | `src/page`, feature folders | Finds videos and changes them. It runs in the page's world because YouTube, Netflix and web players expose their controls only there. It has no extension access. |
| Relay | `src/relay` | Connects the page script to the background. It holds no video logic. |
| Background | `src/background` | The only writer of saved settings. It knows which frame has the active video in each tab. |
| Offscreen page | `src/sound/offscreen.ts` | Plays the boosted sound of a captured tab. A background worker cannot play sound. |
| Player page | `src/player` | Plays local files in a queue. It runs the page script and the relay itself. |
| Popup | `src/popup` | Shows the active video's state. It sends commands to the focused frame and settings to the background. |

Files in `src/entrypoints` only connect these parts.

The logo is a projector's beam in the shape of a play button, with the lens at its tip. `docs/images/icon.svg` is the source. The files in `public/icon` are drawn from it, and WXT adds them to the manifest.

## Contracts

- `src/shared/protocol.ts` is the only definition of messages. Types come from the schemas. Every runtime message names its receiver in `to`: `background`, `offscreen` or `frame`. `listenTo` in `src/shared/runtime.ts` ignores a message for another receiver and parses its own messages strictly. Unknown input for that receiver throws.
- `src/shared/prefs.ts` is the only definition of saved settings. Settings are stored per site under `site:<hostname>`. The site is the tab's hostname, also for videos inside frames. Local files share `file:`. The extension player uses `player:`.
- A `Command` asks the active video to do something. A `Snapshot` describes its state. Every command returns a new snapshot.

## Facts that shape the design

- **Private channel.** The page script and the relay both run before any page code. The page script listens first, then the relay sends it a random event name. Chrome runs the two scripts in manifest order, and WXT sorts them by file name, so `page` must stay before `relay`. `e2e/foundation.spec.ts` fails if this order breaks.
- **Focus.** A tab has at most one active video. The background stores its frame ID and tells every frame whether focus is `here`, `elsewhere` or `none`. A frame handles shortcuts itself for `here` and forwards them for `elsewhere`.
- **Startup order.** The relay reports an active video only after the background has registered the frame. Registering the top frame clears the tab's old focus, so the opposite order would lose the report.
- **Removed frames.** A removed frame cannot reliably say goodbye. When a message to the focused frame fails, the background clears the focus. It also clears the focus when the focused frame loads a new page.
- **Restored pages.** Chrome can restore a page when the user presses Back. That page missed every message sent meanwhile, so the relay asks for the settings, the capture state and the focus again. The test sends the `pageshow` event itself, because Playwright turns this cache off.
- **Worker sleep.** Chrome stops the background worker when it is idle. All its state is in `chrome.storage`.

## Finding media (`src/video`)

- The page script runs before all page code, so it needs no MutationObserver. It listens for media events in the capture phase on `document` and on each shadow root. Media events do not cross shadow roots.
- It wraps `attachShadow` and `HTMLMediaElement.prototype.play` in a `Proxy`. This finds closed roots, late roots and `new Audio()`. A closed declarative shadow root stays hidden.
- The active media is the last one played or pressed. Muted media that starts by itself does not replace media that is playing. Live streams from `MediaStream` and decorative loops are ignored. A loop stops being decorative when the page turns on its sound, so `volumechange` is watched too.
- An event from inside a closed shadow root shows only the host. `focusedElement()` therefore looks through the known roots to find out if the user is typing.

## Settings

- The background stores only what the user chose for a site, and adds the defaults when it reads. A new setting needs no change to stored data.
- The page script owns the live value and sends each change. The background does not echo a save to the sender: an old echo would overwrite a newer value when the user presses a key quickly.
- Reads and writes run in one queue, so a read never misses a save that is waiting.

## Speed (`src/speed`)

- A saved speed of `null` means that the user has no opinion, and then the site controls the speed.
- Loading a new source can reset `playbackRate` while `readyState` is still below `HAVE_METADATA`. That reset is not a menu choice, also when the user has just clicked.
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

## Sound (`src/sound`)

- Boost and voice boost are saved for each site. Neutral means boost 1 and voice boost off. Media is connected to a graph only when the level is not neutral. After that it stays connected, and a neutral level sends the source straight to the output.
- `createMediaElementSource` on cross-origin media without CORS gives silence and cannot be undone. `captureStream()` throws for such media, so it is the safety check for `http`, `https` and `file` sources. Chrome knows the answer only after `loadedmetadata`. A check before that passes for every source, so media is never connected earlier. `blob:` and stream sources are safe. Protected media through `blob:` is reported to work as well, but this is not checked on Netflix.
- A second `createMediaElementSource` call for one element throws `InvalidStateError`. Then the page owns the sound.
- A graph in a suspended `AudioContext` is silent, so media waits until the context runs. A trusted click or key resumes it.
- `Snapshot.soundRoute` tells the popup what to say: `page` works, `waiting` needs a click, `tab` needs tab capture, and `silent` is connected media that then loaded unsafe media. Only a page reload repairs the last one.
- The limiter lets fast peaks through, so a soft clip after it keeps the output inside ±1. Below that, 2x boost is 2x.
- Tab capture mutes the tab, and the offscreen page plays its sound through the same graph. Page boost is neutral during a capture, so sound is not boosted twice.
- `storage.session` holds one `capture:<tabId>` entry with the site for each capture. All capture work runs in one queue. The offscreen page can be gone, for example after a crash, so it is checked before a message is sent to it. `getCapturedTabs()` is not used, because it still lists a stopped capture.
- Fullscreen in a captured tab fills only the tab, so its window goes to fullscreen too and returns to its old state after that.

## Audio tracks (`src/tracks`)

- A saved `audio` of `null` means that the user has never picked, and then the site controls the track.
- The page applies a saved choice once for each `videoKey`, when the adapter reports a ready list. `playing` and `timeupdate` are the signal that the player may be ready. After that it does not switch again for the same video, so a change in the site's own menu stays.
- A popup pick of the original track saves `{ type: 'original' }`. Any other pick saves that track's language. `Forget` writes `audio: null` and leaves the current video alone.
- `Snapshot.tracks` is `null` when this video has no usable track list.
- The saved name is the label that the site showed when the user picked. The popup shows it, because the current track can differ from the remembered one.

## YouTube audio tracks (checked live on 2026-12-30)

- `#movie_player` has `getAvailableAudioTracks()`, `getAudioTrack()` and `setAudioTrack(track)`. Watch pages, Shorts and embeds put the `<video>` inside `#movie_player` or `#shorts-player`.
- `track.getLanguageInfo()` returns `{ id, name, isDefault, isAutoDubbed }`. The object also has helper methods on its prototype, so the parser must ignore extra keys. The ID is a language and a type, for example `en.4` or `ar.3`. Type 4 is the original and type 3 is a dub. The name of an original already contains the word "original". The language is the part before the type suffix.
- `track.id` is the value that `setAudioTrack` needs. It is not the language ID.
- `getVideoData().video_id` identifies the current video. YouTube reuses one `<video>` element for later videos.
- Before playback settles, `getAudioTrack().id` is `und`. A switch in this state returns `true` but has no effect. Wait for another ID, then switch, then read the track again.
- Ready means more than one track, a current ID that is in the list, and no `ad-showing` class on the player.
- A track switch can reset `playbackRate`. The saved speed is applied again by the speed control.
- These methods are page code. A method that is missing, throws or returns an unknown shape means that track selection is not available.

## Other players (`src/tracks`, checked against library docs on 2026-12-30)

- An adapter finds the player that owns a media element and returns its video key and tracks. All shared rules (at least two tracks, one is current, wait for a switch, remember a choice) are in `index.ts`. The first adapter that finds a player wins. Chrome's own `audioTracks` comes last.
- Only YouTube says which track is the original. A "default" or "main" track in other players is not always the original, so their kind is `unknown`.
- A track without a language can be chosen, but it is not remembered, because nothing would identify it in the next video.
- hls.js and Shaka do not link a media element to its player. The page script runs first, so it watches `window.Hls` and `window.shaka` and sees each `attachMedia` or `attach` call. Shaka's own controls also link the media element to the player (`media.ui`), and that link is used first. A copy that is bundled into the site's code has no global, and then track selection is not available. Closure Compiler gives Shaka's methods a second, short name; both names must be watched.
- Netflix: `getAudioTrackList()`, `getAudioTrack()`, `setAudioTrack(track)`, with `trackId`, `bcp47` and `displayName`. Netflix breaks when `currentTime` is written, so seeking uses the player's `seek`.
- Local files: Chrome has `audioTracks` only when "Experimental Web Platform features" is on. Without it the popup explains this and opens the setting. All local files share one saved site, `file:`. File titles are often a website name that is the same on each track, so the name is the language, and the title is added only when titles differ.
- `captureStream()` throws on `file:` media unless Chrome starts with `--allow-file-access-from-files`, which only the tests use.

## Playback (`src/playback`)

- Every command returns an `Outcome`: a badge, a reason why it failed, or nothing. The video shows both as a badge. The popup also shows the reason, from `Snapshot.error`.
- `requestPictureInPicture()` needs a recent user action in the video's own frame. Chrome passes the popup's click on with a message only when the popup sends it straight to that frame. The background loses it. So the popup sends all commands straight to the focused frame. A shortcut that is forwarded from another frame has no user action, and the user is told to click the video.
- Playwright's `evaluate` counts as a user action in the page. A test about user actions must first wait until `navigator.userActivation.isActive` is false.
- A loop runs code on each frame only while a complete loop exists. `timeupdate` also checks it, because frame callbacks stop in a hidden tab. A seek more than 0.5 s outside the loop ends it, and so does new media.
- After a pause, the visible frame can be one ahead of `currentTime`. Frame step starts from the timestamp of `new VideoFrame(video)`, which is the visible frame. Media that the page may not read (another origin, or protected) throws; then a seek by 0.1 ms draws the frame again and reports it. A seek to exactly `currentTime` draws nothing.
- One step back seeks to just before the start of the visible frame. One step forward uses the length of the last step in the same source. The first step moves forward in parts of 1/120 s until another frame shows.
- A screenshot of media with `mediaKeys` would be black, so nothing is saved. A tainted canvas means that the site blocks screenshots.

## Picture (`src/picture`)

- Zoom, mirror and brightness belong to one video. They are not saved. New media in the element, a reload, or turning the site off clears them.
- Each adjusted video gets its own constructed style sheet in its root, matched by its own attribute. YouTube rewrites the `style` attribute on each resize, so inline styles would be lost. The `scale` property leaves the page's own `transform` alone. Undo removes the sheet and the attributes.
- A zoomed video would cover the page around it, so the player box clips it while the zoom is above 1. `playerOf` in `src/video` finds that box: the fullscreen element, or else the closest parent that has a size. The page's `body` is never the player, because clipping it stops the page from scrolling; the video itself is used then. YouTube and other sites put a parent without height around the video.
- Fill uses the smallest zoom that covers the player. It knows `object-fit`. Black bars that are part of the video file stay; the slider covers those.
- Chrome limits a popup to 600 px in height. Tools for rare use are therefore in a fold.

## Subtitles (`src/subtitles`)

- `subtitlesInside` reads the text tracks of a Matroska or WebM file, because Mediabunny does not read subtitles. It walks through the file once and reads only the start of each element. Lines appear while it reads. A 1 GB episode takes about one second, so the file's index is not used. Picture subtitles (Blu-ray, DVD) and encrypted tracks are not listed.
- A Matroska file leaves out values that equal the default: a track without a language is English, and compression without a method is zlib.
- `publishSubtitles` offers a file's tracks to this feature. A pick in the popup is saved as language and name, and the next file with the same name or language uses it. `Off` clears it. A `.srt` file that is loaded replaces the track.
- The popup reads the `.srt` file and sends its text. UTF-8 is decoded strictly. If that fails, the bytes are read as windows-1252. The page parses the text and skips blocks that it cannot read.
- One file is loaded at a time, for one video. The file and its timing offset are gone after a reload, after `emptied`, or when the video leaves the page. YouTube fires `emptied` when it moves to the next video in the same element. A quality change inside one MediaSource does not fire it. Size and background are saved for the site.
- While a file is loaded, the text is drawn on each animation frame. This covers playing, seeking, scrolling, resizing and fullscreen with no listeners. A hidden tab gets no animation frames.
- The text is drawn in the overlay and not with the browser's own text tracks, because those would be zoomed, mirrored and dimmed with the picture, and site players change them. It sits at the bottom of the part of the video that its player shows.
- The badge and the subtitles share one top-layer popover. It is open while one of them has text. Text is set with `textContent`, so markup in a file cannot create elements.

## Player (`src/player`)

- `src/entrypoints/player/` is an extension page. Content scripts do not run there, so the page starts the page script and the relay itself. All features then work as on a website. Its settings are saved under the site `player:`.
- The player page, the offscreen page, the background and the popup share `chrome.runtime.onMessage`. That is why each message names its receiver.
- The player has its own controls, because Chrome's controls leave the queue and the menus behind in fullscreen. The whole page goes to fullscreen, not the video. Menus read a `Snapshot` and send the same commands as the popup, so a choice in one place shows in the other.
- `data-controls` on the root element is `shown`, `panel` or `hidden`. Controls hide after 2.5 s without use, but not while the video is paused, a menu is open, or the pointer or keyboard focus is on the controls.
- The subtitles are in the top layer, above every menu. So the player moves them with the CSS variables `--subtitles-bottom` and `--subtitles-side`, which the overlay inherits. They sit above the controls, or at the top while a menu is open.
- A mouse click on the controls does not take the focus. Otherwise Space would press the last button instead of playing the video.
- A file that cannot play shows its reason on the picture for some seconds and in the queue. If no other file follows, the queue opens.
- The start screen is the logo at window size: the beam gets brighter while files are dragged over it.
- `openFile` reads a file with Mediabunny and finds the tracks that Chrome can play. `openStream` copies their packets, without encoding, into fragmented MP4 for Media Source Extensions. A track that Chrome accepts only in WebM is copied into WebM. Picture and sound have their own buffer, so their containers can differ.
- Sound that Chrome cannot play but Mediabunny can decode, such as Dolby Digital, DTS or PCM, is mixed to stereo and encoded as Opus while it plays. Chrome encodes Opus only in mono and stereo. `toStereo` does the mix, because Mediabunny drops the center channel, and with it the speech, when a file has 7.1 sound.
- The Dolby and DTS decoders run in workers from the extension's own files. The rules for extension pages block workers from `blob:` addresses, and WebAssembly needs `wasm-unsafe-eval`. `wxt.config.ts` copies the two worker files and sets that rule.
- One stream lives as long as its file. A seek outside the buffer, or another audio track, only refills the buffers. A new MediaSource would fire `emptied`, and that ends the loop, the zoom and the subtitles.
- A buffer is filled until 10 s ahead of the playhead. This counts what the buffer holds, not what was read: the muxer writes picture only when the next key frame arrives, and key frames can be more than 10 s apart. Chrome removes played parts itself when a buffer is full (about 150 MB for video). More seconds ahead could fill it with unplayed video and make `appendBuffer` throw.
- Chrome waits at the end of a sound track until the whole stream is marked as ended. When one track is fully loaded, the other one is therefore loaded to its end too. If the sound ends so early that the rest of the picture does not fit into the buffer, the file stops with an error.
- A refill waits for the last one to stop, empties the buffer, and calls `changeType`, which also resets the parser after a fragment that was cut off. `remove` opens a finished MediaSource again, so the stream must end again when both buffers are complete.
- One `AbortController` per file stops everything that belongs to it.
- `publishPlayer` in `src/tracks` gives the page's own tracks to the audio track feature.
- A file that Chrome cannot play, or that is damaged, shows the reason in the queue, and the next file plays. A file that is cut off plays as far as it can.
- Each opened file publishes a new `videoKey`, so the saved language is applied again when the same file plays twice.
- The last 200 positions are in `localStorage`, under name, size and change time. They are saved on pause, on a change of file, and when the page closes. A file starts from zero when less than 5% or more than 95% was watched. The queue is not saved.
- A `.srt` file in the queue is loaded for the video with the same name. `Film.srt` comes before `Film.en.srt`.
