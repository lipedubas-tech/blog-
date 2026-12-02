import { createApp } from "./app.mjs";
const { app, tick } = createApp();
tick();
setInterval(tick, 60000).unref();
app.listen(Number(process.env.PORT || 4322), process.env.BIND || "127.0.0.1");
if (process.env.BACKUP_DIR) {
  const { backupDay } = await import("../scripts/maintenance.mjs");
  const config = {
    ...process.env,
    DB_PATH: process.env.DB_PATH || "private/archive.sqlite",
  };
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await backupDay(config);
    } catch {
      console.error(
        "Backup diário falhou. Verifique a chave, o volume e o espaço livre.",
      );
    } finally {
      running = false;
    }
  };
  await tick();
  setInterval(tick, 3600000).unref();
}
