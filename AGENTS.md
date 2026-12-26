# Joyeux Noël ID6

Small JavaScript game, served by GitHub Pages from the repo root. Must stay light to load.

- No build step, no runtime dependencies: `index.html` + `game.js` (plain ES modules). Ideally a single JS file, not a strict rule.
- Only dev dependency: Playwright (Chromium). Don't add others without a good reason.
- Test every change: logic in `test/*.test.js` (`node --test`), browser in `test/*.spec.js` (Playwright).

## Sandbox

Sessions run inside the microsandbox `joyeux-noel-id6` (project at `/app`). If your folder is `/app`, just run:

    npm run setup   # install dependencies and Chromium
    npm test
    git push

If you are on the host instead (`/home/debian/joyeux-noel-id6`), prefix with `msb exec joyeux-noel-id6 --`. Never run git or project code on the host: hooks and config here are writable from the sandbox.

- `git push` signs through a host ssh-agent over vsock (`GIT_SSH` is preset). The deploy key is never in the sandbox; don't copy or mount it there.
- Memory is capped at 4 GB (host: 7.7 GB, no swap). Never run it alongside the sandbox `pi-roam-diagoriente`; ask the user before stopping that one.
- Host setup, outside the repo on purpose: `~/.config/joyeux-noel-id6/create-sandbox.sh` recreates the sandbox; the user service `joyeux-noel-id6-sandbox` runs it and its SSH endpoint for Pi Roam on 127.0.0.1:2223. Starting it stops the other sandbox, and vice versa.
