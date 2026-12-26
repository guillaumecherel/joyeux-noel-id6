# Joyeux Noël ID6

Small JavaScript game, served by GitHub Pages from the repo root. Must stay light to load.

- No build step, no runtime dependencies: `index.html` + `game.js` (plain ES modules). Ideally a single JS file, not a strict rule.
- Only dev dependency: Playwright (Chromium). Don't add others without a good reason.
- Test every change: logic in `test/*.test.js` (`node --test`), browser in `test/*.spec.js` (Playwright).

## Sandbox

Edit files on the host, but run everything else (node, npm, **and git**) in the microsandbox `joyeux-noel-id6`, which mounts this folder at `/app`:

    msb start joyeux-noel-id6                 # if stopped (stops after 30 min idle)
    msb exec joyeux-noel-id6 -- npm run setup # install dependencies and Chromium
    msb exec joyeux-noel-id6 -- npm test
    msb exec joyeux-noel-id6 -- git push

- Never run git or project code on the host: hooks and config here are writable from the sandbox.
- Recreate it: `~/.config/joyeux-noel-id6/create-sandbox.sh` (host, outside the repo on purpose).
- Memory is capped at 1 GB: the host has 7.7 GB, no swap, and another sandbox may use 5 GB. Keep Playwright at 1 worker.
- `git push` signs through a host ssh-agent (user service `joyeux-noel-id6-agent`) over vsock. The deploy key never enters the sandbox; don't copy or mount it there.
