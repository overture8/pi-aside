# Pi Aside

Pi Aside puts a short **Purpose** column beside each supported tool call. The left side keeps Pi’s usual syntax highlighting, output, errors and diffs.

![A Pi session showing an explanation beside a Lua file, a diff and a shell command](preview.png)

## Install

Try it for a single Pi session with the following command.

```sh
pi -e git:github.com/overture8/pi-aside
```

To enable it across projects, install it and restart Pi.

```sh
pi install git:github.com/overture8/pi-aside
```

To remove it, run `pi remove git:github.com/overture8/pi-aside`. If you already have a local checkout, you can try it from the repository root with `pi -e .`.

## Using Pi Aside

- With at least 96 columns available inside a tool box, the note sits on the right. Narrower views show it below the call.
- Press **Ctrl+O** (Pi’s default expand shortcut) for full-width output. Collapse again to bring the notes back.
- Supports agent calls to `bash`, `powershell`, `read`, `write`, `edit`, `grep`, `find`, `ls`, and Omarchy’s `web_search` and `web_fetch`. Pi handles commands you type with `!` separately.

## How it works

In the interactive TUI, the extension adds a `piExplanation` string to the tool declarations sent to the current model. The model writes one sentence in the same request as the command. This uses some extra tokens. There is no second model request, external service or separate API key.

The note describes the model’s intent and can be wrong. Check the command, diff and result on the left to see what actually happened.

Pi keeps the note with the assistant’s tool call in session history. The extension removes it from the validated input before the tool runs. Old calls and missing notes get a simpler local description. Print and RPC requests use Pi’s normal declarations.

## Tests

Run `npm test` with Pi, Node.js and the Linux `script` utility available. Tested with Pi 1.11.0 and Node.js 24. The tests start Pi with a temporary profile and a simulated provider. They exercise live tool calls, failures, session replay, expansion, narrow terminals and print mode without contacting a model. The preview shows a replay of the test session in the Omarchy theme.
