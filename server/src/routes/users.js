import express from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";

export function usersRoutes({ db }) {
  const router = express.Router();

  router.get("/", requireAuth, requireRole("admin"), async (_req, res) => {
    const users = await db.all(
      "SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC"
    );
    return res.json({ users });
  });

  return router;
}

