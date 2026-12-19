# TUP Unified Portal

A modern, unified website for the **Technological University of the Philippines (TUP)**. It brings together university news and advisories, admissions, **online enrollment** (now done on a separate system) and an **AI help desk chatbot**, for all four campuses.

| | |
|---|---|
| **Backend** | Python 3.12 · Django 5 · Django REST Framework · SimpleJWT |
| **Frontend** | React 18 · TypeScript · Vite · Tailwind CSS · TanStack Query |
| **Database** | PostgreSQL 16 (full-text search, row locking) |
| **AI** | Works with any LLM provider (OpenAI, Azure OpenAI, Anthropic, Gemini, Ollama, any OpenAI-compatible API) plus a free **offline** mode |
| **Deploy** | Docker Compose (Postgres + Gunicorn + Nginx) locally; GitHub Actions to dev → UAT → production (Nginx + Uvicorn), see [docs/PIPELINES.md](docs/PIPELINES.md) |

---

## Table of contents

1. [What's new compared to tup.edu.ph](#1-whats-new-compared-to-tupeduph)
2. [Why Django (not FastAPI)](#2-why-django-not-fastapi)
3. [Architecture](#3-architecture)
4. [Project structure](#4-project-structure)
5. [Quick start with Docker](#5-quick-start-with-docker)
6. [Local development without Docker](#6-local-development-without-docker)
7. [Environment variables (`.env`)](#7-environment-variables-env)
8. [AI chatbot](#8-ai-chatbot)
9. [Online enrollment](#9-online-enrollment)
10. [Content management & roles](#10-content-management--roles)
11. [API reference](#11-api-reference)
12. [Frontend routes](#12-frontend-routes)
13. [UI/UX & accessibility](#13-uiux--accessibility)
14. [Testing](#14-testing)
15. [Production deployment checklist](#15-production-deployment-checklist)
16. [Going live: data migration](#16-going-live-data-migration)
17. [Roadmap](#17-roadmap)

---

## 1. What's new compared to tup.edu.ph

| Area | Current site | This portal |
|---|---|---|
| **Layout** | Desktop-first; dense image sliders and badge walls | Mobile-first responsive layout; clear hierarchy; 17px body text; readable serif headings |
| **Navigation** | 7 top menus, ~50 links, several nested levels | 5 grouped menus with short descriptions; mobile drawer; site-wide search |
| **Enrollment** | Separate ERS/AIMS website | Built in: a 5-step wizard, live seat counts, document upload, automatic fee assessment, status tracking |
| **Registrar work** | Manual | Review queue with document verification, remarks, status changes and audit trail |
| **Help** | Static FAQ pages, contact page | 24/7 AI chatbot (floating button) that answers from official content, plus a help-desk form that routes concerns to an office and gives a reference number |
| **Advisories** | Mixed in with other homepage blocks | A pinned advisory banner at the top of every visit; categorised newsroom with filters and full-text search |
| **Campuses** | Four separate websites | One portal; every post, event and application is tagged by campus |
| **Accessibility** | — | Semantic HTML, skip link, keyboard-friendly menus, focus rings, ARIA labels, honours reduced-motion, AA colour contrast |
| **Speed** | Server-rendered pages with heavy images | Code-split SPA (homepage JS ≈ 118 KB gzipped), cached API queries, lazy-loaded images |

The information architecture keeps everything from the current site: About, Admissions, Students, Academics (all six colleges plus ETEEAP), News (Headlines, *Ang Kwento ni Prez*), Resources & Offices, Procurement/Bids, Careers, the Transparency Seal, FOI and the Citizen's Charter.

---

## 2. Why Django (not FastAPI)

Both work well. Django fits **this** project better:

- **Built-in admin.** The Public Information Office, Registrar and help-desk staff get a secure, permissioned back office on day one to publish news, open enrollment terms, add sections and handle concerns. With FastAPI that would be a separate project.
- **Batteries for a records system.** Auth, permissions and groups, migrations, file uploads, validation, an ORM with `select_for_update` and PostgreSQL full-text search are all built in.
- **Maintainability.** University IT teams change over time. Django's conventions and long-term-support releases make the code easier to hand over.
- **The AI part doesn't need async.** Each chatbot turn is one HTTPS call. Gunicorn workers handle this fine, and Django also supports ASGI if streaming is added later.

FastAPI would be the better choice for a standalone, high-throughput microservice. This portal is mostly content plus records with a back office, which is Django's strength.

---

## 3. Architecture

```
                ┌──────────────────────── Browser (React SPA) ───────────────────────┐
                │  Pages · Enrollment wizard · Registrar workspace · Chat widget     │
                └───────────────┬────────────────────────────────────────────────────┘
                                │ HTTPS  (/api/*  JSON + JWT)
                     ┌──────────▼──────────┐
                     │  Nginx (frontend)   │  serves /assets, proxies /api /admin /static, serves /media
                     └──────────┬──────────┘
                     ┌──────────▼──────────────────────────────────────────────┐
                     │  Django + DRF (Gunicorn)                                 │
                     │  ┌──────────┐ ┌───────────┐ ┌────────────┐ ┌──────────┐ │
                     │  │ accounts │ │  content  │ │ enrollment │ │ chatbot  │ │
                     │  │ JWT/roles│ │ news, FAQ │ │ workflow,  │ │ RAG +    │─┼──▶ LLM provider
                     │  └──────────┘ │ colleges… │ │ assessment │ │ LLM client│ │   (from .env)
                     │               └───────────┘ └────────────┘ └──────────┘ │
                     └──────────┬───────────────────────────────────────────────┘
                     ┌──────────▼──────────┐
                     │   PostgreSQL 16     │  full-text search · row locks · constraints
                     └─────────────────────┘
```

---

## 4. Project structure

```
tup-portal/
├── .env.example              # every setting, including the LLM API keys
├── docker-compose.yml
├── backend/
│   ├── config/               # settings.py (reads .env), urls.py, wsgi/asgi
│   ├── apps/
│   │   ├── accounts/         # email-based User with roles, JWT register/login/me
│   │   ├── content/          # Campus, College, Program, Post, Event, FAQ, Office,
│   │   │   │                 # Opportunity, Concern (+ global search, stats)
│   │   │   └── management/commands/seed_portal.py
│   │   ├── enrollment/       # AcademicTerm, TermFee, Subject, Section,
│   │   │   ├── services.py   # ← state machine, seat locking, fee assessment
│   │   │   └── tests.py      # end-to-end API tests (enrollment, chatbot, content)
│   │   └── chatbot/
│   │       └── services/
│   │           ├── llm.py        # provider-agnostic HTTP client
│   │           ├── retrieval.py  # BM25 retrieval over portal content
│   │           └── assistant.py  # prompt + guardrails + fallback
│   ├── requirements.txt
│   └── Dockerfile
└── frontend/
    ├── src/
    │   ├── components/       # Header, Footer, ChatWidget, PostCard, ui kit
    │   ├── pages/            # Home, News, Academics, Info, Faqs, Contact, Search,
    │   │                     # Auth, Enroll (wizard), Dashboard, Registrar
    │   └── lib/              # api client (JWT refresh), auth context, types, formatters
    ├── tailwind.config.js    # TUP maroon & gold design tokens
    ├── nginx.conf
    └── Dockerfile
```

---

## 5. Quick start with Docker

**Requires:** Docker Desktop (or Docker Engine with the Compose plugin).

```bash
cp .env.example .env                 # edit DJANGO_SECRET_KEY; optionally add an LLM key
docker compose up --build -d
docker compose exec backend python manage.py seed_portal --demo-users
docker compose exec backend python manage.py createsuperuser
```

| URL | What |
|---|---|
| http://localhost:8080 | The website |
| http://localhost:8080/admin/ | Django admin (content, enrollment, help desk) |
| http://localhost:8080/api/docs/ | Interactive API documentation (Swagger) |

`seed_portal --demo-users` prints the logins for a demo **registrar** and a demo **student**, each with a random password. Never use `--demo-users` in production.

---

## 6. Local development without Docker

**Requires:** Python 3.11+, Node 20+, PostgreSQL 14+.

### 6.1 Database

```bash
# macOS (Homebrew): brew install postgresql@16 && brew services start postgresql@16
# Ubuntu:           sudo apt install postgresql
# Windows:          install from postgresql.org, then use "SQL Shell (psql)"
psql -U postgres -c "CREATE USER tup WITH PASSWORD 'tup' CREATEDB;"
psql -U postgres -c "CREATE DATABASE tup_portal OWNER tup;"
```

### 6.2 Backend (terminal 1)

```bash
cp .env.example .env                       # at the repo root
cd backend
python -m venv .venv
source .venv/bin/activate                  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_portal --demo-users
python manage.py createsuperuser
python manage.py runserver                 # http://localhost:8000
```

### 6.3 Frontend (terminal 2)

```bash
cd frontend
npm install
npm run dev                                # http://localhost:5173  (proxies /api to :8000)
```

Useful scripts: `npm run typecheck`, `npm run build`, `npm run preview`.

---

## 7. Environment variables (`.env`)

One `.env` at the repository root configures the backend **and** the frontend (Vite reads the `VITE_*` keys from it). The full annotated list is in [`.env.example`](.env.example). The most important ones:

| Variable | Purpose | Default |
|---|---|---|
| `DJANGO_SECRET_KEY` | Signing key. **Required** when `DJANGO_DEBUG=false` | dev value |
| `DJANGO_DEBUG` | `true` only for local development | `false` |
| `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `DJANGO_CSRF_TRUSTED_ORIGINS` | Domains allowed to reach the API | localhost |
| `DATABASE_URL` | PostgreSQL connection string | `postgres://tup:tup@localhost:5432/tup_portal` |
| `JWT_ACCESS_MINUTES` / `JWT_REFRESH_DAYS` | Token lifetimes | 30 / 7 |
| `MAX_UPLOAD_MB` | Largest enrollment document allowed | 5 |
| **`LLM_PROVIDER`** | `offline`, `openai`, `azure_openai`, `anthropic`, `gemini`, `ollama`, `openai_compatible` | `offline` |
| **`LLM_MODEL`** | Model name (blank = provider default) | — |
| **`OPENAI_API_KEY`** | OpenAI key | — |
| **`AZURE_OPENAI_API_KEY`**, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_API_VERSION` | Azure OpenAI | — |
| **`ANTHROPIC_API_KEY`** | Anthropic key | — |
| **`GEMINI_API_KEY`** | Google AI Studio key | — |
| `OLLAMA_BASE_URL` | Self-hosted Ollama server | `http://localhost:11434` |
| **`OPENAI_COMPATIBLE_API_KEY`**, `OPENAI_COMPATIBLE_BASE_URL` | Groq, OpenRouter, Together, vLLM, LM Studio… | — |
| `CHATBOT_RATE_LIMIT` | Messages per visitor (e.g. `20/min`) | `20/min` |
| `CHATBOT_HISTORY_TURNS` | Past turns sent to the model | 6 |
| `CHATBOT_RETRIEVAL_TOP_K` | Knowledge snippets per question | 5 |
| `STAT_ENROLLED_STUDENTS`, `STAT_FULL_TIME_FACULTY` | Homepage numbers (0 = compute from data) | 0 |
| `VITE_API_BASE_URL` | Only if the API is on another domain | blank |
| `VITE_CHATBOT_NAME` | Name shown in the chat widget | `TUPi` |

> API keys are only read by the **backend**. They are never sent to the browser, and the frontend never calls an LLM directly.

---

## 8. AI chatbot

A floating button (bottom-right, on every page) opens **TUPi**, the TUP help desk assistant.

### 8.1 How a question is answered (RAG)

1. **Retrieve:** `retrieval.py` ranks the portal's own data with BM25: active FAQs, published posts, programs, offices, campuses, the active enrollment term and upcoming calendar dates. Editors manage all of these in the admin. A save signal refreshes the bot's knowledge as soon as content changes.
2. **Ground:** `assistant.py` builds a system prompt with the top snippets (with their page links) and strict rules:
   - answer only from the context
   - never invent dates, fees or phone numbers
   - send the user to the right office or the help-desk form when unsure
   - reply in English, or in Filipino/Taglish if the user writes that way
   - never ask for passwords, OTPs or bank details
   - send users to their dashboard for personal records
   - decline topics unrelated to TUP
3. **Generate:** `llm.py` calls the configured provider over plain HTTPS (`httpx`; no vendor SDKs). Switching models only means changing `.env`.
4. **Fall back gracefully:** if no provider is configured (`offline`), or the provider errors or times out, the bot still answers: it returns the best-matching FAQ answer, or links to the most relevant pages. The chat never just breaks.
5. **Cite:** every reply includes source chips that link to the pages it used.

### 8.2 Choosing a provider

```bash
# OpenAI
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
LLM_MODEL=gpt-4o-mini

# Azure OpenAI (fits an existing Azure tenancy)
LLM_PROVIDER=azure_openai
AZURE_OPENAI_API_KEY=...
AZURE_OPENAI_ENDPOINT=https://tup-ai.openai.azure.com
AZURE_OPENAI_DEPLOYMENT=gpt-4o-mini

# Anthropic
LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...

# Free & private: run a local model
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
LLM_MODEL=llama3.1
```

Restart the backend after changing `.env`. `GET /api/chat/suggestions/` reports which provider is active.

### 8.3 Safety & cost controls

- Rate limit per visitor (`CHATBOT_RATE_LIMIT`). The widget shows a friendly "slow down" message on HTTP 429.
- Input capped at `CHATBOT_MAX_INPUT_CHARS`; output capped at `LLM_MAX_TOKENS`; low temperature (0.2) for factual answers.
- Request headers and bodies (which carry the API key) are never logged.
- Visitors can rate each answer 👍/👎. In **Admin → AI help desk → Chat messages**, filter by *helpful = No* to find questions that need a new or better FAQ. This is the main way to improve the bot.
- A disclaimer under the input reminds users to confirm official decisions with the office concerned.

### 8.4 Upgrading retrieval (optional)

The BM25 ranker works on any database and handles a few thousand documents easily. For semantic search over a large corpus (e.g. the full Student Handbook):

1. `CREATE EXTENSION vector;` and add the `pgvector` Python package.
2. Add an embedding column to a `KnowledgeChunk` model; chunk the handbook and other PDFs into it.
3. Replace `retrieval.search()` with a cosine-similarity query. The rest of the pipeline stays the same.

---

## 9. Online enrollment

### 9.1 Student flow (`/enroll`)

1. **Program**: campus, student type (freshman, continuing, transferee, returnee/shiftee, graduate), program, year level.
2. **Personal info**: birth date, sex, address, mobile, guardian, last school attended, LRN.
3. **Subjects**: offerings for the student's program and year, with schedule, room and **live seats left**. One-tap "Block A/B" fill; running unit total checked against the term's maximum load.
4. **Documents**: upload the requirements for the student's type (PDF/JPG/PNG, ≤ 5 MB). A new upload replaces the old one; rejected documents show the registrar's reason.
5. **Review & submit**: summary, checklist of anything missing, **automatic fee assessment**, data-privacy consent, submit.

Progress is saved at every step. Students follow their status and timeline on `/dashboard`, and can cancel a draft or withdraw a submitted application.

### 9.2 Workflow (state machine)

```
draft ──submit──▶ submitted ──▶ under_review ──▶ for_payment ──▶ enrolled
                      │               │   └──────────────────────▶ enrolled   (nothing to pay)
                      │               └──▶ for_revision ──resubmit──▶ submitted
                      └──▶ rejected
draft / submitted / for_revision ──cancel──▶ cancelled
```

- Allowed moves are defined in one place, `enrollment/services.py` (`STUDENT_TRANSITIONS`, `REGISTRAR_TRANSITIONS`), and enforced by the API.
- *Needs revision* and *Rejected* **require remarks**, which the student sees.
- Every change is written to `StatusLog` (who, when, from → to, note): an audit trail.
- On **enrolled**, the student gets a student number (`<CAMPUS>-<YY>-<00001>`) and the `student` role.

### 9.3 Integrity rules

- **One application per student per term** (database constraint).
- Sections must belong to the term **and** the student's program; no duplicate subjects; total units ≤ the term's `max_units`.
- **No overbooking:** on submit, the chosen sections are locked with `SELECT … FOR UPDATE` and re-checked for capacity, so two students can't take the last seat at the same time. Seats count for submitted, under review, needs revision, for payment and enrolled applications.
- Submission only works while the term's enrollment window is open.
- Upload checks file extension and size; files are stored with random names, grouped by reference number.

### 9.4 Fee assessment

`assess()` computes **units × tuition per unit + term fees**. When `free_tuition_undergrad` is on, undergraduates get an **RA 10931 subsidy** for tuition plus every fee marked *covered by free tuition*. Fees not covered (e.g. ID validation) and graduate programs are charged normally. All rates are set per term in the admin.

### 9.5 Registrar workspace (`/registrar`)

For users with the `registrar` or `admin` role:

- A queue filtered by status with live counts, plus search by reference number, name or email.
- A slide-over review panel showing applicant details, documents (open, **Verify** or **Reject with reason**), subjects, amount due and history.
- One-click actions that match the state machine, with a remarks box.
- Bulk actions are also available in Django admin (e.g. move selected to *Enrolled*).

---

## 10. Content management & roles

| Role | Where | Can do |
|---|---|---|
| Visitor | Website | Read everything, use the chatbot, send concerns |
| `applicant` / `student` | Website | Enroll, track status, see own concerns |
| `registrar` | `/registrar` + admin | Review applications and documents; manage terms, subjects and sections |
| Content editor | Admin | Publish news, advisories, events, FAQs, programs, offices, bids and careers |
| `admin` / superuser | Admin | Everything |

`seed_portal` creates three Django permission groups: **Registrar**, **Content editors** and **Help desk**. To give staff access in the admin, tick *Staff status* on their account and add them to a group.

Editors' tips:
- **Featured** posts appear in the homepage hero. **Pinned** advisories show in the yellow banner on every homepage visit.
- Post bodies support **Markdown** (headings, lists, links, bold). Raw HTML is not rendered, for safety.
- FAQ answers feed the chatbot directly, so write them as complete, standalone answers.

---

## 11. API reference

Interactive docs: **`/api/docs/`** (OpenAPI schema at `/api/schema/`). Summary:

| Method & path | Auth | Description |
|---|---|---|
| `POST /api/auth/register/` | — | Create an account → `{user, access, refresh}` |
| `POST /api/auth/login/` | — | Email + password → JWT pair |
| `POST /api/auth/refresh/` | — | Rotate tokens |
| `GET/PATCH /api/auth/me/` | user | Profile |
| `GET /api/posts/?category=&q=&is_featured=&campus=` | — | News (PostgreSQL full-text search via `q`) |
| `GET /api/posts/{slug}/` | — | Post detail |
| `GET /api/colleges/`, `/api/colleges/{slug}/` | — | Colleges (+ programs) |
| `GET /api/programs/?level=&college__acronym=` | — | Programs |
| `GET /api/campuses/`, `/api/offices/`, `/api/faqs/`, `/api/events/?upcoming=true` | — | Directory & calendar |
| `GET /api/opportunities/?kind=bid\|career` | — | Procurement & careers |
| `POST /api/concerns/` · `GET /api/concerns/` | — · user | File a concern (returns a reference number) · list mine |
| `GET /api/search/?q=` | — | Site-wide search |
| `GET /api/stats/` | — | Homepage numbers |
| `GET /api/enrollment/terms/active/` | — | Active term + fees |
| `GET /api/enrollment/sections/?program=&year_level=` | — | Offerings with seats taken/left |
| `POST /api/enrollment/applications/` | user | Start an application |
| `GET/PATCH /api/enrollment/applications/{id}/` | owner | View/edit (draft or needs revision) |
| `PUT /api/enrollment/applications/{id}/sections/` | owner | `{section_ids: []}` |
| `POST /api/enrollment/applications/{id}/documents/` | owner | multipart `doc_type`, `file` |
| `DELETE /api/enrollment/applications/{id}/documents/{doc}/` | owner | Remove an upload |
| `POST /api/enrollment/applications/{id}/submit/` · `/cancel/` | owner | Submit / cancel |
| `GET /api/enrollment/applications/?scope=all&status=&search=` | registrar | Queue |
| `GET /api/enrollment/applications/summary/` | registrar | Counts by status |
| `POST /api/enrollment/applications/{id}/transition/` | registrar | `{status, remarks}` |
| `POST /api/enrollment/applications/{id}/documents/{doc}/review/` | registrar | `{review_status, review_note}` |
| `POST /api/chat/` | — | `{message, session_id?}` → `{reply, sources, session_id, message_id, provider}` |
| `GET /api/chat/suggestions/` · `POST /api/chat/feedback/` | — | Starter questions · 👍/👎 |
| `GET /api/health/` | — | Liveness probe |

Errors return `{"detail": "...", "errors": ["..."]}` with HTTP 400/401/403/404/429.

---

## 12. Frontend routes

`/` home · `/news` · `/news/:slug` · `/academics` · `/academics/:college` · `/admissions` · `/campuses` · `/calendar` · `/faqs` · `/offices` · `/contact` (help desk) · `/opportunities` · `/about` · `/search` · `/login` · `/register` · `/enroll`* · `/dashboard`* · `/registrar`** (\* signed in, \*\* registrar)

---

## 13. UI/UX & accessibility

- **Design system:** TUP maroon `#7A0019` and gold, set as Tailwind tokens; *Source Serif 4* headings for an academic feel and *Public Sans* body text (an open, government-grade typeface). 17px base size, 1.6 line height, AA contrast.
- **Responsive:** mobile-first. The menu collapses into a drawer below 1280px; the chat becomes full-screen on phones; tables scroll horizontally; the enrollment stepper turns into a horizontal strip.
- **Accessible:** skip-to-content link, semantic landmarks, labelled form fields, `aria-expanded` on menus, Escape closes menus and dialogs, visible focus rings, `aria-live` chat log, reduced-motion respected.
- **Performance:** route-level code splitting, TanStack Query caching, lazy images, long-cache headers on hashed assets.
- **Static copy** on *About* (mandate, vision, mission) is placeholder wording: replace it with the official text in `frontend/src/pages/Info.tsx`.

---

## 14. Testing

```bash
cd backend
python manage.py test apps         # runs against PostgreSQL from DATABASE_URL
```

Covered: the full enrollment flow (draft → documents → submit → review → payment → enrolled, student number issued), revision requiring remarks, section-full blocking, cross-program and bad-file rejection, one-application-per-term and privacy between students, chatbot offline answers, session continuity, LLM failure fallback, prompt grounding, public content endpoints, full-text search and concern reference numbers.

```bash
cd frontend
npm run typecheck && npm run build
```

---

## 15. Production deployment checklist

Deployments to dev, UAT and production are automated with GitHub Actions. See **[docs/PIPELINES.md](docs/PIPELINES.md)** for the branch flow, the `deploy.uat` / `deploy.prd` files and the one-time setup.

- [ ] `DJANGO_DEBUG=false`, a long random `DJANGO_SECRET_KEY`, the real domain in `DJANGO_ALLOWED_HOSTS` / `CORS_ALLOWED_ORIGINS` / `DJANGO_CSRF_TRUSTED_ORIGINS`
- [ ] HTTPS at the load balancer; set `SECURE_SSL_REDIRECT=true` and `SECURE_HSTS_SECONDS=31536000` once HTTPS is confirmed
- [ ] Managed PostgreSQL with automated daily backups; strong DB password
- [ ] Persistent, backed-up storage for `/media` (or move uploads to Azure Blob / S3 via `django-storages`): enrollment documents are **personal data**
- [ ] Do not run `seed_portal --demo-users`; create real staff with `createsuperuser` and the permission groups
- [ ] Choose the LLM provider and set a **spending limit** on its dashboard; tune `CHATBOT_RATE_LIMIT`
- [ ] Data Privacy Act (RA 10173): publish the privacy notice, register with the NPC as required, set a retention period for enrollment documents
- [ ] Monitoring: `/api/health/` uptime check; Sentry or Azure App Insights for errors
- [ ] `UVICORN_WORKERS` ≈ CPU cores on pipeline-deployed servers (`GUNICORN_WORKERS` ≈ 2 × CPU cores + 1 for the local Docker Compose stack)

---

## 16. Going live: data migration

1. **Content:** import current news, advisories and pages into `Post` (a small script over the old site's database or an RSS/HTML export). Keep old URLs working with Nginx `rewrite` rules to `/news/<slug>`.
2. **Academics:** load real colleges, programs, curricula (`Subject`) and per-term `Section`s with a CSV import or the admin.
3. **Fees:** enter the official tuition per unit and fees per term; set which fees RA 10931 covers.
4. **Students:** import continuing students as users with existing `student_number`s, so the numbering doesn't clash.
5. **ERS/AIMS:** run both systems in parallel for one term, then point the old applicant/student links to `/enroll`. If grades and records stay in AIMS, add an export (CSV or API) of *enrolled* applications for the Registrar.
6. **Sample data:** everything from `seed_portal` (addresses, programs, FAQs, fees, posts) is **illustrative**. Verify or replace it before launch.

---

## 17. Roadmap

- Email/SMS notifications on status changes (Django signals → SMTP or an SMS gateway)
- Online payment for non-covered fees (PayMongo / LandBank Link.BizPortal) to automate *for payment → enrolled*
- Streaming chatbot replies (SSE) and pgvector semantic search over the Student Handbook
- Schedule conflict detection between chosen sections
- Printable Certificate of Registration (PDF) after enrollment
- Faculty portal: class lists and grade encoding
- Filipino-language UI toggle

---

*Built for the TUP community. Feedback and contributions welcome.*
