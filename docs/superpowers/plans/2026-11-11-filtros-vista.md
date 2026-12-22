# Filtros por vista Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exponer catálogos de filtro por vista con alcance de acceso correcto y contrato estable para frontend.

**Architecture:** FastAPI controller delega en servicio y en los helpers de autorización/repositorio existentes. La carga de catálogos no disponibles devuelve arrays vacíos explícitos y no consulta tablas no mapeadas.

**Tech Stack:** Python, FastAPI, SQLAlchemy y pytest existentes.

**Spec:** `docs/superpowers/specs/2026-11-11-filtros-vista-design.md`

## Global Constraints

- No migraciones, dependencias nuevas ni consultas a tablas de actividad no existentes.
- Errores del endpoint: 403 `FILTER_SCOPE_DENIED`, 422 `FILTER_VIEW_INVALID`; DB conserva 503 existente.
- `cliente_id` es `cliente.id` interno.
- No inventar catálogo de máquinas/estados/años ni defaults de periodo.

## Review Focus

- Vista ausente, no permitida, eliminada o no existente debe compartir error 422 `FILTER_VIEW_INVALID`.
- Cliente inexistente o fuera de alcance debe compartir 403 `FILTER_SCOPE_DENIED`.
- Asignación completa con cero locales conserva autorización y devuelve 200 vacío.
- Permiso parcial solo habilita locales con acceso a la vista solicitada.
- Superadmin ve únicamente clientes activos y locales no eliminados de esa vista.

---

### Task 1: Backend endpoint and authorization

**Files:**
- Modify: `ascensores-hub-backend/src/core/error_codes.py`
- Modify: `ascensores-hub-backend/src/repositories/acceso_repository.py`
- Create: `ascensores-hub-backend/src/services/filtros_service.py`
- Create: `ascensores-hub-backend/src/controllers/filtros_controller.py`
- Modify: `ascensores-hub-backend/src/main.py`
- Test: `ascensores-hub-backend/tests/test_filters.py`

**Interfaces:** `GET /api/v1/filters?view=<code>&cliente_id=<internal int optional>` returns the response defined in the spec.

- [x] Add mocked HTTP tests for response contract, months by view, denied scopes, invalid and missing views.
- [x] Run `python -m pytest tests/test_filters.py -q` and confirm failures for the missing endpoint.
- [x] Implement active view validation, existing access reuse, complete-assignment empty scope preservation, and explicit empty future catalogs.
- [x] Run the targeted test file.

### Task 2: Shared frontend filters

**Files:** frontend shared filter hook and the existing controls that consume it.

- [x] Fetch by `view` and optional internal `cliente_id` through one shared hook.
- [x] Map `numero_documento` to the existing RUC presentation and keep existing BCP styling.
- [x] Handle empty machine/status/year catalogs using availability and content flags.

### Task 3: Activity views integration

**Files:** existing Terra emergency, preventive maintenance, and corrective maintenance screens.

- [x] Connect all three screens to the shared hook with their view codes.
- [x] Keep current controls and branding; verify loading, empty, client/location selection behavior.


## Verification

- Frontend: `npm run build` passed; targeted metadata and period tests passed (5 tests). Cache tests cover request deduplication, expiry, retries, in-flight invalidation, client isolation and preservation of server-provided period defaults.
- Backend: targeted filter and access tests passed (6 passed, 4 skipped); skipped PostgreSQL integration tests require an explicit disposable `TEST_DATABASE_URL`.
- Local OpenAPI exposes `/api/v1/filters`. Authentication and the five screens were not verified against a live PostgreSQL database in a browser.
