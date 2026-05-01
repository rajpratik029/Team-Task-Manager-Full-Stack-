import express from "express";
import { requireAuth } from "../middleware/auth.js";
import { todayIso } from "../lib/dates.js";

export function dashboardRoutes({ db }) {
  const router = express.Router();

  router.get("/", requireAuth, async (req, res) => {
    const today = todayIso();
    const user = req.user;

    let tasks;
    if (user.role === "admin") {
      tasks = await db.all("SELECT id, status, due_date FROM tasks");
    } else {
      tasks = await db.all(
        `
        SELECT t.id, t.status, t.due_date
        FROM tasks t
        JOIN project_members pm ON pm.project_id = t.project_id
        WHERE pm.user_id = ?
        `,
        user.sub
      );
    }

    const total = tasks.length;
    const done = tasks.filter((t) => t.status === "done").length;
    const inProgress = tasks.filter((t) => t.status === "in_progress").length;
    const overdue = tasks.filter((t) => t.due_date && t.due_date < today && t.status !== "done").length;

    return res.json({ today, stats: { total, done, inProgress, overdue } });
  });

  return router;
}

