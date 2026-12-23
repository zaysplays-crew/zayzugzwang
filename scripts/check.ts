// Runs typecheck, tests and build side by side; fails if any of them fails.
import { exec } from "node:child_process";

const results = await Promise.all(
  ["typecheck", "test", "build"].map(
    (name) =>
      new Promise<boolean>((resolve) => {
        exec(`npm run --silent ${name}`, (error, stdout, stderr) => {
          console.log(`\n--- ${name}: ${error ? "FAILED" : "ok"}\n${stdout}${stderr}`);
          resolve(!error);
        });
      }),
  ),
);
process.exit(results.every(Boolean) ? 0 : 1);
