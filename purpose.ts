import { stripTerminalSequences } from "@earendil-works/pi-tui";

const descriptions = new Map([
  ["bash", "Runs the shell command shown here."],
  ["powershell", "Runs the PowerShell command shown here."],
  ["write", "Saves the supplied content, replacing the file if it already exists."],
  ["edit", "Replaces the matching sections and leaves the rest of the file alone."],
  ["read", "Opens the file to inspect its contents."],
  ["grep", "Searches file contents for matching text."],
  ["find", "Finds files whose names match the pattern."],
  ["ls", "Lists the files and folders in this directory."],
  ["web_search", "Looks for relevant pages on the web."],
  ["web_fetch", "Retrieves a web page to inspect its contents."],
]);

export function supports(name: string) {
  return descriptions.has(name);
}

// Older sessions and providers that omit the note still get a local description.
// Only recognize simple commands. A pipeline or script may do something else.
function shell(command: string) {
  if (/[;&|\n<>$\x60()]/.test(command)) return;
  const [program, action, ...args] = command.trim().split(/\s+/);
  if (program === "git") {
    switch (action) {
      case "status": return "Shows which files have changed and which are ready to commit.";
      case "diff": return args.includes("--cached") || args.includes("--staged")
        ? "Shows the changes staged for the next commit."
        : "Compares versions of files to show the exact changes.";
      case "log": return "Shows the history of commits in this repository.";
      case "show": return "Displays a Git object, such as a commit and its changes.";
    }
  }
  if (["npm", "pnpm", "yarn", "bun"].includes(program) && action === "test")
    return "Runs the project's tests to see whether anything broke.";
  switch (program) {
    case "pwd": return "Shows which folder commands are running in.";
    case "ls": return descriptions.get("ls");
    case "rg": return action === "--files" ? "Lists files that can be searched." : descriptions.get("grep");
    case "grep": return descriptions.get("grep");
    case "cat": return "Prints the contents of the listed files.";
    case "head": return "Shows the beginning of the input.";
    case "tail": return "Shows the end of the input.";
    case "mkdir": return "Creates the requested directories.";
    case "rm": return "Deletes the specified files or directories.";
  }
}

export function describe(name: string, args: Record<string, unknown>) {
  const raw = args?.piExplanation;
  if (typeof raw === "string") {
    const clean = stripTerminalSequences(raw.slice(0, 1024))
      .replace(/[\p{Cc}\p{Bidi_Control}\s]+/gu, " ").trim();
    if (clean) return clean.length > 240 ? clean.slice(0, 239).trimEnd() + "…" : clean;
  }
  const command = args?.command;
  if (name === "bash" && typeof command === "string") return shell(command) ?? descriptions.get(name)!;
  return descriptions.get(name)!;
}
