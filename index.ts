import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { applyPatch, APPLY_PATCH_GRAMMAR } from "./apply-patch.ts";

const name = "apply_patch";

function supportsPatch(model: ExtensionContext["model"]): boolean {
  return (model?.api === "openai-responses" || model?.api === "openai-codex-responses")
    && (model.compat as { supportsOpenAIGrammarTools?: boolean } | undefined)?.supportsOpenAIGrammarTools === true;
}

export default function extension(pi: ExtensionAPI): void {
  pi.registerTool({
    name,
    label: name,
    description: "Create, update, move, or delete files using Codex-format patches. Send raw patch text directly, without JSON or Markdown fences.",
    promptGuidelines: ["Use apply_patch for file edits."],
    parameters: Type.Object({ patch: Type.String() }, { additionalProperties: false }),
    constrainedSampling: { type: "grammar", variants: { openai_lark: APPLY_PATCH_GRAMMAR } },
    exposure: "model-only",
    defaultActive: false,
    executionMode: "sequential",
    prepareLoadout(loadout) {
      const tools = pi.getAllTools();
      return {
        hiddenDeclarations: ["edit", "write"].filter((name) =>
          loadout.declared.some((tool) => tool.name === name)
          && tools.some((tool) => tool.name === name && tool.sourceInfo?.path === `builtin:${name}`)),
      };
    },
    renderCall(_args, theme) {
      return new Text(theme.fg("toolTitle", theme.bold(name)), 0, 0);
    },
    async execute(_id, { patch }, signal, _update, ctx) {
      if (!supportsPatch(ctx.model)) {
        throw new Error("Select an OpenAI Responses model that advertises grammar-tool support to use apply_patch.");
      }
      const { changes } = await applyPatch(patch, { cwd: ctx.cwd, signal });
      const text = changes.map(({ kind, path, moveTo }) =>
        moveTo ? `Moved ${path} -> ${moveTo}` : `${kind[0].toUpperCase()}${kind.slice(1)} ${path}`).join("\n");
      return { content: [{ type: "text", text }], details: undefined };
    },
  });

  function synchronize(_event: unknown, ctx: ExtensionContext): void {
    const active = pi.getActiveTools();
    const supported = supportsPatch(ctx.model);
    if (supported !== active.includes(name)) {
      pi.setActiveTools(supported ? [...active, name] : active.filter((tool) => tool !== name));
    }
  }

  pi.on("session_start", synchronize);
  pi.on("model_select", synchronize);
}
