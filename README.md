# Team Task Manager (Full-Stack)

This is a complete assignment-ready **Team Task Manager** web app:

- **REST APIs** (Express)
- **Database** (SQLite)
- **Auth** (Signup/Login via JWT)
- **Role-based access** (Admin/Member)
- **Projects + team members**
- **Tasks** (create/assign/status/overdue)
- **Dashboard** (status counts + overdue)

## Run locally

From `team-task-manager/server`:

```bash
npm install
npm run db:seed
npm run dev
```

Open: `http://localhost:5179`

## Demo accounts

- Admin: `admin@taskflow.io` / `admin123`
- Member: `member@taskflow.io` / `member123`

## RBAC rules (implemented)

- **Admin**
  - Can list all users, all projects, all tasks
  - Can create/update/delete projects
  - Can create/update/delete any task, assign tasks to anyone
- **Member**
  - Can only see tasks in their projects; UI shows “My Tasks”
  - Can only edit tasks assigned to them
  - Cannot delete tasks/projects or view user list

