// An in-process Pi provider for the terminal tests. No credentials or network.
import { fauxAssistantMessage, fauxProvider, fauxToolCall, getCurrentTools } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { appendFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { stripTerminalSequences, Text, visibleWidth } from "@earendil-works/pi-tui";
import { Column, type Row } from "../layout.ts";
import { describe } from "../purpose.ts";

export default function offline(pi: ExtensionAPI) {
  if (process.env.ASIDE_TEST_DIR !== process.cwd()) throw Error("Run via npm test");
  const fake = fauxProvider({ provider: "offline", models: [{ id: "fixture" }] });
  const action = (name: string, args: object) =>
    fauxAssistantMessage([fauxToolCall(name, args)], { stopReason: "toolUse" });
  fake.setResponses([
    context => {
      for (const tool of getCurrentTools(context.messages)) {
        const annotated = tool.parameters.required?.includes("piExplanation") ?? false;
        assert.equal(annotated, !process.env.ASIDE_PRINT);
      }
      if (process.env.ASIDE_PRINT) return fauxAssistantMessage("Print unchanged");
      return action("write", {
        piExplanation: "Adds a check that skips hidden windows before rearranging the desktop.",
        path: "guard.lua",
        content: "local function usable(w)\n  return w and w.mapped and not w.hidden\nend\n",
      });
    },
    action("edit", {
      piExplanation: "Leaves floating windows in place when the layout changes.",
      path: "guard.lua",
      edits: [{ oldText: "not w.hidden", newText: "not w.hidden and not w.floating" }],
    }),
    fauxAssistantMessage([
      fauxToolCall("bash", {
        piExplanation: "Checks that the window guard handles both hidden and floating windows.",
        command: "grep -n 'not w.hidden and not w.floating' guard.lua",
      }),
      fauxToolCall("read", { path: "guard.lua", piExplanation: "Reviews the updated Lua function." }),
    ], { stopReason: "toolUse" }),
    action("bash", { command: "pwd" }),
    action("bash", { piExplanation: "Tests the error display.", command: "printf 'example failure'; exit 1" }),
    fauxAssistantMessage("Fixture complete"),
  ]);
  pi.registerProvider(fake.provider);
  pi.on("tool_call", event => {
    appendFileSync("execution.jsonl", JSON.stringify(event.input) + "\n");
  });
  pi.on("session_start", (_event, ctx) => {
    assert.equal(describe("read", { piExplanation: "\x1b[31mHello\x1b[0m\nworld\u202e" }), "Hello world");
    assert.match(describe("bash", { command: "git status --short" }), /changed/);
    assert.doesNotMatch(describe("bash", { command: "git status; make" }), /changed/);
    assert.match(describe("write", { piExplanation: 1 }), /replacing/);
    if (ctx.mode !== "tui") return;

    const row: Row = {
      theme: ctx.ui.theme, self: false, pad: 1, bg: "toolSuccessBg",
      offset: 0, hasResult: false, text: "Opens the report 📚 to check the totals for 東京.",
    };
    const call = new Column(new Text("$ cat 東京.txt", 0, 0), row, "call");
    const result = new Column(new Text("100", 0, 0), row, "result");
    assert.ok(call.render(120).length > 1);
    row.hasResult = true;
    for (const width of [120, 96, 95, 42, 18, 191]) {
      const lines = [...call.render(width), ...result.render(width)];
      assert.ok(lines.every(line => visibleWidth(line) <= width));
      const plain = lines.map(stripTerminalSequences).join(" ");
      assert.equal(plain.match(/Opens/g)?.length, 1);
      assert.equal(plain.includes("Purpose"), width >= 96);
      assert.match(plain, /100/);
    }
  });
}
