# Imagen de la web: los archivos compilados y nginx, que además lleva /api al backend. La usa el piloto (finanzas-backend/piloto).
# Las imágenes base van fijadas por digest: Dependabot propone las nuevas cada semana
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && node tools/nginx.mjs > nginx.conf

FROM nginxinc/nginx-unprivileged:alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e
USER root
RUN apk upgrade --no-cache && rm /usr/share/nginx/html/*
USER 101
COPY --from=build /app/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/finanzas-web/browser /usr/share/nginx/html
EXPOSE 8080
