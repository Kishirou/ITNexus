# ITNexus part 2: incidents, planned maintenance, guides

Four people build this at the same time in separate worktrees. This file and the types in `src/lib/api.ts` are the agreement. Do not change either; if something cannot work, do the smallest sensible thing and say so in your report.

## House rules
- Read the existing code first and write in its style: small files, few comments that say why, no new dependencies, no framework changes.
- Server: Express 5, zod via `parse()`, `httpError()`, `wrap()`, `tx()`; the clock is `req.app.locals.now()` (never `new Date()` for "now"); changes by staff that matter are written with `audit()`; user text is only ever sent as JSON; ids go through `toId()`.
- All of `/api/staff/*` is behind login already, `/api/admin/*` behind admin. Use `requireRole('admin')` for admin-only routes under staff.
- Visitors must never learn about hidden services (is_public = 0), private notes, staff usernames, drafts or non-public incidents/maintenance.
- The site must work on plain http: no `crypto.randomUUID`, no `navigator.clipboard` without the fallback in `src/lib/copy.ts`. No inline scripts (CSP).
- Frontend: Tailwind tokens from `src/index.css` (`bg-card text-ink text-muted bg-soft border-line bg-alert text-alert-ink bg-maint text-maint-ink hero` …), components from `src/components/ui.tsx`, data with `useLive`, texts only from `t.…`. Light and dark, 360 px wide phones without sideways scrolling, targets at least 44 px, labels on every field, visible errors (`Hint`). Indonesian is the main language, natural and plain ("Anda"); English is short and plain. No emoji, no em dashes.
- Tests: `cd server && TEST_DB=<yours> npx vitest run tests/<yours>.test.js`. Write the test first and see it fail. Look at `tests/services.test.js`, `tests/reports.test.js`, `tests/fakes.js` for the pattern. Run the whole server suite before you finish. Frontend: `npm run lint` and `npm run build` must be clean.
- Only touch your own files (below). Commit on your branch; do not merge, push, or touch other worktrees, and do not start servers on ports 8080, 8091 or 8099.

