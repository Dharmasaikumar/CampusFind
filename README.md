# CampusFind - Campus Lost and Found Portal

A full-stack web application for reporting, searching and recovering lost items on a
university campus. Built for the **Web Technology and Internet Programming - Individual
Project** at Sai University (B.Tech Computer Science, Academic Year 2026-2027).

Students can report a lost item or an item they found, search and filter every listing,
submit a claim on someone else's listing, and track what happens to that claim. The
portal administrator gets a dashboard with statistics, charts and moderation tools.

---

## 1. Features

### Core requirements

| # | Requirement | Where it is implemented |
|---|---|---|
| 1 | Home page with recent items and search | `public/index.html`, `public/js/home.js` |
| 2 | Registration, login, logout, protected access | `routes/authRoutes.js`, `public/login.html`, `public/register.html` |
| 3 | Lost and found report form (name, category, description, location, date, optional image) | `routes/itemRoutes.js`, `public/report-item.html` |
| 4 | Search and filters (keyword, category, location, type) | `GET /api/items`, `public/js/home.js` |
| 5 | Claim management (submit, review, approve, reject, status) | `routes/claimRoutes.js`, `public/js/item.js` |
| 6 | Student dashboard (own listings and claims) | `public/student-dashboard.html`, `public/js/dashboard.js` |
| 7 | Admin dashboard (listings, claims, statuses, statistics) | `routes/adminRoutes.js`, `public/admin-dashboard.html` |

### Additional feature

**Dashboard charts.** Both dashboards draw charts from MongoDB aggregation pipelines:
items by category, items by campus location, status split, lost-versus-found split, and a
monthly trend line. The charts are hand-written inline SVG in `public/js/charts.js` - no
charting library and no CDN - so they work offline and the rendering code can be explained
during the viva.

### Visual design

The interface uses a dark **liquid-glass** theme: frosted translucent panels
(`backdrop-filter`), gradient glows, and 3D depth. A floating 3D card scene sits in the
home-page hero, and listing, statistic and chart cards tilt toward the pointer with a moving
highlight. The effects live in `public/js/fx.js` (about 140 lines, no library) and
`public/css/style.css`. They switch off automatically for users who prefer reduced motion,
and the tilt is skipped on touch screens. The layout remains mobile-first and responsive.

### Secondary extras

- **Duplicate-item alert.** When a report is saved, `POST /api/items` looks for a similar
  active listing and returns it as `possibleDuplicates`; the form warns the student.
- **Date sorting.** `?sort=newest|oldest|name|recent` on the listing endpoint.

---

## 2. Technology stack

| Layer | Technology |
|---|---|
| Front end | HTML5 (semantic), CSS3 (grid, flexbox, custom properties), JavaScript ES6 modules |
| Back end | Node.js 18+, Express.js 5 |
| Database | MongoDB with Mongoose 9 |
| Authentication | `express-session` cookie sessions, `bcryptjs` password hashing |
| File upload | `multer` (item photos, 3 MB limit, image types only) |
| API testing | Postman (29 requests in 5 folders) |
| Version control | Git and GitHub |
| Deployment | Any Node host - Render, Railway or Cyclic (see section 8) |

---

## 3. Project structure

```
campus-lost-found/
├── server.js                 Express app, session config, admin login, page routes
├── package.json
├── .env.example              Copy to .env and fill in
├── config/
│   └── db.js                 Mongoose connection
├── models/
│   ├── user.js               Student account (bcrypt hash only)
│   ├── item.js               Lost/found listing + category & location enums
│   └── claim.js              Claim on a listing
├── routes/
│   ├── authRoutes.js         /api/auth      register, login, logout, me
│   ├── itemRoutes.js         /api/items     CRUD, search, filters, stats
│   ├── claimRoutes.js        /api/claims    submit, review, approve, withdraw
│   └── adminRoutes.js        /api/admin     stats, moderation, students
├── middleware/
│   ├── auth.js               requireStudent, requireAdmin, admin password check
│   ├── upload.js             multer image upload
│   ├── rateLimit.js          in-memory rate limiter
│   └── error.js              ApiError, asyncHandler, 404 and error handler
├── utils/
│   └── validators.js         Field validation, regex escaping, injection guard
├── seed/
│   └── seed.js               3 students, 12 item records, 3 claims
├── scripts/
│   └── selfcheck.js          End-to-end API self test
├── postman/
│   └── CampusFind.postman_collection.json
├── public/                   Front end served by Express
│   ├── index.html            Home: hero, search, recent listings
│   ├── login.html
│   ├── register.html
│   ├── report-item.html      Report / edit form
│   ├── item.html             Item detail + claim form
│   ├── student-dashboard.html
│   ├── admin.html            Admin login
│   ├── admin-dashboard.html  Admin stats, charts, moderation
│   ├── css/style.css         Shared responsive glass-theme stylesheet
│   └── js/                   ES modules: api, ui, fx, charts, home, auth, report, item, dashboard, admin
├── uploads/                  Uploaded item photos (git-ignored)
└── docs/                     Report (PDF-ready .docx), figures, INTEGRATION_NOTES.md
```

