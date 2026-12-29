# Build plan: one Chrome extension for watching video

**Result:** One extension replaces Video Speed Controller, Volume Booster and the Picture-in-Picture extension. It also selects audio tracks and remembers your choices for each site.

## Decisions you approved
- The extension is for you only. You load the built folder into Chrome. There is no store release.
- It remembers the audio language that you pick on each site. It does not change audio before you pick.
- A small badge shows each change for a moment. All other controls are in the popup.
- Prime Video and Disney+ audio are out of scope.
- All seven slices are in scope.
- Added on 2026-12-30: a player page with a queue (slice 8). The audio menu for local files in a normal tab stays, with a help tip about the Chrome flag that it needs.
- Added on 2026-12-30: tests open one browser at a time, because this Mac is short of capacity.

## Who does what
- I own the design, the shared types, the briefs, every code review and every merge.
- The worker is Grok 4.7 through Cursor, at high reasoning. It writes the code for each slice.
- You asked me to send hard reasoning to the worker. I read this as hard implementation work. Design decisions stay with me.
- The `cursor-agent` command on this Mac now opens Grok's own program. I will call the real Cursor program by its full path. I will not change your setup.
- Each brief contains the goal, context, exact steps, limits, output format and proof of completion.
- I read every line of each diff. Gemini does one final review. There is no second review round, and I decide which findings to fix.

## Structure
- `entrypoints/`: page script, bridge script, background worker, hidden audio page and popup. These files only connect modules.
- `src/video/`: finds videos and decides which one is active. No other module searches for videos.
- `src/speed/`, `src/sound/`, `src/tracks/`, `src/playback/`, `src/picture/`, `src/subtitles/`: one folder for each feature.
- `src/shared/`: saved settings and the message types. Each message and setting has one definition, and unknown input is rejected.
- `docs/`: this plan, the architecture and the project rules.
- Tools: WXT 0.21, strict TypeScript, Playwright. No UI framework, because the popup is small.

## Task graph
**0. Groundwork (me, 10 to 15 min).** Create the local git repository, project, shared types, rules and test pages. Try the YouTube track calls on a live video.
- Proof: the empty extension builds and loads in a browser.

**1. Speed (needs 0, 25 to 30 min).** Speed, seeking, shortcuts, badge, popup and settings for each site. Includes Netflix seeking.
- Proof: 1.8x survives a reload, the next YouTube video and a test page that resets the speed. A shortcut controls only the active video, also inside a frame.

**2. Sound (needs 1).** Boost to 6x, limiter, voice boost, and tab capture as the fallback.
- Proof: measured output is louder and does not clip. A cross-origin video does not go silent.

**3. YouTube audio tracks (needs 1; runs with 2, 30 min together).**
- Proof: a dub plays after selection, the next video uses the same language, and a manual change stays.

**4. Netflix and web player tracks (needs 3).** JW Player, Video.js, and hls.js and Shaka where the page exposes them. Also local files that are opened in a tab, which needs a Chrome flag.
- Proof: the language changes on one demo page for each player. You confirm Netflix.

**5. Playback tools (needs 1; runs with 4, 30 min together).** Picture-in-picture, A-B loop, frame step and screenshot.
- Proof: each tool works on YouTube and on a plain MP4. Protected video shows a clear "not available" message.

**6. Picture (needs 1).** Zoom to fill, mirror and brightness.
- Proof: a wide video fills the screen, and reset restores the original picture.

**7. Subtitles (needs 1; runs with 6, 25 min together).** Load an `.srt` file, move its timing and change its style.
- Proof: a shifted file lines up with the video, also in fullscreen.

**8. Player page (needs 2 to 7).** Drop files or a folder and play them as a queue. Uses Mediabunny to read the files, so audio tracks work without a Chrome flag. Remembers the position in each file and loads an `.srt` with the same name.
- Proof: an MKV with several audio tracks plays, the next file starts by itself, and the language and speed stay.
- Out of scope: subtitles inside an MKV, AVI files, Dolby and DTS sound.

**9. Final pass (me).** Delete unused code, do the Gemini review, fix, run all proofs again and build the final folder and zip.

Parallel slices use separate git worktrees. I merge them one at a time and run all proofs after each merge.

## Code rules
- No comments in code. Names and types explain the code, and `docs/` holds the knowledge.
- A third-party notices file holds the MIT license for any code that we adapt. We copy nothing from Volume Booster, because it has no license.
- No old settings formats, fallback layers, unused options or second ways to do the same thing.
- A broken site adapter reports "unavailable". It must not break other features or hide the error.

## Tests
- Browser tests run the real built extension against local test pages. They are the main proof.
- Property-based tests cover three areas with many edge cases: settings input, subtitle parsing and the speed-reset limit.
- Mutation testing on those three areas shows tests that give false confidence. I delete or rewrite those tests.
- Live YouTube checks stay separate, because YouTube can change without notice.
- The final report lists each behavior that still has no test.

## What I need from you
- Netflix needs your login and protected playback, so I cannot prove it in the test browser. You will load the extension in Chrome and do a check of about two minutes.
- Turn off the two old extensions before that check. Two speed controllers fight each other.

## Limits
- All work stays on this Mac. I will not push, publish or change your installed extensions.
- Commits carry only your name.
- I will send you an update after each task, with the proof result and a corrected time estimate.
- I will stop and replan if a worker fails the same slice twice.
