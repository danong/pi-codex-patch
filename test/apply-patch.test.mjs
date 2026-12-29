import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { applyPatch } from "../apply-patch.ts";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "pi-patch-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

const apply = (cwd, ...lines) =>
  applyPatch(["*** Begin Patch", ...lines, "*** End Patch"].join("\n"), { cwd });

test("applies add, update, move, and delete, preserving CRLF", async (t) => {
  const cwd = await fixture(t);
  await writeFile(join(cwd, "old"), "before\r\nkeep\r\n");
  await writeFile(join(cwd, "delete"), "obsolete");
  await apply(cwd, "*** Add File: new", "+new", "*** Update File: old",
    "*** Move to: nested/moved", "@@", "-before", "+after", " keep", "*** Delete File: delete");
  assert.equal(await readFile(join(cwd, "new"), "utf8"), "new\n");
  assert.equal(await readFile(join(cwd, "nested/moved"), "utf8"), "after\r\nkeep\r\n");
  for (const path of ["old", "delete"]) await assert.rejects(readFile(join(cwd, path)), { code: "ENOENT" });
});

test("moves preserve executable permissions", { skip: process.platform === "win32" }, async (t) => {
  const cwd = await fixture(t);
  await writeFile(join(cwd, "old"), "before\n");
  await chmod(join(cwd, "old"), 0o755);
  await apply(cwd, "*** Update File: old", "*** Move to: new", "@@", "-before", "+after");
  assert.equal((await stat(join(cwd, "new"))).mode & 0o777, 0o755);
});

test("add and move reject occupied destinations before any writes", async (t) => {
  const cwd = await fixture(t);
  await writeFile(join(cwd, "source"), "before\n");
  await writeFile(join(cwd, "taken"), "original\n");
  for (const target of ["taken", "first"]) {
    for (const lines of [
      [`*** Add File: ${target}`, "+after"],
      ["*** Update File: source", `*** Move to: ${target}`, "@@", "-before", "+after"],
    ]) {
      await assert.rejects(apply(cwd, "*** Add File: first", "+first", ...lines), /already exists/);
      await assert.rejects(readFile(join(cwd, "first")), { code: "ENOENT" });
      assert.equal(await readFile(join(cwd, "source"), "utf8"), "before\n");
      assert.equal(await readFile(join(cwd, "taken"), "utf8"), "original\n");
    }
  }
});

test("rejects invalid and ambiguous later hunks before writing", async (t) => {
  const cwd = await fixture(t);
  await writeFile(join(cwd, "repeated"), "same\nsame\n");
  for (const [lines, error] of [
    [["*** Update File: repeated", "@@", "-same", "+new"], /Ambiguous context/],
    [["*** Update File: repeated", "@@", "-missing", "+new"], /Failed to find expected lines/],
    [["*** Add File: first/child", "+child"], /Parent path is not a directory/],
    [["*** End Patch", "*** Add File: ignored", "+ignored"], /Unexpected end marker/],
  ]) {
    await assert.rejects(apply(cwd, "*** Add File: first", "+first", ...lines), error);
    await assert.rejects(readFile(join(cwd, "first")), { code: "ENOENT" });
    assert.equal(await readFile(join(cwd, "repeated"), "utf8"), "same\nsame\n");
  }
  await assert.rejects(apply(cwd, "*** Add File: nested/child", "+child",
    "*** Add File: nested", "+file"), /Cannot add file over non-file/);
  await assert.rejects(readFile(join(cwd, "nested/child")), { code: "ENOENT" });
});

test("rejects traversal and a symlink to an outside directory", async (t) => {
  const cwd = await fixture(t);
  const outside = await fixture(t);
  await writeFile(join(outside, "target"), "original\n");
  await symlink(outside, join(cwd, "link"), "junction");
  for (const path of ["../target", join(outside, "target"), "link/target"]) {
    await assert.rejects(apply(cwd, "*** Add File: first", "+first",
      `*** Add File: ${path}`, "+overwrite"), /inside the workspace/);
    await assert.rejects(readFile(join(cwd, "first")), { code: "ENOENT" });
  }
  assert.equal(await readFile(join(outside, "target"), "utf8"), "original\n");
});

test("rejects invalid UTF-8 before writing and preserves a valid BOM", async (t) => {
  const cwd = await fixture(t);
  const original = Buffer.concat([Buffer.from("before\n"), Buffer.from([0xff, 0x0a])]);
  const target = join(cwd, "target");
  await writeFile(target, original);
  const update = ["*** Update File: target", "@@", "-before", "+after"];
  await assert.rejects(apply(cwd, "*** Add File: first", "+first", ...update), /not valid UTF-8/);
  assert.deepEqual(await readFile(target), original);
  await assert.rejects(readFile(join(cwd, "first")), { code: "ENOENT" });

  await writeFile(target, "\uFEFFbefore\r\nkeep\r\n");
  await apply(cwd, ...update);
  assert.equal(await readFile(target, "utf8"), "\uFEFFafter\r\nkeep\r\n");
});
