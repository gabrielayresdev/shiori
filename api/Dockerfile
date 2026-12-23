# Must stay on a Node with the Brotli RCE fix (PRD §13). Every FROM pins the
# image literally (Dependabot skips FROM ${ARG}); bump api/Dockerfile and
# web/Dockerfile together.
FROM node:26.15.1-alpine3.25 AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

FROM deps AS migrate
USER node
ENV CHECKPOINT_DISABLE=1
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM node:26.15.1-alpine3.25 AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
# The Prisma client is already compiled into dist.
RUN npm ci --omit=dev --ignore-scripts

FROM node:26.15.1-alpine3.25 AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
