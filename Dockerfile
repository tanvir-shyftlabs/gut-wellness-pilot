# gut-wellness-pilot — single-host web-app image (FE at /, API at /api) — Node backend
# Stage 1: build the frontend
FROM node:22-alpine AS fe
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
# AI-Pilot [AAP-833]: frontend imports ../content (question bank)
COPY content/ /app/content/
COPY frontend/ .
RUN npm run build

# AI-Pilot [AAP-830]: bundle TS scoring and content into backend/dist/core.cjs
FROM node:22-alpine AS core
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY content/ /app/content/
COPY backend/ .
RUN npm run build

# Stage 3: Node backend + built static assets, served from ONE process on ONE port
FROM node:22-alpine
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ .
COPY --from=core /app/backend/dist ./dist
# Backend must serve ./public statically with an SPA fallback; API routes live under /api
COPY --from=fe /app/frontend/dist ./public
ENV PORT=8080
EXPOSE 8080
CMD ["node", "src/index.js"]
