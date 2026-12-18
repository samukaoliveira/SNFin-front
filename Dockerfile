FROM node:22-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
RUN apk add --no-cache gettext
COPY --from=build /app/dist/snfin-front/browser/ /usr/share/nginx/html/
COPY nginx/default.conf.template /etc/nginx/default.conf.template
COPY docker-entrypoint.sh /docker-entrypoint-custom.sh
RUN chmod +x /docker-entrypoint-custom.sh

ENV API_UPSTREAM=contas-java:8080
EXPOSE 80
ENTRYPOINT ["/docker-entrypoint-custom.sh"]
