// Vitest fails with "failed to find the runner" on Windows when the folder path
// starts with a lower-case drive letter, as VS Code terminals often have it.
import { spawnSync } from "node:child_process";

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const run = spawnSync(
  process.execPath,
  ["node_modules/vitest/vitest.mjs", "run", ...process.argv.slice(2)],
  { cwd, stdio: "inherit" },
);
process.exit(run.status ?? 1);
