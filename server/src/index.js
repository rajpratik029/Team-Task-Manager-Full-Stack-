import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import path from "path";
import { fileURLToPath } from "url";

import { openDb } from "./db/sqlite.js";
import { migrate } from "./db/migrate.js";
import { authRoutes } from "./routes/auth.js";
import { usersRoutes } from "./routes/users.js";
import { projectsRoutes } from "./routes/projects.js";
import { tasksRoutes } from "./routes/tasks.js";
import { dashboardRoutes } from "./routes/dashboard.js";

const PORT = Number(process.env.PORT || 5179);
const DB_PATH = process.env.DB_PATH || "./data.sqlite";
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5178";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const db = await openDb(DB_PATH);
  await migrate(db);

  const app = express();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(morgan("dev"));
  app.use(express.json({ limit: "1mb" }));
  app.use(
    cors({
      origin: CLIENT_ORIGIN,
      credentials: true
    })
  );

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRoutes({ db }));
  app.use("/api/users", usersRoutes({ db }));
  app.use("/api/projects", projectsRoutes({ db }));
  app.use("/api/tasks", tasksRoutes({ db }));
  app.use("/api/dashboard", dashboardRoutes({ db }));

  // Serve static client (single HTML)
  const publicDir = path.resolve(__dirname, "../../public");
  app.use(
    express.static(publicDir, {
      etag: false,
      lastModified: false,
      setHeaders(res) {
        res.setHeader("Cache-Control", "no-store");
      }
    })
  );
  app.get("*", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(path.join(publicDir, "index.html"));
  });

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Serving client from ${publicDir}`);
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

