import "dotenv/config";
import bcrypt from "bcryptjs";
import { openDb } from "./sqlite.js";
import { migrate } from "./migrate.js";
import { id } from "../lib/ids.js";
import { nowIso } from "../lib/dates.js";

const DB_PATH = process.env.DB_PATH || "./data.sqlite";

async function main() {
  const db = await openDb(DB_PATH);
  await migrate(db);

  // wipe
  await db.exec(`
    DELETE FROM project_members;
    DELETE FROM tasks;
    DELETE FROM projects;
    DELETE FROM users;
  `);

  const adminId = id("u");
  const memberId = id("u");

  const adminPass = await bcrypt.hash("admin123", 10);
  const memberPass = await bcrypt.hash("member123", 10);

  await db.run(
    "INSERT INTO users (id,name,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)",
    adminId,
    "Alex Chen",
    "admin@taskflow.io",
    adminPass,
    "admin",
    nowIso()
  );
  await db.run(
    "INSERT INTO users (id,name,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)",
    memberId,
    "Sam Rivera",
    "member@taskflow.io",
    memberPass,
    "member",
    nowIso()
  );

  const p1 = { id: id("p"), name: "Website Redesign", description: "Overhaul the company website", color: "#4f7ef8" };
  const p2 = { id: id("p"), name: "Mobile App v2", description: "Build the next version of our app", color: "#2dd98f" };

  for (const p of [p1, p2]) {
    await db.run(
      "INSERT INTO projects (id,name,description,color,created_by,created_at) VALUES (?,?,?,?,?,?)",
      p.id,
      p.name,
      p.description,
      p.color,
      adminId,
      nowIso()
    );
    await db.run(
      "INSERT INTO project_members (project_id,user_id,role,added_at) VALUES (?,?, 'member', ?)",
      p.id,
      adminId,
      nowIso()
    );
    await db.run(
      "INSERT INTO project_members (project_id,user_id,role,added_at) VALUES (?,?, 'member', ?)",
      p.id,
      memberId,
      nowIso()
    );
  }

  const tasks = [
    { title: "Design homepage hero section", project_id: p1.id, assignee_id: memberId, priority: "high", status: "in_progress", due_date: "2026-05-10" },
    { title: "Mobile responsive CSS", project_id: p1.id, assignee_id: memberId, priority: "low", status: "todo", due_date: "2026-05-05" },
    { title: "User authentication flow", project_id: p2.id, assignee_id: adminId, priority: "high", status: "todo", due_date: "2026-05-15" }
  ];

  for (const t of tasks) {
    await db.run(
      `INSERT INTO tasks
       (id,title,description,project_id,assignee_id,priority,status,due_date,created_by,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      id("t"),
      t.title,
      null,
      t.project_id,
      t.assignee_id,
      t.priority,
      t.status,
      t.due_date,
      adminId,
      nowIso(),
      nowIso()
    );
  }

  console.log("Seeded DB at", DB_PATH);
  console.log("Demo admin:  admin@taskflow.io / admin123");
  console.log("Demo member: member@taskflow.io / member123");
  await db.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

