import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

function workspace(t) {
  const cwd = mkdtempSync(join(tmpdir(), "pi-aside-test-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const root = fileURLToPath(new URL("../", import.meta.url));
  const env = {
    ...process.env, PI_OFFLINE: "1", PI_CODING_AGENT_DIR: join(cwd, "agent"),
    ASIDE_TEST_DIR: cwd, ASIDE_ROOT: root, TERM: "xterm-256color",
  };
  return { cwd, env };
}

const flags = ["-na", "-ne", "-ns", "-nc", "--model", "offline/fixture"];

async function terminal(options, width, resume = false) {
  const command = [
    "stty rows 90 cols " + width + " && exec pi --tui-mode regular", ...flags,
    '-e "$ASIDE_ROOT" -e "$ASIDE_ROOT/test/offline.ts" --session "$PWD/sample.jsonl"',
    resume ? "" : "start",
  ].join(" ");
  const child = spawn("script", ["-qefc", command, "/dev/null"], { ...options, detached: true });
  let text = "";
  let stopped = false;
  const timeout = setTimeout(() => child.kill(), 6000);
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => {
    text += chunk;
    if (!stopped && text.includes("Fixture complete")) {
      stopped = true;
      if (resume) child.stdin.write("\x0f");
      setTimeout(() => child.stdin.write("\x03"), 200);
      setTimeout(() => child.stdin.write("\x03"), 350);
    }
  });
  child.stderr.on("data", data => { text += data; });
  const code = await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  clearTimeout(timeout);
  const lines = stripVTControlCharacters(text).replace(/\r/g, "").trimEnd();
  assert.equal(code, 0, lines.slice(-1900));
  assert.match(lines, /Fixture complete/);
  assert.doesNotMatch(lines, /AssertionError|Extension error|Failed to load extension|exceeds terminal width/);
  return lines;
}

test("Pi shows per-call notes, preserves previews and strips metadata before execution", async t => {
  const options = workspace(t);
  const output = await terminal(options, 132);
  assert.match(output, /write guard\.lua +│ Purpose/);
  assert.match(output, /edit guard\.lua +│ Purpose/);
  assert.match(output, /grep -n 'not w\.hidden and not w\.floating' guard\.lua +│ Purpose/);
  assert.match(output, /│ Checks that the window guard/);
  assert.match(output, /│ Reviews the updated Lua function/);
  assert.match(output, /│ Shows which folder/);
  assert.match(output, /│ Tests the error display/);
  assert.match(output, /example failure/);
  assert.match(readFileSync(join(options.cwd, "guard.lua"), "utf8"), /and not w\.floating/);
  const calls = readFileSync(join(options.cwd, "execution.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
  assert.equal(calls.length, 6);
  assert.ok(calls.every(call => !("piExplanation" in call)));
  assert.deepEqual(calls[2], { command: "grep -n 'not w.hidden and not w.floating' guard.lua" });

  const narrow = await terminal(options, 74, true);
  assert.match(narrow, /→ Adds a check that skips hidden/);
  assert.match(narrow, /→ Checks that the window guard/);
  assert.doesNotMatch(narrow, /│ Purpose/);
  const expanded = narrow.slice(narrow.indexOf("Fixture complete"));
  assert.match(expanded, /write guard\.lua/);
  assert.doesNotMatch(expanded, /→/);
});

test("print mode keeps the original tool declarations", t => {
  const options = workspace(t);
  options.env.ASIDE_PRINT = "1";
  const root = options.env.ASIDE_ROOT;
  const file = join(options.cwd, "printed.txt");
  const fd = openSync(file, "w");
  t.after(() => closeSync(fd));
  execFileSync("pi", [...flags, "-e", root, "-e", join(root, "test/offline.ts"),
    "--no-session", "-p", "test"], { ...options, stdio: ["ignore", fd, fd], timeout: 6000 });
  assert.match(readFileSync(file, "utf8"), /Print unchanged/);
});
