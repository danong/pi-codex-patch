# pi-codex-patch

This extension gives compatible OpenAI models the `apply_patch` tool used by [Codex CLI](https://github.com/openai/codex) in place of Pi’s built-in `edit` and `write` tools.

If OpenAI models learned to use this patch format during training, they may need fewer retries to get edits right. We haven’t tested that hypothesis against Pi’s built-in tools.

Unlike the [Responses API’s `apply_patch` tool](https://developers.openai.com/api/docs/guides/tools-apply-patch), which handles one file per call, the Codex CLI format lets the model change several files in one patch. For example, it can rename a function and update its callers across files in a single call. Expand the call in Pi to review the highlighted patch.

## Install

With Pi 1.11.0, run:

```sh
pi install git:github.com/danong/pi-codex-patch
```

Start Pi or run `/reload` in an open session. Pi supplies the runtime dependencies.

To try the extension without installing it, run `pi -e ./index.ts` from the root of this checkout instead.

## When does Pi use `apply_patch`?

The extension checks two conditions when you start a session or switch models:

- The model uses OpenAI Responses or Codex Responses and advertises grammar-tool support (`supportsOpenAIGrammarTools: true`).
- Both of Pi’s built-in tools, `edit` and `write`, are active.

When both conditions hold, the model sees `apply_patch` instead of `edit` and `write`. Switching to an unsupported model makes the built-in tools visible again.

## If a patch fails

The extension validates the entire patch before writing. If validation fails, no files change. Moves preserve the source file’s read, write, and execute permissions.

- **Destination already exists:** Adds and moves won’t overwrite an existing path. Ask the model to update the existing file or choose a different destination.
- **Ambiguous match:** Ask the model to include more surrounding lines or a unique anchor.
- **Invalid encoding:** Files being updated must contain valid UTF-8 text.
- **Path outside the workspace:** Targets must stay inside the session’s working directory, even after resolving symlinks.

If you cancel a patch or an I/O error occurs **after writing starts**, some changes may already be on disk. Review the affected files before retrying.

## Development

From the repository root with Node.js 24, install the development dependencies, type-check the extension, and run the tests:

```sh
npm install
npm run check
npm test
```

## Credits and license

The patch engine and grammar derive from [jvm’s pi-codex-tools](https://github.com/jvm/pi-mono/tree/a44bff65825dfeb9458d5e412313962d738a7687/packages/pi-codex-tools) and OpenAI Codex. See [NOTICE](NOTICE) and [LICENSE](LICENSE).
