# Must stay on a Node with the Brotli RCE fix (PRD §13). Every FROM pins the
# image literally (Dependabot skips FROM ${ARG}); bump api/Dockerfile and
# web/Dockerfile together.
FROM node:24.24.0-alpine3.25 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
# web/public is empty and untracked, so a fresh clone has none.
RUN mkdir -p public
RUN npm run build

FROM node:24.24.0-alpine3.25 AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
