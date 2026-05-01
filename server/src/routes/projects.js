import express from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { id } from "../lib/ids.js";
import { nowIso } from "../lib/dates.js";

export function projectsRoutes({ db }) {
  const router = express.Router();

  // List projects (admin: all, member: only those they belong to)
  router.get("/", requireAuth, async (req, res) => {
    const userId = req.user.sub;
    if (req.user.role === "admin") {
      const projects = await db.all(
        "SELECT id, name, description, color, created_by, created_at FROM projects ORDER BY created_at DESC"
      );
      return res.json({ projects });
    }

    const projects = await db.all(
      `
      SELECT p.id, p.name, p.description, p.color, p.created_by, p.created_at
      FROM projects p
      JOIN project_members pm ON pm.project_id = p.id
      WHERE pm.user_id = ?
      ORDER BY p.created_at DESC
      `,
      userId
    );
    return res.json({ projects });
  });

  router.post(
    "/",
    requireAuth,
    requireRole("admin"),
    validate(
      z.object({
        body: z.object({
          name: z.string().min(1),
          description: z.string().optional().nullable(),
          color: z.string().min(1).default("#4f7ef8"),
          memberIds: z.array(z.string()).optional().default([])
        })
      })
    ),
    async (req, res) => {
      const { name, description, color, memberIds } = req.validated.body;
      const project = {
        id: id("p"),
        name,
        description: description || null,
        color,
        created_by: req.user.sub,
        created_at: nowIso()
      };

      await db.run(
        "INSERT INTO projects (id, name, description, color, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        project.id,
        project.name,
        project.description,
        project.color,
        project.created_by,
        project.created_at
      );

      // Ensure creator is always a member
      const uniqueMembers = Array.from(new Set([req.user.sub, ...(memberIds || [])]));
      const addedAt = nowIso();
      for (const uid of uniqueMembers) {
        await db.run(
          "INSERT OR IGNORE INTO project_members (project_id, user_id, role, added_at) VALUES (?, ?, 'member', ?)",
          project.id,
          uid,
          addedAt
        );
      }

      return res.status(201).json({ project });
    }
  );

  router.put(
    "/:id",
    requireAuth,
    requireRole("admin"),
    validate(
      z.object({
        params: z.object({ id: z.string().min(1) }),
        body: z.object({
          name: z.string().min(1),
          description: z.string().optional().nullable(),
          color: z.string().min(1),
          memberIds: z.array(z.string()).optional()
        })
      })
    ),
    async (req, res) => {
      const projectId = req.validated.params.id;
      const { name, description, color, memberIds } = req.validated.body;

      const existing = await db.get("SELECT id FROM projects WHERE id = ?", projectId);
      if (!existing) return res.status(404).json({ error: "NotFound" });

      await db.run(
        "UPDATE projects SET name = ?, description = ?, color = ? WHERE id = ?",
        name,
        description || null,
        color,
        projectId
      );

      if (Array.isArray(memberIds)) {
        // Replace membership list (creator stays member)
        const uniqueMembers = Array.from(new Set([req.user.sub, ...memberIds]));
        await db.run("DELETE FROM project_members WHERE project_id = ?", projectId);
        const addedAt = nowIso();
        for (const uid of uniqueMembers) {
          await db.run(
            "INSERT OR IGNORE INTO project_members (project_id, user_id, role, added_at) VALUES (?, ?, 'member', ?)",
            projectId,
            uid,
            addedAt
          );
        }
      }

      const project = await db.get(
        "SELECT id, name, description, color, created_by, created_at FROM projects WHERE id = ?",
        projectId
      );
      return res.json({ project });
    }
  );

  router.delete("/:id", requireAuth, requireRole("admin"), async (req, res) => {
    const projectId = req.params.id;
    const existing = await db.get("SELECT id FROM projects WHERE id = ?", projectId);
    if (!existing) return res.status(404).json({ error: "NotFound" });

    await db.run("DELETE FROM projects WHERE id = ?", projectId);
    return res.status(204).end();
  });

  return router;
}

