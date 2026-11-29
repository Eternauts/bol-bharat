# syntax=docker/dockerfile:1

# ---- Build: static site with Vite ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- Serve: nginx on $PORT (Cloud Run sets PORT; defaults to 8080) ----
FROM nginx:alpine
ENV PORT=8080
# The nginx image runs envsubst on /etc/nginx/templates/*.template at start-up,
# writing /etc/nginx/conf.d/default.conf with the real port.
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
