# Imagen de la web: los archivos compilados y nginx, que además lleva /api al backend. La usa el piloto (finanzas-backend/piloto).
# Las imágenes base van fijadas por digest: Dependabot propone las nuevas cada semana
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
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