---

## 4. Getting started

### Prerequisites

- Node.js 18 or newer
- MongoDB running locally, or a free MongoDB Atlas cluster

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Create your environment file
cp .env.example .env
#    then edit .env and set MONGO_URI, ADMIN_PASSWORD and SESSION_SECRET

# 3. Load the sample data (3 students, 12 items, 3 claims)
npm run seed

# 4. Start the server
npm start
```

Open <http://localhost:3001>.

If you already have data from an earlier version of this project, do **not** run the seed
script on it - that clears every collection. Run the migration instead, which fills in the
fields that were added later (`category`, `imageUrl`, `claimCount`) without deleting
anything:

```bash
npm run migrate:dry    # report what would change, writes nothing
npm run migrate        # apply the changes
```

### Demo accounts created by the seed script

| Role | Email | Password |
|---|---|---|
| Student | dharmasaikumar.p-29@scds.saiuniversity.edu.in | `Campus@2026` |
| Student | ananya.rao@scds.saiuniversity.edu.in | `Campus@2026` |
| Student | rahul.menon@scds.saiuniversity.edu.in | `Campus@2026` |
| Admin | - | value of `ADMIN_PASSWORD` in `.env` |

---

## 5. Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URI` | yes | MongoDB connection string |
| `PORT` | no | HTTP port, default `3001` |
| `SESSION_SECRET` | yes | Signs the session cookie - use a long random string |
| `ADMIN_PASSWORD` | yes* | Portal administrator password |
| `ADMIN_PASSWORD_HASH` | no | A bcrypt hash; preferred over `ADMIN_PASSWORD` |
| `NODE_ENV` | no | Set to `production` on the host (enables secure cookies) |
| `MAX_UPLOAD_MB` | no | Image size limit, default `3` |

\* One of `ADMIN_PASSWORD` or `ADMIN_PASSWORD_HASH` must be set. To generate a hash:

```bash
node -e "console.log(require('bcryptjs').hashSync('your-password', 10))"
```

Never commit `.env` - it is already listed in `.gitignore`.

---

## 6. API reference

Base URL: `http://localhost:3001`. All responses use
`{ "success": true|false, "message": "...", "data": { ... } }`.
Student endpoints require the session cookie set by login.

### Authentication - `/api/auth`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/register` | public | Create a student account |
| POST | `/login` | public | Start a session |
| POST | `/logout` | student | Destroy the session |
| GET | `/me` | student | Current student profile |

### Items - `/api/items`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | public | List with `q`, `category`, `location`, `type`, `status`, `sort`, `page`, `limit` |
| GET | `/meta` | public | Categories, locations, types, statuses, sort options |
| GET | `/mine` | student | My own listings |
| GET | `/mine/stats` | student | Aggregations for my charts |
| GET | `/:id` | public | One listing |
| POST | `/` | student | Create a report (JSON or `multipart/form-data` with `image`) |
| PUT | `/:id` | owner / admin | Update a report |
| PATCH | `/:id/status` | owner / admin | `Active`, `Claimed` or `Returned` |
| DELETE | `/:id` | owner / admin | Delete a report and its claims |

### Claims - `/api/claims`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/` | student | Claim someone else's listing |
| GET | `/mine` | student | Claims I submitted |
| GET | `/received` | student | Claims on my listings |
| PATCH | `/:id` | item owner / admin | Approve or reject |
| DELETE | `/:id` | claimant / admin | Withdraw a pending claim |

