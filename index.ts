import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Column, original, type Row } from "./layout.ts";
import { describe, supports } from "./purpose.ts";

const explanation = {
  type: "string",
  description:
    "For the person watching, explain what this specific action does and why in one short plain-English sentence (under 25 words). Mention important changes. Avoid jargon, secrets and claims of success.",
};

export default function aside(pi: ExtensionAPI) {
  // Change only the declarations sent to the interactive model. The registered
  // tools, their validation rules and their execution remain Pi's own.
  const annotated = new Set<string>();
  pi.on("context_with_system", (event, ctx) => {
    if (ctx.mode !== "tui") return;
    annotated.clear();
    for (const message of event.messages) {
      if (message.role !== "system" || !message.toolsAdded) continue;
      message.toolsAdded = message.toolsAdded.map(tool => {
        const schema = tool.parameters;
        if (!supports(tool.name)) return tool;
        if (schema.type !== "object" || !schema.properties || schema.additionalProperties === false ||
            "piExplanation" in schema.properties) {
          annotated.delete(tool.name);
          return tool;
        }
        annotated.add(tool.name);
        return {
          ...tool,
          parameters: {
            ...schema,
            // Put the note first so it can appear while a long write is streaming.
            properties: { piExplanation: explanation, ...schema.properties },
            required: ["piExplanation", ...(schema.required ?? [])],
          },
        };
      });
    }
    return { messages: event.messages };
  });

  // Pi validates a copy of the model arguments. Strip the display field from
  // that copy, keeping the explanation on the original call for session replay.
  pi.on("tool_call", event => {
    if (annotated.has(event.toolName)) Reflect.deleteProperty(event.input, "piExplanation");
  });

  const rows = new WeakMap<object, Row>();
  pi.registerToolRenderer((name, next) => {
    const native = next();
    if (!supports(name) || !native?.renderCall || !native.renderResult) return native;
    const { renderCall, renderResult } = native;
    return {
      ...native,
      renderCall(args, theme, ctx) {
        const inner = renderCall(args, theme, { ...ctx, lastComponent: original(ctx.lastComponent) });
        const row: Row = {
          text: describe(name, args),
          theme,
          self: native.renderShell === "self",
          pad: ctx.outputPad,
          bg: ctx.isError ? "toolErrorBg" : ctx.isPartial ? "toolPendingBg" : "toolSuccessBg",
          hasResult: false,
          offset: 0,
        };
        rows.set(ctx.state, row);
        return ctx.expanded ? inner : new Column(inner, row, "call");
      },
      renderResult(result, options, theme, ctx) {
        const inner = renderResult(result, options, theme, { ...ctx, lastComponent: original(ctx.lastComponent) });
        const row = rows.get(ctx.state);
        // The edit tool draws its whole diff inside the call's own box.
        if (!row || row.self || ctx.expanded) return inner;
        row.hasResult = true;
        return new Column(inner, row, "result");
      },
    };
  });
}
