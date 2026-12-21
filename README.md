# Cycling Without Age

Next.js 16 app with Prisma (MySQL), Tailwind CSS v4, and shadcn/ui. Deployed to https://cwa.codingforchange.com.

## Local development

```bash
cp .env.example .env.local   # local DB credentials
docker compose up -d --wait  # MySQL 3307, Redis 6380, Mailpit 8026, RustFS 9002
npm install
npm run db:migrate           # apply Prisma migrations, generate the client
npm run dev                  # http://localhost:3000
npm run dev:worker           # second terminal: the queue worker
```

The worker serves the queue dashboard at <http://localhost:3001/queues>.

Notifications and anything else driven by a domain event only happen while the worker runs
— see [docs-internal/EVENTS.md](docs-internal/EVENTS.md).

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run dev:worker` | Start the BullMQ worker (events, notifications) |
| `npm run build` / `npm run start` | Production build / serve |
| `npm run build:worker` | Bundle the worker to `worker.js` (what the image runs) |
| `npm run lint` | ESLint (incl. architecture boundaries) |
| `npm run format` / `npm run format:check` | Prettier |
| `npm run db:migrate` | `prisma migrate dev` against `.env.local`, then `prisma generate` |
| `npm run db:push` | `prisma db push` against `.env.local`, then `prisma generate` |

A pre-commit hook (husky + lint-staged) formats staged files with Prettier.

## Deployment and secrets

A push to `main` builds the images `cwa` and `cwa-media-worker` and asks
[infra-v2](https://github.com/coding-for-change/infra-v2) to deploy them
([deploy.yml](.github/workflows/deploy.yml)). Everything on the server belongs to infra-v2's role
`cycling_without_age`: the compose file, Caddy, Redis and every runtime secret. This repo holds
no secrets.

- A new runtime variable is added in infra-v2 (`vars/main.yml` of the role, plus a vault entry if
  it is secret) and takes effect with the next deploy.
- A `NEXT_PUBLIC_*` variable is fixed at build time: add an `ARG` to the [Dockerfile](Dockerfile)
  and a `--build-arg` to `deploy.yml`.
- The two secrets the workflows read (`SENTRY_AUTH_TOKEN`, `TOLGEE_API_KEY`) are set on GitHub by
  infra-v2 (`github_repo_secrets`).

## Native apps (iOS / Android)

`ios/` and `android/` are thin [Capacitor](https://capacitorjs.com) shells: the WebView loads the
deployed site (`server.url` in [capacitor.config.ts](capacitor.config.ts)) — there is no static
export. Rules for native code live in [AGENTS.md](AGENTS.md) §7.

The Capacitor CLI needs Node ≥22; this repo's default is Node 20, so prefix cap commands:

```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx cap sync
open ios/App/App.xcodeproj          # or: npx cap open ios
npx cap open android
```
### Testing local changes in the app

`server.url` is baked into the native projects at `cap copy`/`cap sync` time, so pointing the app
at your dev server means re-running copy with an override:

```bash
npm run dev                                                  # binds 0.0.0.0
PATH="/opt/homebrew/opt/node@22/bin:$PATH" \
  CAP_SERVER_URL=http://192.168.178.86:3000 npx cap copy ios  # your Mac's LAN IP
```

## Architecture

See [AGENTS.md](AGENTS.md) and [docs-internal/ARCHITECTURE.md](docs-internal/ARCHITECTURE.md). The layering is enforced by `eslint-plugin-boundaries`.


## License

[PolyForm Noncommercial 1.0.0](LICENSE.md) — source-available, not open source. Free for personal use and for charities, educational institutions, public research bodies, public health and safety organisations, environmental organisations, and government institutions, including CWA, every CWA chapter, and any municipality.

The Cycling Without Age name and logo are trademarks of Cycling Without Age and are not covered by this license. The logo artwork in `assets/` and the native app icons generated from it are copyright Cycling Without Age, used with permission, and carved out of the license — replace them with your own branding before deploying. See [NOTICE.md](NOTICE.md).

### Commercial use

Any other use — for example a for-profit care home operator running its own instance, or an agency selling hosting of it — needs a separate license. Write to info@codingforchange.com.