### Administrator - `/api/admin`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/login` | public | Admin login (password from `.env`) |
| GET | `/session` | public | Is an admin signed in? |
| POST | `/logout` | admin | End the admin session |
| GET | `/stats` | admin | Totals and chart series |
| GET | `/items` | admin | Every listing |
| PATCH | `/items/:id/status` | admin | Force a status |
| DELETE | `/items/:id` | admin | Delete any listing |
| GET | `/claims` | admin | Moderation queue |
| GET | `/students` | admin | Registered students |

### Example request

```bash
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"ananya.rao@scds.saiuniversity.edu.in","password":"Campus@2026"}'

curl "http://localhost:3001/api/items?q=bottle&category=Sports%20Equipment&sort=newest" -b cookies.txt
```

---

## 7. Testing

### Postman

1. Start the server and run `npm run seed`.
2. Import `postman/CampusFind.postman_collection.json`.
3. Set the `adminPassword` collection variable to your `ADMIN_PASSWORD`.
4. Change `studentEmail` if you have run the collection before (emails are unique).
5. Run the collection, or each folder in order.

The 29 requests cover the required cases: successful requests, invalid input, item
retrieval, item updates, claim submission, claim review and unauthorised access.

### Automated self check

```bash
npm run selfcheck
```

This starts the app on a spare port, registers two temporary students, and walks through
register → login → create → search → update → claim → approve → admin statistics →
cleanup, printing PASS/FAIL for each step. It deletes everything it created.

---

## 8. Deployment

The app is a single Node process that serves both the API and the front end, so it deploys
anywhere Node runs.

**Render (recommended)**

1. Push the repository to GitHub.
2. In Render: *New → Web Service*, connect the repository.
3. Build command `npm install`, start command `npm start`.
4. Add the environment variables: `MONGO_URI` (an Atlas connection string),
   `SESSION_SECRET`, `ADMIN_PASSWORD`, and `NODE_ENV=production`.
5. Deploy, then run `npm run seed` once locally against the Atlas database (or from the
   Render shell) so the portal is not empty.

Notes for production:

- `NODE_ENV=production` switches the session cookie to `secure` (HTTPS only), which is why
  the app sets `trust proxy`.
- The default session store keeps sessions in memory, so they are lost on restart and are
  not shared between instances. For a longer-lived deployment, swap in
  `connect-mongo` as the session store - the change is confined to `server.js`.
- Uploaded photos are written to the local `uploads/` folder. On hosts with an ephemeral
  filesystem these disappear on redeploy; a production build would store them in S3 or
  Cloudinary and save only the URL.

---

## 9. Security measures

- Passwords hashed with bcrypt (10 salt rounds); the hash field is `select: false` so it is
  never returned by a query.
- Login answers with the same message for an unknown email and a wrong password, so the
  endpoint cannot be used to discover registered accounts.
- Session cookie is `httpOnly`, `sameSite=lax`, and `secure` in production; the session id
  is regenerated on admin login to prevent session fixation.
- Ownership checks on every write: a student can only edit, re-status or delete their own
  reports, and only the item owner (or an admin) can review a claim.
- Every value that reaches `innerHTML` in the front end passes through `escapeHtml`, which
  blocks stored cross-site scripting from item titles and claim messages.
- Object values in a request body are rejected (`{$gt: ""}` style NoSQL injection).
- Search input is escaped before it is used in a `RegExp`, so it cannot break the query.
- Uploads are restricted by MIME type and size, and stored under a random filename.
- Rate limiting on login, registration and admin login.
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
- Generic error handler: stack traces are only returned in development.

---

## 10. Known limitations

- Sessions are stored in memory (see section 8).
- Images are stored on the local filesystem.
- No email or SMS notification when a claim changes status; the status is only visible in
  the dashboard.
- A single administrator password rather than multiple admin accounts.

---

## 11. Author

**Dharma Sai Kumar Pikkili**
B.Tech Computer Science, Sai University
Web Technology and Internet Programming - Individual Project, 2026-2027

AI assistance is disclosed in Appendix C of the project report. The mapping between the
earlier version of this project and the submitted version - which files were kept, extended
or replaced, and why - is recorded in `docs/INTEGRATION_NOTES.md`.
