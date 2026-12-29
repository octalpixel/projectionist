# Project rules

Read `docs/architecture.md` first.

## Design
- Each feature has one folder in `src` and a small public interface. Other modules import only from that interface.
- Only `src/video` searches for media elements.
- Only `src/shared/protocol.ts` defines messages. Only `src/shared/prefs.ts` defines settings. Only the background writes them.
- Prefer deletion. Do not add options, layers, helpers or exports that have no caller now.
- Do not keep old formats or second ways to do the same thing. Change the design and update all callers.

## Code
- No comments. Names and types explain the code. Put lasting knowledge in `docs/architecture.md`.
- No `any`, no non-null `!`, and no type assertion unless a browser or page API gives no type.
- Do not hide errors. Catch an error only when the state behind it is legitimate, and handle that state.
- A site adapter that cannot find the site's player reports that the feature is unavailable. It does not guess.
- Never log page content, URLs or settings.

## Tests
- Browser tests in `e2e` run the built extension on local pages. Check what a user can observe: playback rate, time, sound, pixels, popup text and saved behavior after a reload.
- Do not test private functions, call order or message shapes. Do not mock our own modules.
- Property tests in `tests` cover pure modules with many edge cases, through their public functions.
- Do not use fixed sleeps. Use `expect.poll` or a condition.
- Checks: `pnpm typecheck`, `pnpm check:comments`, `pnpm test`, `pnpm build && pnpm e2e`.

## Commits
- Write commit messages as the repository owner. Do not name an AI tool or add trailers.
