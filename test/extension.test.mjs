import assert from "node:assert/strict";
import test from "node:test";
import extension from "../index.ts";

const supported = { api: "openai-responses", compat: { supportsOpenAIGrammarTools: true } };
const unsupported = { api: "openai-responses" };
const original = ["read", "edit", "write"];
const replaced = ["read", "apply_patch"];

function load(active, override, excluded) {
  const handlers = {};
  let patch;
  extension({
    registerTool(tool) { patch = tool; },
    on(event, handler) { handlers[event] = handler; },
    getAllTools: () => [...original, patch.name].filter(name => name !== excluded).map(name => ({
      name, sourceInfo: { path: name === override ? "extension.ts" : `builtin:${name}` },
    })),
    getActiveTools: () => active,
    setActiveTools(tools) { active = tools; },
  });
  return {
    patch,
    emit(event, model) {
      handlers[event]({}, { model });
      return active;
    },
  };
}

test("direct grammar tool replaces both native tools across model switches and restored sessions", () => {
  const { patch, emit } = load(original);
  assert.equal(patch.exposure, "direct");
  assert.equal(patch.constrainedSampling.type, "grammar");
  assert.deepEqual(emit("session_start", supported), replaced);
  assert.deepEqual(emit("model_select", unsupported), original);
  assert.deepEqual(emit("model_select", supported), replaced);
  assert.deepEqual(load(replaced).emit("session_start", unsupported), original);
});

test("partial loadouts, exclusions and overridden editors are not replaced", () => {
  for (const active of [["read"], ["read", "edit"], ["read", "write"]]) {
    assert.deepEqual(load(active).emit("session_start", supported), active);
  }
  for (const override of ["edit", "write"]) {
    assert.deepEqual(load(original, override).emit("session_start", supported), original);
  }
  assert.deepEqual(load(original, undefined, "apply_patch").emit("session_start", supported), original);
});
