# Integration Notes: what was kept, extended and replaced

This note records how the earlier version of the project relates to the code that is
submitted. It exists for three reasons: to make the individual viva easier, to support the
AI-use disclosure in the report, and to prevent anyone from assuming a file was rewritten
without cause.

## 1. Files kept as they were

| File | Note |
|---|---|
| `config/db.js` | Unchanged. The Mongoose connection with its startup failure handling. |
| `public/admin.html` | Unchanged. The administrator login page, including its inline styles and the call to `POST /api/admin/login`. |
| `models/*.js` field names | The names `itemName`, `studentName`, `contactEmail`, `studentId`, `type` (`Lost`/`Found`) and `status` (`Active`/`Claimed`/`Returned`) are unchanged, so the existing data remains readable. |

## 2. Files extended

| File | What changed | Why |
|---|---|---|
| `package.json` | Added `multer`; added `seed`, `selfcheck`, `migrate` and `migrate:dry` scripts; filled in the author and description | Image upload is required by the brief; the scripts make the project reproducible |
| `.gitignore` | Added `uploads/*`, logs and editor folders | Uploaded photos must not be committed |
| `models/user.js` | Length and email constraints; `toSafeJSON()` helper | Stops a malformed record reaching the database, and guarantees the password hash is never serialised |
| `models/item.js` | Added `category` (required enum of twelve values), `imageUrl`, `claimCount`; added three indexes | Category is required by the brief and was the one field missing from the original model; the indexes support the new search and filter queries |
| `models/claim.js` | Added `proofDetails`, `reviewNote`, `reviewedAt`; changed the unique index to a partial index | Proof details support verification; the partial index allows a student to claim again after a rejection, which the original unique index blocked permanently |
| `server.js` | Mounted the item, claim and admin routers; added security headers, a 404 handler and a central error handler; regenerates the session id on admin login; exports the app so it can be tested | The original server started listening as soon as it was required, which made automated testing impossible |
| `routes/authRoutes.js` | Added field validation, a rate limiter, a uniform login error, and `GET /api/auth/me` | Security hardening; the session fields (`studentId`, `studentName`) are unchanged |
| `routes/itemRoutes.js` | Added search, filters, sorting and pagination; `GET /api/items/meta`; `GET /api/items/mine/stats`; update, delete and status routes; category and image handling; duplicate detection | The original exposed only `POST /api/items/report`, `GET /api/items` and `GET /api/items/my-items`, with no category and no filters |
| `routes/claimRoutes.js` | Kept the same workflow and states; added validation, the ownership check on review, closing the competing claims on approval, and withdrawal | The original workflow was sound; these changes close the gaps found in testing |

## 3. Files replaced, and why

These are the files whose earlier versions were not carried forward. Each was replaced
because it was missing a feature the brief requires, or because it called endpoints that no
longer exist.

| Earlier file | Replaced by | Reason |
|---|---|---|
| `index.html` | `public/index.html`, `public/js/home.js` | No category or location filter, and search was client-side over already-rendered cards, so it could not search the database |
| `script.js` | `public/js/home.js`, `public/js/item.js`, `public/js/report.js` | Monolithic 598-line script with global functions; split into modules so each page loads only what it needs |
| `style.css` | `public/css/style.css` | Kept the same palette and the `CampusFind` branding, rebuilt with design tokens, a mobile-first grid and the badge, chart and table styles the new pages need |
| `auth.js`, `auth.css` | `public/js/auth.js`, `public/login.html`, `public/register.html` | Serves both the login and registration pages from one module |
| `student-dashboard.html` | `public/student-dashboard.html`, `public/js/dashboard.js` | Added the claims review panel and the charts tab |
| `admin-dashboard.html` | `public/admin-dashboard.html`, `public/js/admin.js` | The earlier page computed its nine counters on the client from the full item list and had no charts; the new page reads `/api/admin/stats`, which runs the aggregation on the server |
| `admin-2.html` | not used | A second copy of the administrator login page; identical in purpose to `public/admin.html`, which was kept |
| `itemRoutes.js`, `claimRoutes.js`, `authRoutes.js` (earlier versions) | `routes/*` as described in section 2 | Same reasoning as the table above |

## 4. Endpoint changes to be aware of

The interface and the API were changed together, so the application is consistent. If an
earlier page is ever restored, these calls must be updated first.

| Earlier endpoint | Current endpoint |
|---|---|
| `POST /api/items/report` | `POST /api/items` |
| `GET /api/items/my-items` | `GET /api/items/mine` |
| `GET /api/claims/my-claims` | `GET /api/claims/mine` |
| `POST /api/claims/:itemId` | `POST /api/claims` with `itemId` in the body |
| `PATCH /api/claims/:claimId/review` | `PATCH /api/claims/:id` with `status` in the body |
| `PATCH /api/claims/:claimId/returned` | `PATCH /api/items/:id/status` with `status: "Returned"` |
| `GET /api/claims/admin/all` | `GET /api/admin/claims` |
| `PATCH /api/claims/admin/:claimId/review` | `PATCH /api/claims/:id` (the administrator is authorised on this route) |
| `GET /api/auth/session` | `GET /api/auth/me` (the admin session check stays at `GET /api/admin/session`) |

## 5. Migrating an existing database

The earlier `Item` model had no `category`, and `category` is now required. Records written
before this change would display as "undefined" and would not appear under any category
filter. Two options:

```bash
# Option 1: rebuild the sample data (destroys existing records)
npm run seed

# Option 2: keep existing records and fill in the missing fields
npm run migrate:dry    # report what would change, writes nothing
npm run migrate        # apply the changes
```

The migration sets `category` to `"Other"` on records that have none, sets `imageUrl` to an
empty string, and rebuilds `claimCount` from the claims collection so the real number is
preserved rather than reset to zero. It also fills in `proofDetails`, `reviewNote` and
`reviewedAt` on existing claims, and `department` on existing students.

## 6. Statement for the viva

The data model, the route structure and the earlier interface were written by me. The
changes recorded above were made to satisfy the project brief and were reviewed and tested
before submission. Every file in this repository has been read, run and verified, and the
automated checks in `npm run selfcheck` reproduce the main flows on demand.
