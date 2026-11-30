# syntax=docker/dockerfile:1
# Bol Bharat WhatsApp bot. Build from this folder: docker build -t bol-bharat-whatsapp .

# ---- Build: bundle the TypeScript with esbuild ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY tsconfig.json ./
COPY src ./src
RUN npm rebuild esbuild && npm run build

# ---- Runtime dependencies only ----
# better-sqlite3 is a native module; the compilers it may need stay in this
# stage and never reach the final image.
FROM node:22-alpine AS deps
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ---- Run ----
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=8080
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# SQLite lives in DATA_DIR (default ./data = /app/data; Cloud Run uses /tmp/data).
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 8080
# Credentials come from the environment at run time (TWILIO_ACCOUNT_SID,
# TWILIO_AUTH_TOKEN, optional TWILIO_WHATSAPP_FROM, PUBLIC_URL). None are baked in.
CMD ["node", "dist/index.js"]
