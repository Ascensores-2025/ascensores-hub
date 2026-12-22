# Local security implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox syntax for tracking.

**Goal:** Complete local authentication, normalized permissions, sessions and audit using the approved nine-table model.

**Architecture:** FastAPI controllers call services using a SQLAlchemy Session supplied per request. Services own commits and rollback; business repositories use SQLAlchemy expressions only. SQL files are reserved for DDL migrations.

**Tech Stack:** Python, FastAPI, SQLAlchemy 2, psycopg 3, PostgreSQL, Argon2, pytest.

**Spec:** [Approved design](../../security-local-design.md).

## Global constraints

- Nine snake_case security tables, model columns in Spanish snake_case.
- Local password hash on usuario; no Cognito dependency.
- Multi-client complete/partial assignments, no permissions for unassigned clients.
- Inactivity 20 minutes and configurable absolute expiry; reads do not prolong activity.
- Mutations and successful audit records commit atomically; preserve revoked sessions.
- No business SQL files or SQL strings in Python queries.
- No execution against the existing database; verification uses a temporary isolated schema.

## Review focus

- Local from another client must never be assigned or queried through that assignment.
- Changing partial/complete, role, account, client, view and assignment states takes effect immediately.
- Failed mutations cannot commit data without audit; denials remain auditable.
- Multi-client users must not collapse into one client in session responses.
- Legacy data requires an explicit mapping; legacy endpoints must fail closed on unresolved scopes.

## Task 1: Persistence (delegated)

Files: src/models/security.py, migrations/002_security.sql, tests/test_security_models.py.
Interfaces: SQLAlchemy Base and nine classes Rol, Usuario, UsuarioCliente, Vista, AccesoVista, Local, Cliente, Sesion, AuditLogs. Fields follow the approved model. usuario adds nullable contrasena_hash. IDs are text, dates aware, audit detalle JSONB.
- [x] Write model constraints tests, observe missing feature, implement mappings and migration.
- [x] Preserve baseline tables as legacy_cliente and legacy_sesion when names conflict. Never delete existing data.
- [x] Check unique keys, FKs, checks and indexes; test on PostgreSQL.

## Task 2: Administration (delegated)

Files: src/schemas/security.py, src/services/security_admin_service.py, src/controllers/security_controller.py, tests/test_security_admin.py.
Interfaces: consumes models above, Database/CurrentUser from dependencies, record_event(db,user,accion,resultado,entidad=None,id_registro=None,detalle=None), require_admin(db,user). Principal fields id_usuario,id_sesion,nombre_usuario,nombre_completo,codigo_rol.
- [x] Write tests for cross-client local denial, complete/partial transition and forbidden non-admin.
- [x] Implement CRUD/list for roles/views/clients/locals/users/assignments/accesses and paged audit reads.
- [x] Lock mutation records, audit before commit, revoke account sessions when required. Do not delete historical rows.

## Task 3: Queries and demo (delegated)

Files: src/repositories/portal_repository.py, src/services/portal_service.py, src/controllers/portal_controller.py, src/models/activity.py, scripts/seed_demo.py; remove src/repositories/sql.py and queries/*.sql.
Interfaces: SQLAlchemy db Session; principal above; access_service.authorized_locations(db,user,view,client_id=None) returns list of Local objects (global admin also returns locals); access_service.visible_clients(db,user) returns Cliente objects. Legacy activity endpoints keep existing activity schemas; client/user admin routes move to security_controller.
- [x] Replace business SQL with SQLAlchemy expressions for every remaining activity read and seed write.
- [x] Resolve old activity client/name against new locals; deny unresolved scopes.
- [x] Make demo seeding use normalized security tables and activity tables; deterministic IDs only for explicitly fictitious demo data.
- [x] Delete only obsolete business query files through apply_patch; keep DDL migrations.

## Task 4: Integration (root)

Files: config/database.py, services/auth_service.py, services/access_service.py, services/audit_service.py, schemas/auth.py, controllers/auth_controller.py, controllers/dependencies.py, models/usuario_portal.py, main.py, scripts/bootstrap_admin.py, scripts/import_legacy_security.py, tests/conftest.py, tests/test_security_flow.py, readme.md, settings/dependencies.
- [x] Build isolated PostgreSQL test harness; add end-to-end test before implementation.
- [x] Install dependencies, implement SQLAlchemy connection/session dependencies and DDL migration runner.
- [x] Implement local login, session validation/revocation, interaction endpoint, current permission checks, denied audit and bootstrap.
- [x] Provide explicit legacy importer accepting local-ID mappings; preserve passwords and partial grants, revoke old sessions, never run automatically.
- [x] Verify HTTP validation does not expose passwords; validate create/admin/login/scope/deny/revoke/audit and transaction rollback.
- [x] Review delegated code and run full PostgreSQL-backed pytest suite. Document endpoints, migration, demo and limitations.

## Execution ledger

Ruling: execute in current folder, because there is no Git repository and user explicitly requested implementation here; no commits/worktree operations available.
Ruling: user approval and explicit request for smaller agents authorize execution without another approval prompt.
Ruling: business-domain tables remain as legacy read projections; normalize security now and filter projections using current normalized assignments.

Verification: full PostgreSQL-backed suite: 48 passed (one upstream Starlette/httpx deprecation warning). Compileall and OpenAPI generation succeeded. Only migrations/001_initial.sql and migrations/002_security.sql remain as SQL source files. Existing application database not migrated.
