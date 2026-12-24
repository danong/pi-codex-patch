# pi-codex-patch

A Pi extension that exposes Codex’s grammar-constrained, freeform `apply_patch` tool. It activates on OpenAI Responses and Codex Responses models that advertise grammar-tool support. While active, Pi hides the built-in `edit` and `write` declarations. Switching to an unsupported model restores the native declarations.

## Install and use

With Pi 1.11.0, load the extension from this checkout:

```sh
pi -e ./index.ts
```

For automatic loading, place `index.ts` and `apply-patch.ts` together in `~/.pi/agent/extensions/pi-codex-patch/`. Pi supplies the runtime dependencies. Select a compatible model and ask it to edit files as usual.

Patches are validated as a whole before writing. Target paths must stay inside the session workspace, including after symlink resolution. If context is ambiguous, add surrounding lines or a unique anchor. I/O failure or cancellation after writes begin can leave a partially applied patch.

## Check

Use Node.js 24 and run `npm install`, `npm run check`, and `npm test`. These dependencies are for local development.

The patch engine and grammar derive from [jvm’s pi-codex-tools](https://github.com/jvm/pi-mono/tree/a44bff65825dfeb9458d5e412313962d738a7687/packages/pi-codex-tools) and OpenAI Codex. See [NOTICE](NOTICE) and [LICENSE](LICENSE).