## Incidents (server: person A)
Files: `server/src/incidents/*`, `server/src/reports/{service,public-routes,staff-routes}.js`, `server/tests/incidents.test.js`.
- `GET /api/staff/incidents` → `IncidentList`: `open` newest first, `solved` last 20, `maintenance` from `staffMaintenance(pool, now)` exported by `../maintenance/service.js` (person B writes it: `StaffMaintenance[]`, running or to come, soonest first. Until merged, use a local stub with that name and signature in that file).
- `POST /` `{title, serviceIds (≥1), status looking|fixing, text, isPublic, reportIds}` creates it with its first update. `GET /:id`, `PATCH /:id {title?, serviceIds?, isPublic?}`, `POST /:id/updates {text, status}`, `PUT /:id/reports {add, remove}` (only what changed), `DELETE /:id` (admin; reports stay). All but delete return `{incident: IncidentDetail}`; `updates` newest first, with `author` for staff.
- `candidates`: reports attached to it, plus unsolved reports that belong to no incident. Attached first, then `related` (service is one of the incident's), then the rest, newest first, at most 50.
- Attaching a report: it stops waiting for an answer (`waiting = 0`), and `received` becomes `fixing`. A solved report or one that belongs to another open incident cannot be attached (skip it silently). Detaching only removes the link.
- An update with status `solved` closes the incident (`solved_at`) and solves every attached unsolved report (use `setStatus`, `waiting = 0`). A solved incident takes no more updates or report changes (409 `closed`), but title/visibility may be edited.
- A visitor reply on an attached open report sets `waiting = 1` as before and keeps the link. A reply that reopens a solved report also clears `incident_id`.
- `reportDetail().incident`: PublicIncident for both sides, also when the incident is not public (the reporter was connected on purpose), service names still filtered to public ones, updates without `author`.
- Public: `GET /api/public/incidents/:id` → `{incident: PublicIncident}` only when `is_public` (else 404), also when solved. `POST /:id/affected {visitor}` (use `util/visitor.js`) counts a browser once, answers `{affected}`; 409 `closed` when solved.
- `publicIncidents(pool)`: open and public ones. An incident whose services are all hidden is still shown if `is_public` (staff chose that), with `services: []`. `affected` = rows in `incident_affected`.
- `openIncidentByService(pool)`: for the Overview, all open incidents (public or not), newest wins.

## Planned maintenance and guides (server: person B)
Files: `server/src/maintenance/*`, `server/src/guides/*`, `server/src/services/{service,poller,routes}.js`, `server/tests/maintenance.test.js`, `server/tests/guides.test.js`.
- Maintenance: `POST /api/staff/maintenance`, `PUT /:id` (both `MaintenanceBody`, → `{maintenance}`), `POST /:id/end` (running: `ends_at = now`), `DELETE /:id`. `endsAt` must be after `startsAt` and in the future (field errors on `endsAt`); at most 14 days long; ≥ 1 service. Times are ISO strings with a zone. Ended maintenance cannot be edited (409 `closed`).
- While it runs, its services show `maintenance` unless a status was set by hand (`manual_state` still wins). So `effectiveState` and every query that feeds it (list, getService, poller) need to know; the poller must not alert "down" for them, and days count as maintenance. A service that is still down after the end alerts as usual. Creating, editing, ending or deleting refreshes the state of the affected services at once (see `settle` in services/routes.js).
- `publicMaintenance(pool, now)` → `Maintenance[]`: public, not ended, `active` = running now, service names of public services only. `staffMaintenance(pool, now)` → `StaffMaintenance[]`, same but all.
- Guides: public `GET /api/public/guides` → `{items: GuideRow[]}`, `GET /:id` → `{guide: Guide}`, `POST /:id/helped {visitor}` → `{helped}` (a browser counts once), `GET /:id/pictures/:pid` (as `sendReportFile` does, but cacheable for a day). Only public guides (404 otherwise). A guide about a hidden service is not shown to visitors at all.
- Staff: `GET /api/staff/guides` (drafts too), `GET /:id`, `POST`, `PUT /:id` (`GuideBody`; replaces all steps in one transaction and deletes pictures no step uses), `DELETE /:id`, `POST /:id/pictures` (raw PNG/JPG ≤ 5 MB, at most 10 per guide, → `{pictureId}`), `GET /:id/pictures/:pid`. Title and every step need Indonesian text; English optional (empty → stored NULL, returned `''`). A public guide needs ≥ 1 step; a draft may have none. ≤ 20 steps. `pictureId` must belong to that guide. `category` must be one of the settings' categories or null (a category removed later is fine to keep).
- `publicGuides(pool, {limit})`: most helped first, then newest. `helped` = rows in `guide_helped`.
- Deleting a service would turn its guides into "all services" guides, so first set `is_public = 0` on them.

## Incident and maintenance screens (person C)
Files: `src/pages/{IncidentsPage,MaintenancePage,IncidentPage,StatusPage,OverviewPage,MyReportPage}.tsx`, new components you need, `src/lib/strings/incidents.ts`, and in `src/pages/ReportsPage.tsx` a line that links to the report's incident.
Mockups (HTML with inline styles; follow the layout and wording): `/home/claude/pulih-mock/project/{Incidents,Maintenance,Incident,Main,MyReport,Phone}.dc.html`.
- `/staff/incidents`: list left (Now, Planned, Earlier), detail right, like ReportsPage (phone: one at a time). "New incident" and "Plan maintenance" buttons. `/staff/incidents?service=ID` opens the new-incident form with that service chosen and a title suggested. The detail has: post an update (text + "now it is" looking/fixing, *Post update* and *Post and close*), the timeline, how many are affected, visibility and title editing, attach reports with checkboxes. Admin can delete. Closing says how many reports it will solve.
- `/staff/maintenance/new` and `/staff/maintenance/:id`: the form with live preview and "what happens by itself"; end now / delete with a confirm. `<input type="date|time">` are in the browser's zone; send ISO. An end time earlier than the start means the next day.
- `/incidents/:id`: public timeline and "It affects me too" (remember in `store` that this browser pressed it; use `visitorId()`), solved state.
- StatusPage: an orange card per open incident (title, latest update, time, "All updates", me too button), a blue card per running or planned maintenance, the "Try this first" list from `guides`. A problem service that an open incident already covers must not also get the automatic orange card.
- OverviewPage hero: when a service is down and has no `incidentId`, the button starts an incident (`/staff/incidents?service=ID`); when it has one, it opens it. Never start one automatically.
- MyReportPage: when `report.incident` is set, show its title and updates above the conversation.

## Guide screens (person D)
Files: `src/pages/{GuidesPage,GuidePage,StaffGuidesPage,ReportFormPage}.tsx`, new components you need, `src/lib/strings/guides.ts`.
Mockups: `/home/claude/pulih-mock/project/{Guides,Guide,GuidesStaff,Report}.dc.html`.
- `/guides`: search (title, both languages) and groups: all services first, then per service. `/guides/:id`: numbered steps with pictures; "Did this fix it?" Yes counts once per browser (`visitorId()`), No opens `/report` with the service chosen (router state `{serviceId}`).
- `/staff/guides` and `/staff/guides/:id` (`new` for a new one): list with Public/Draft and helped count; editor with title, service, category, steps (add, remove, move up/down, a picture each), English fields folded away behind one switch, *Show to visitors*, Save, delete with confirm, "See it as a visitor" when public. Pictures go through `preparePicture()`; a new guide must be saved (as a draft) before a picture can be uploaded, so do that for the user without losing their text. Warn before leaving with unsaved changes (`beforeunload`).
- ReportFormPage: once a service or category is chosen, show up to 3 fitting public guides in the purple card on the side ("This may fix it now"): service matches or is "all services", category matches or is null; best match first. Open them in a new tab so the typed report is not lost.
