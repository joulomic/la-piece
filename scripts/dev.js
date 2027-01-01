import { spawn } from "node:child_process";

const api = spawn(process.execPath, ["server.js"], { stdio: "inherit" });
const vite = spawn(
  process.execPath,
  ["./node_modules/vite/bin/vite.js", "--host", "--port", "5174"],
  { stdio: "inherit" },
);

function stop() {
  api.kill();
  vite.kill();
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
