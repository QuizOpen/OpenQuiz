# OpenQuiz: API und Web-Oberfläche in einem Image.
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/android/package.json ./apps/android/
RUN npm ci
COPY apps ./apps
COPY scripts/version.ts scripts/licenses.ts ./scripts/
COPY data ./data
# Bilder der Infoseiten (apps/api/src/info.ts).
COPY docs/screenshots ./docs/screenshots
# Im Image gibt es kein Git: die CI übergibt die Version (siehe docs/release.md).
ARG APP_VERSION
RUN npm run build -w @openquiz/web

FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app /app
USER node
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "@openquiz/api"]
