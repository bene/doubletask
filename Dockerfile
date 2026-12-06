# syntax=docker/dockerfile:1

# Keep in sync with the Deno version used for development.
ARG DENO_VERSION=2.9.8

# ---------------------------------------------------------------------------
# Build: install dependencies, build the web app + Nitro server, typecheck.
# ---------------------------------------------------------------------------
FROM denoland/deno:${DENO_VERSION} AS build
WORKDIR /app

# Dependency manifests first so the install layer is cached across code changes.
COPY package.json deno.lock ./
COPY packages/cli/package.json packages/cli/
COPY packages/emails/package.json packages/emails/
COPY packages/marketing/package.json packages/marketing/
COPY packages/shared/package.json packages/shared/
COPY packages/web/package.json packages/web/
COPY packages/worker/package.json packages/worker/
RUN deno install --frozen

COPY . .

# Vite runs before the typecheck because it generates the gitignored
# `routeTree.gen.ts` that the web package's types depend on.
RUN deno task --filter @doubletask/cli build \
 && deno task typecheck

# ---------------------------------------------------------------------------
# Runtime: the Nitro output is self-contained (PGlite, which can't be bundled,
# is copied into .output/server/node_modules), so only `.output` is needed.
# ---------------------------------------------------------------------------
FROM denoland/deno:${DENO_VERSION} AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000

COPY --from=build --chown=deno:deno /app/.output ./.output

# Without DATABASE_URL, the database (PGlite) lives in /app/.data (relative to the
# working directory). Mount a persistent volume here, or all users and tasks are
# lost on redeploy.
RUN mkdir -p /app/.data && chown deno:deno /app/.data
VOLUME ["/app/.data"]

USER deno
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["deno", "eval", "const r = await fetch(`http://127.0.0.1:${Deno.env.get('PORT') ?? 3000}/api/health`); if (!r.ok) Deno.exit(1);"]

CMD ["deno", "run", "-A", ".output/server/index.mjs"]
