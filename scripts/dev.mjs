// Serve the built public site and the ateliê from the same origin for local review.
import { spawnSync } from "node:child_process";
import { createApp } from "../server/app.mjs";
const built = spawnSync(
  process.execPath,
  ["node_modules/astro/bin/astro.mjs", "build"],
  { stdio: "inherit" },
);
if (built.status !== 0) process.exit(built.status || 1);
const args = process.argv.slice(2),
  port =
    Number(args[args.indexOf("--port") + 1]) ||
    Number(process.env.PORT) ||
    4321;
const { app } = createApp({
  ...process.env,
  ADMIN_ORIGIN: process.env.ADMIN_ORIGIN || "http://localhost:" + port,
});
app.listen(port, "0.0.0.0");
