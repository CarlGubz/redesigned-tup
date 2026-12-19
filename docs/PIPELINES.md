# CI/CD pipelines

How code moves from a feature branch to **dev**, **UAT** and **production**, and how to set it up.

All pipelines are GitHub Actions workflows in [`.github/workflows/`](../.github/workflows/). Each environment runs the same stack, deployed from pre-built Docker images:

- **nginx** (the `frontend` image): serves the React build and proxies `/api`, `/admin` and `/static` to Django.
- **uvicorn** (the `backend` image): runs the Django ASGI app (`config.asgi:application`) on port 8000.
- **PostgreSQL 16**.

---

## Table of contents

1. [The flow at a glance](#1-the-flow-at-a-glance)
2. [Branches and what each one means](#2-branches-and-what-each-one-means)
3. [The deploy files](#3-the-deploy-files)
4. [The workflows, one by one](#4-the-workflows-one-by-one)
5. [One-time setup](#5-one-time-setup)
6. [Day-to-day recipes](#6-day-to-day-recipes)
7. [Rollback](#7-rollback)
8. [Troubleshooting](#8-troubleshooting)
9. [Design notes](#9-design-notes)

---

## 1. The flow at a glance

```
  you push                 auto-merge                  auto-deploy
 ┌──────────┐   CI green  ┌─────────┐  build images  ┌──────────────────────┐
 │ dev-xyz  │ ──────────► │   dev   │ ─────────────► │ DEV server           │
 └──────────┘             └─────────┘  sha-1a2b3c4   │ nginx + uvicorn + db │
                               │                     └──────────────────────┘
                               │ deploy.uat changed?
                               ▼ (auto-promote)
                          ┌─────────┐  images from    ┌──────────────────────┐
                          │   uat   │ ─────────────► │ UAT server           │
                          └─────────┘  deploy.uat     └──────────────────────┘
                               │
                               │ pull request uat → main (manual review)
                               ▼
                          ┌─────────┐  images from    ┌──────────────────────┐
                          │  main   │ ─────────────► │ PRODUCTION server    │
                          └─────────┘  deploy.prd     └──────────────────────┘
```

| You do this | The pipeline does this |
|---|---|
| Push to any `dev-**` branch | Runs CI; if it passes, merges the branch into `dev` |
| (anything lands on `dev`) | Runs CI, builds and pushes both images tagged `sha-<commit>`, deploys them to **dev** |
| Change `backend/deploy.uat` or `frontend/deploy.uat` (via a `dev-**` branch) | Checks the pinned images exist, merges `dev` into `uat` |
| (anything lands on `uat`) | Deploys the images pinned in `deploy.uat` to **UAT** |
| Merge a PR into `main` (or push to it) | Deploys the images pinned in `deploy.prd` to **production** |

**Images are built once, on dev.** UAT and production never rebuild: they run the exact image that was tested on dev. Promoting means pointing a deploy file at an existing image tag.

---

## 2. Branches and what each one means

| Branch | Who writes to it | Deployed to | Image source |
|---|---|---|---|
| `dev-<anything>` | Developers | — | — |
| `dev` | The pipeline (auto-merge) and PR merges | dev | Built from the commit itself |
| `uat` | The pipeline (auto-promotion) | UAT | `*/deploy.uat` |
| `main` | Pull requests from `uat` | production | `*/deploy.prd` |

Branch name matching uses the GitHub glob `dev-**`, so `dev-login-fix`, `dev-carlos/news-page` and `dev-123` all count. The branch named exactly `dev` does **not** match.

> Don't commit to `uat` directly. Promotion merges `dev` into `uat`, so anything committed only on `uat` causes merge conflicts later.

---

## 3. The deploy files

There are four, one per app per promoted environment:

| File | Controls |
|---|---|
| [`backend/deploy.uat`](../backend/deploy.uat) | Backend (uvicorn) image on UAT |
| [`frontend/deploy.uat`](../frontend/deploy.uat) | Frontend (nginx) image on UAT |
| [`backend/deploy.prd`](../backend/deploy.prd) | Backend image on production |
| [`frontend/deploy.prd`](../frontend/deploy.prd) | Frontend image on production |

Format: comments start with `#`; the only setting is `IMAGE_TAG`.

```ini
# Backend image pinned for UAT.
IMAGE_TAG=sha-1a2b3c4
```

The tag is resolved to `ghcr.io/<owner>/<repo>-backend:<tag>` (or `-frontend`). For this repository that is `ghcr.io/carlgubz/redesigned-tup-backend:sha-1a2b3c4`.

Rules:

- **Where do tags come from?** Every *Deploy to dev* run prints them in its summary. They are always `sha-` followed by the first 7 characters of the `dev` commit that was built.
- **Backend and frontend can differ.** Pin each independently, for example to ship a backend hotfix while the frontend stays put. Both are always built on every dev commit, so using the same tag for both is the simplest choice.
- **Empty means "don't deploy".** If either file of a pair has no `IMAGE_TAG` value, that environment is skipped with a warning instead of failing. That is how the files start, so nothing deploys to UAT or production until you pin a real build.
- **Invalid tags fail fast.** Anything that is not a valid Docker tag is rejected, and so is a tag that does not exist in the registry.
- **Only `deploy.uat` triggers promotion.** Changes to `deploy.prd` on `dev` ride along to `uat` and then to `main` with the next promotion; production deploys whenever `main` changes.

---

## 4. The workflows, one by one

### `ci.yml`: quality gate

Runs on every pull request into `dev`, `uat` or `main`, and is called by the dev pipelines before they merge or build.

| Job | Steps |
|---|---|
| Backend tests | Python 3.12 + a Postgres 16 service; `manage.py check`, `makemigrations --check` (fails if a model change has no migration), `manage.py test apps` |
| Frontend typecheck & build | Node 22; `npm ci`, `npm run build` (runs `tsc --noEmit` and `vite build`) |

### `dev-branch-to-dev.yml`: merge `dev-**` into `dev`

Trigger: push to `dev-**`.

1. Runs `ci.yml`.
2. Checks out `dev`, merges the pushed commit into it (fast-forward when possible, otherwise a merge commit `chore(pipeline): merge <branch> into dev`), and pushes.
3. If `dev` moved in the meantime, it retries up to three times.
4. On a **merge conflict** it stops with an error and pushes nothing. Fix it on your branch (see [Troubleshooting](#8-troubleshooting)).

Only one merge runs at a time (`concurrency: merge-into-dev`), so two branches pushed together can't race.

### `deploy-dev.yml`: build and deploy dev

Trigger: push to `dev`, or manual run.

1. Runs `ci.yml` again, because the merged result on `dev` can differ from what was tested on your branch.
2. Builds both Dockerfiles with Buildx (layers cached in GitHub Actions) and pushes:
   - `ghcr.io/<owner>/<repo>-backend:sha-<7>`
   - `ghcr.io/<owner>/<repo>-frontend:sha-<7>`
3. Writes the line to paste into `deploy.uat` to the run summary.
4. Calls `_deploy.yml` with `environment: dev`.

### `promote-uat.yml`: promote dev to uat

Trigger: push to `dev` that changes `backend/deploy.uat` or `frontend/deploy.uat`, or a manual run from `dev`.

1. Reads both `deploy.uat` files. If either is empty, it stops with a warning.
2. Checks that both images exist in GHCR, so a typo never reaches UAT.
3. Merges the triggering `dev` commit into `uat` and pushes. If `uat` doesn't exist yet, it is created from that commit.

The push to `uat` starts `deploy-uat.yml`.

### `deploy-uat.yml`: deploy UAT

Trigger: push to `uat`, or a manual run from `uat`.

Reads `*/deploy.uat` and calls `_deploy.yml` with `environment: uat`. Every push to `uat` redeploys, even if the tags didn't change; this is harmless and also ships changes to `deploy/docker-compose.deploy.yml`.

### `deploy-prd.yml`: deploy production

Trigger: push to `main` (including a merged pull request), or a manual run from `main`.

1. Reads `*/deploy.prd`. If either is empty, it stops with a warning.
2. Warns (without failing) when a `deploy.prd` tag differs from the matching `deploy.uat`, which means that image may not have been tested in UAT.
3. Calls `_deploy.yml` with `environment: prd`. If the `prd` environment has required reviewers, the job waits for approval here.

### `_deploy.yml`: shared deploy step (reusable)

Used by all three deploy workflows. Runs inside the GitHub Environment (`dev`, `uat`, `prd`), so it gets that environment's secrets.

1. Checks that every required secret is set and names any that are missing.
2. Checks that both images exist in GHCR.
3. Connects over SSH with strict host-key checking (no trust-on-first-use).
4. Copies [`deploy/docker-compose.deploy.yml`](../deploy/docker-compose.deploy.yml) and [`deploy/remote-deploy.sh`](../deploy/remote-deploy.sh) to `DEPLOY_PATH` on the server.
5. Runs `remote-deploy.sh` on the server, which:
   - logs in to GHCR with the job's short-lived `GITHUB_TOKEN`, sent over stdin so it never appears in a command line;
   - saves the current `images.env` as `images.env.previous` and writes the new image references;
   - runs `docker compose pull` and `up -d`; this restarts nginx and uvicorn and runs `migrate` and `collectstatic` before uvicorn starts;
   - polls `http://127.0.0.1:<FRONTEND_PORT>/api/health/` for up to 2.5 minutes; the request goes through nginx to uvicorn, so it proves both are serving;
   - **if the health check fails**, prints the container logs, restores the previous images, and fails the job;
   - on success, prunes dangling images.
6. Writes a summary table of what was deployed.

Each environment has its own concurrency group, so two deploys to the same server never overlap, and a running deploy is never cancelled halfway.

### Helper files

| File | Purpose |
|---|---|
| [`.github/scripts/read-image-tag.sh`](../.github/scripts/read-image-tag.sh) | Parses and validates `IMAGE_TAG` from a deploy file |
| [`deploy/docker-compose.deploy.yml`](../deploy/docker-compose.deploy.yml) | The server stack: postgres, backend on uvicorn, frontend on nginx. Uses images only; never builds |
| [`deploy/remote-deploy.sh`](../deploy/remote-deploy.sh) | Runs on the server: pull, restart, health check, rollback |

---

## 5. One-time setup

### 5.1 Server (for each of dev, UAT, production)

Requirements: Linux with Docker Engine, the Docker Compose v2 plugin (2.17 or newer), `curl`, and SSH access.

```bash
# 1. A deploy user that can run docker
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG docker deploy

# 2. The deploy directory
sudo mkdir -p /opt/tup-portal && sudo chown deploy: /opt/tup-portal

# 3. The app's configuration: start from .env.example in this repo
sudo -u deploy nano /opt/tup-portal/.env
```

Values the server `.env` needs on top of `.env.example`:

| Variable | Value |
|---|---|
| `DJANGO_DEBUG` | `false` on UAT and production |
| `DJANGO_SECRET_KEY` | A long random string, different for each environment |
| `DJANGO_ALLOWED_HOSTS` | Your domain **plus `127.0.0.1`**, which the deploy health check uses. Example: `uat.portal.example.edu,127.0.0.1` |
| `DJANGO_CSRF_TRUSTED_ORIGINS`, `CORS_ALLOWED_ORIGINS` | `https://<your domain>` |
| `POSTGRES_PASSWORD` | Required; a strong password |
| `FRONTEND_PORT` | Host port nginx listens on (default `8080`). Use different ports if dev and UAT share a server |
| `UVICORN_WORKERS` | Number of uvicorn workers (default `2`; roughly one per CPU core) |

`DATABASE_URL` is set by the compose file to the bundled `db` service, so any value in `.env` is ignored.

Put HTTPS (a load balancer, Caddy, or a host nginx with certbot) in front of `FRONTEND_PORT`.

```bash
# 4. A dedicated SSH key pair for GitHub Actions (run on your own machine)
ssh-keygen -t ed25519 -C "github-actions-uat" -f ./deploy_uat -N ""
# put deploy_uat.pub into /home/deploy/.ssh/authorized_keys on the server
# deploy_uat (the private key) goes into the DEPLOY_SSH_KEY secret

# 5. The server's host key, for the DEPLOY_KNOWN_HOSTS secret
ssh-keyscan -p 22 uat.portal.example.edu
```

If dev and UAT share a server, give them **different `DEPLOY_PATH`s**, such as `/opt/tup-dev` and `/opt/tup-uat`, and different `FRONTEND_PORT`s. Their Compose projects (`tup-dev`, `tup-uat`) and volumes are kept apart automatically.

### 5.2 GitHub Environments

In **Settings → Environments**, create three environments named exactly **`dev`**, **`uat`** and **`prd`**, and add these to each:

| Name | Kind | Example |
|---|---|---|
| `DEPLOY_HOST` | Secret | `uat.portal.example.edu` |
| `DEPLOY_USER` | Secret | `deploy` |
| `DEPLOY_PORT` | Secret (optional) | `22` |
| `DEPLOY_PATH` | Secret | `/opt/tup-portal` |
| `DEPLOY_SSH_KEY` | Secret | Contents of the private key file |
| `DEPLOY_KNOWN_HOSTS` | Secret | Output of `ssh-keyscan` |
| `APP_URL` | Variable (optional) | `https://uat.portal.example.edu`, shown as a link on the run |

**Shortcut:** fill in a template and upload it with the [GitHub CLI](https://cli.github.com) instead of clicking through the UI:

```bash
cp deploy/env-secrets/dev.env.example deploy/env-secrets/dev.env   # filled-in copy is gitignored
# edit the values; the SSH key and known_hosts are referenced by file path
gh auth login
bash deploy/set-env-secrets.sh dev                                  # creates the environment if needed
```

Recommended protections for **`prd`**:

- **Required reviewers**: production deploys wait for an approval.
- **Deployment branches and tags → Selected branches → `main`**: only `main` can deploy to production.

Do the same for `uat` with branch `uat`.

### 5.3 `PIPELINE_TOKEN` (repository secret)

GitHub does not start workflows from pushes made with the built-in `GITHUB_TOKEN`. The auto-merge and promotion jobs therefore push with a separate token, so that the next stage starts.

Create a **fine-grained personal access token**:

- Repository access: this repository only
- Permissions: **Contents: Read and write** (Metadata: Read is added automatically)
- An expiry date, with a calendar reminder to rotate it

Save it as the repository secret **`PIPELINE_TOKEN`** (Settings → Secrets and variables → Actions → Repository secrets).

A GitHub App token works too (for example through `actions/create-github-app-token`) and isn't tied to one person's account. That is the better choice for a team; replace `secrets.PIPELINE_TOKEN` in `dev-branch-to-dev.yml` and `promote-uat.yml` with the app token step's output.

### 5.4 Branch protection

| Branch | Suggested rules |
|---|---|
| `dev` | Allow the `PIPELINE_TOKEN` owner (or app) to push. If you require pull requests, add it to the bypass list, or the auto-merge will be rejected |
| `uat` | Restrict pushes to the `PIPELINE_TOKEN` owner or app |
| `main` | Require a pull request with review, and require the **CI** checks to pass |

### 5.5 Package visibility

Images go to GitHub Container Registry under the repository owner. The first build creates the packages `redesigned-tup-backend` and `redesigned-tup-frontend`. They inherit the repository's access, so the deploy job's token can read them; no extra registry secret is needed.

### 5.6 Bootstrapping

1. Push this pipeline on a `dev-**` branch. It merges into `dev`, which deploys **dev**. The promotion job runs too, but stops with a warning because the deploy files are still empty. That is expected.
2. Copy the tag from the *Deploy to dev* run summary into both `deploy.uat` files, and push on a `dev-**` branch. This creates the `uat` branch and deploys **UAT**.
3. When UAT is signed off, follow [Release to production](#release-to-production).

---

## 6. Day-to-day recipes

### Ship a change to dev

```bash
git checkout -b dev-news-filters origin/dev
# ...commit work...
git push -u origin dev-news-filters
```

Watch **Actions → Merge dev-\*\* into dev**, then **Deploy to dev**.

### Promote a dev build to UAT

1. Open the latest successful **Deploy to dev** run and copy the tag from its summary, e.g. `sha-1a2b3c4`.
2. On a `dev-**` branch, edit both files:

   ```ini
   # backend/deploy.uat
   IMAGE_TAG=sha-1a2b3c4
   ```
   ```ini
   # frontend/deploy.uat
   IMAGE_TAG=sha-1a2b3c4
   ```
3. Commit and push, e.g. `git commit -am "release: promote sha-1a2b3c4 to UAT" && git push`.

The chain runs on its own: merge into dev, deploy dev, promote to uat, deploy UAT.

### Release to production

1. On a `dev-**` branch, set both `deploy.prd` files to the tags that passed UAT (normally the same values as `deploy.uat`). Push.
2. That change reaches `uat` with the **next** promotion. To send it right away, run **Actions → Promote dev to uat → Run workflow** on `dev`.
3. Open a pull request **`uat` → `main`**. CI runs on it; get it reviewed and merge it.
4. **Deploy to production** starts on the merge (and waits for approval if `prd` has required reviewers).

### Redeploy without changing anything

**Actions → Deploy to dev / UAT / production → Run workflow**, picking the matching branch (`dev`, `uat`, `main`). Use this after changing the server's `.env`.

---

## 7. Rollback

**Automatic:** if the health check fails after a deploy, `remote-deploy.sh` restarts the previous images and the job fails. Database migrations are **not** reversed, so keep migrations backward-compatible (add columns first, drop them in a later release).

**Manual:**

| Environment | How |
|---|---|
| dev | `git revert` the bad commit on a `dev-**` branch and push |
| UAT | Set `deploy.uat` back to the previous tag (see the file's git history) and push on a `dev-**` branch |
| production | Set `deploy.prd` back to the previous tag, promote, and merge `uat` → `main`. For an emergency, open a PR straight into `main` that changes only the two `deploy.prd` files, and merge it |

Every image ever built stays in GHCR, so any earlier tag can be redeployed. If you add a retention policy, keep at least the tags named in the deploy files.

---

## 8. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Repository secret PIPELINE_TOKEN is not set` | See [5.3](#53-pipeline_token-repository-secret) |
| `<branch> conflicts with dev` | `git fetch && git merge origin/dev` on your branch, resolve, push again |
| Merge succeeded but *Deploy to dev* never started | The push was made with `GITHUB_TOKEN`, or `PIPELINE_TOKEN` was rejected by branch protection. Check the token and the bypass list |
| `dev conflicts with uat` | Someone committed straight to `uat`. Merge `uat` into a `dev-**` branch, push, and promote again |
| `... must both set IMAGE_TAG` warning | One of the deploy files is empty. Intentional skip, not an error |
| `Image not found in registry` / `does not exist` | The tag is mistyped or that dev build failed. Copy it from a green *Deploy to dev* summary |
| `Environment 'uat' is missing secrets: ...` | Add the listed secrets to that GitHub Environment ([5.2](#52-github-environments)) |
| `Host key verification failed` | `DEPLOY_KNOWN_HOSTS` is wrong or the server was rebuilt. Run `ssh-keyscan` again |
| `.env is missing` | Create `DEPLOY_PATH/.env` on the server ([5.1](#51-server-for-each-of-dev-uat-production)) |
| Health check fails with HTTP 400 | `127.0.0.1` is missing from `DJANGO_ALLOWED_HOSTS` |
| Health check fails, backend logs show a `RuntimeError` about `DJANGO_SECRET_KEY` | Set `DJANGO_SECRET_KEY` in the server `.env` |
| `denied` pulling from ghcr.io | Check the package's access settings: the repository needs read access ([5.5](#55-package-visibility)) |

Useful commands on the server:

```bash
cd /opt/tup-portal
docker compose -p tup-uat --env-file .env --env-file images.env -f docker-compose.deploy.yml ps
docker compose -p tup-uat --env-file .env --env-file images.env -f docker-compose.deploy.yml logs -f backend
cat images.env          # what is running right now
```

---

## 9. Design notes

- **Build once, promote the artifact.** UAT and production run the identical image digest that ran on dev, not a rebuild that could pick up different dependencies.
- **Frontend images must not depend on the environment.** Vite bakes `VITE_*` values in at build time, and the image is built once for every environment. Keep `VITE_API_BASE_URL` empty (same-origin `/api`, proxied by nginx) and don't add per-environment build arguments.
- **uvicorn on servers, gunicorn locally.** The backend image's default command is still gunicorn, so `docker compose up` at the repository root behaves as before. The deploy compose file overrides the command to run uvicorn on the ASGI app (`uvicorn[standard]` is in `requirements.txt`). Use `UVICORN_WORKERS` on servers; `GUNICORN_WORKERS` only applies to the local stack.
- **The branch holds code, the deploy file holds the release.** Promotion merges the whole of `dev` into `uat`, so the `uat` branch can contain commits newer than the image it runs. What actually runs is always exactly what `deploy.uat` says.
- **Nothing secret is in git.** App secrets live only in each server's `.env`. Connection details live in GitHub Environment secrets. The registry token is the job's own short-lived token.
