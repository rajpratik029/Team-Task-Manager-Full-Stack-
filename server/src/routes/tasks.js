import express from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { id } from "../lib/ids.js";
import { nowIso, todayIso } from "../lib/dates.js";

async function canAccessProject({ db, user, projectId }) {
  if (user.role === "admin") return true;
  const row = await db.get(
    "SELECT 1 AS ok FROM project_members WHERE project_id = ? AND user_id = ?",
    projectId,
    user.sub
  );
  return !!row;
}

export function tasksRoutes({ db }) {
  const router = express.Router();

  router.get("/", requireAuth, async (req, res) => {
    const user = req.user;
    const { status, projectId, assigneeId, q } = req.query;

    // Admin can see all tasks; members only tasks in projects they belong to.
    const where = [];
    const params = [];

    if (status && ["todo", "in_progress", "done"].includes(status)) {
      where.push("t.status = ?");
      params.push(status);
    }
    if (projectId) {
      where.push("t.project_id = ?");
      params.push(projectId);
    }
    if (assigneeId) {
      where.push("t.assignee_id = ?");
      params.push(assigneeId);
    }
    if (q) {
      where.push("(t.title LIKE ? OR COALESCE(t.description,'') LIKE ?)");
      params.push(`%${q}%`, `%${q}%`);
    }

    let sql = `
      SELECT t.id, t.title, t.description, t.project_id, t.assignee_id, t.priority, t.status,
             t.due_date, t.created_by, t.created_at, t.updated_at,
             p.name AS project_name, p.color AS project_color,
             u.name AS assignee_name, u.email AS assignee_email
      FROM tasks t
      JOIN projects p ON p.id = t.project_id
      LEFT JOIN users u ON u.id = t.assignee_id
    `;

    if (user.role !== "admin") {
      sql += " JOIN project_members pm ON pm.project_id = t.project_id ";
      where.push("pm.user_id = ?");
      params.push(user.sub);
    }

    if (where.length) sql += " WHERE " + where.join(" AND ");
    sql += " ORDER BY t.created_at DESC";

    const tasks = await db.all(sql, ...params);
    return res.json({ tasks, today: todayIso() });
  });

  router.post(
    "/",
    requireAuth,
    validate(
      z.object({
        body: z.object({
          title: z.string().min(1),
          description: z.string().optional().nullable(),
          projectId: z.string().min(1),
          assigneeId: z.string().optional().nullable(),
          priority: z.enum(["low", "medium", "high"]).default("medium"),
          dueDate: z.string().optional().nullable()
        })
      })
    ),
    async (req, res) => {
      // Admins can create tasks anywhere; members can only create within their projects.
      const { title, description, projectId, assigneeId, priority, dueDate } = req.validated.body;
      const user = req.user;

      const ok = await canAccessProject({ db, user, projectId });
      if (!ok) return res.status(403).json({ error: "Forbidden" });

      // Members can only assign to themselves; admins can assign anyone.
      let finalAssignee = assigneeId || null;
      if (user.role !== "admin") finalAssignee = user.sub;

      const task = {
        id: id("t"),
        title,
        description: description || null,
        project_id: projectId,
        assignee_id: finalAssignee,
        priority,
        status: "todo",
        due_date: dueDate || null,
        created_by: user.sub,
        created_at: nowIso(),
        updated_at: nowIso()
      };

      await db.run(
        `INSERT INTO tasks
         (id,title,description,project_id,assignee_id,priority,status,due_date,created_by,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        task.id,
        task.title,
        task.description,
        task.project_id,
        task.assignee_id,
        task.priority,
        task.status,
        task.due_date,
        task.created_by,
        task.created_at,
        task.updated_at
      );

      return res.status(201).json({ task });
    }
  );

  router.put(
    "/:id",
    requireAuth,
    validate(
      z.object({
        params: z.object({ id: z.string().min(1) }),
        body: z.object({
          title: z.string().min(1),
          description: z.string().optional().nullable(),
          projectId: z.string().min(1),
          assigneeId: z.string().optional().nullable(),
          priority: z.enum(["low", "medium", "high"]),
          status: z.enum(["todo", "in_progress", "done"]),
          dueDate: z.string().optional().nullable()
        })
      })
    ),
    async (req, res) => {
      const user = req.user;
      const taskId = req.validated.params.id;
      const body = req.validated.body;

      const existing = await db.get("SELECT * FROM tasks WHERE id = ?", taskId);
      if (!existing) return res.status(404).json({ error: "NotFound" });

      const ok = await canAccessProject({ db, user, projectId: existing.project_id });
      if (!ok) return res.status(403).json({ error: "Forbidden" });

      // Members can only edit tasks assigned to them, and cannot reassign.
      if (user.role !== "admin") {
        if (existing.assignee_id !== user.sub) return res.status(403).json({ error: "Forbidden" });
      }

      const finalAssignee = user.role === "admin" ? body.assigneeId || null : existing.assignee_id;

      await db.run(
        `UPDATE tasks
         SET title = ?, description = ?, project_id = ?, assignee_id = ?, priority = ?, status = ?, due_date = ?, updated_at = ?
         WHERE id = ?`,
        body.title,
        body.description || null,
        body.projectId,
        finalAssignee,
        body.priority,
        body.status,
        body.dueDate || null,
        nowIso(),
        taskId
      );

      const task = await db.get("SELECT * FROM tasks WHERE id = ?", taskId);
      return res.json({ task });
    }
  );

  router.delete("/:id", requireAuth, async (req, res) => {
    const user = req.user;
    const taskId = req.params.id;
    const existing = await db.get("SELECT * FROM tasks WHERE id = ?", taskId);
    if (!existing) return res.status(404).json({ error: "NotFound" });

    if (user.role !== "admin") return res.status(403).json({ error: "Forbidden" });

    await db.run("DELETE FROM tasks WHERE id = ?", taskId);
    return res.status(204).end();
  });

  return router;
}

