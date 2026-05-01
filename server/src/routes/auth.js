import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { id } from "../lib/ids.js";
import { nowIso } from "../lib/dates.js";

export function authRoutes({ db }) {
  const router = express.Router();

  router.post(
    "/signup",
    validate(
      z.object({
        body: z.object({
          name: z.string().min(1),
          email: z.string().email(),
          password: z.string().min(6),
          role: z.enum(["admin", "member"]).default("member")
        })
      })
    ),
    async (req, res) => {
      const { name, email, password, role } = req.validated.body;

      const existing = await db.get("SELECT id FROM users WHERE email = ?", email.toLowerCase());
      if (existing) return res.status(409).json({ error: "EmailAlreadyRegistered" });

      const password_hash = await bcrypt.hash(password, 10);
      const user = {
        id: id("u"),
        name,
        email: email.toLowerCase(),
        password_hash,
        role,
        created_at: nowIso()
      };

      await db.run(
        "INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        user.id,
        user.name,
        user.email,
        user.password_hash,
        user.role,
        user.created_at
      );

      const token = jwt.sign(
        { sub: user.id, role: user.role, name: user.name, email: user.email },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
      );

      return res.json({
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
      });
    }
  );

  router.post(
    "/login",
    validate(
      z.object({
        body: z.object({
          email: z.string().email(),
          password: z.string().min(1)
        })
      })
    ),
    async (req, res) => {
      const { email, password } = req.validated.body;
      const user = await db.get("SELECT * FROM users WHERE email = ?", email.toLowerCase());
      if (!user) return res.status(401).json({ error: "InvalidCredentials" });

      const ok = await bcrypt.compare(password, user.password_hash);
      if (!ok) return res.status(401).json({ error: "InvalidCredentials" });

      const token = jwt.sign(
        { sub: user.id, role: user.role, name: user.name, email: user.email },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
      );

      return res.json({
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
      });
    }
  );

  return router;
}

