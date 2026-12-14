# ==============================================================================
# Stage 1: Build React + Vite Frontend
# ==============================================================================
FROM node:22-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ==============================================================================
# Stage 2: Build Node.js + TypeScript Backend
# ==============================================================================
FROM node:22-alpine AS server-builder
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

# ==============================================================================
# Stage 3: Production Runtime
# ==============================================================================
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV THUMBNAILS_DIR=/data/thumbnails

RUN apk add --no-cache ffmpeg

COPY server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=server-builder /app/server/dist ./dist
COPY --from=server-builder /app/server/src/db/migrations ./dist/db/migrations
COPY --from=client-builder /app/client/dist ./public

EXPOSE 3001
CMD ["node", "dist/index.js"]
