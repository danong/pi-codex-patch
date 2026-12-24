import { renderDiff, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { applyPatch, APPLY_PATCH_GRAMMAR } from "./apply-patch.ts";

const name = "apply_patch";
const nativeEditingTools = ["edit", "write"] as const;

function activeNativeEditingTools(pi: ExtensionAPI, active: readonly string[]) {
  const tools = pi.getAllTools();
  return nativeEditingTools.filter((name) =>
    active.includes(name) && tools.some((tool) => tool.name === name && tool.sourceInfo?.path === `builtin:${name}`));
}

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
      return { hiddenDeclarations: activeNativeEditingTools(pi, loadout.declared.map((tool) => tool.name)) };
    },
    renderCall({ patch }, theme, { expanded }) {
      const title = theme.fg("toolTitle", theme.bold(name));
      if (!expanded || typeof patch !== "string" || !patch) return new Text(title, 0, 0);

      const diff = stripTerminalSequences(patch).replace(/\r\n/g, "\n").split("\n")
        .map((line) => /^[+ -]/.test(line) ? `${line[0]} ${line.slice(1)}` : line)
        .join("\n");
      return new Text(`${title}\n${renderDiff(diff)}`, 0, 0);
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
    if (!supported && active.includes(name)) {
      pi.setActiveTools(active.filter((tool) => tool !== name));
    } else if (supported && !active.includes(name)
      && activeNativeEditingTools(pi, active).length === nativeEditingTools.length) {
      pi.setActiveTools([...active, name]);
    }
  }

  pi.on("session_start", synchronize);
  pi.on("model_select", synchronize);
}
