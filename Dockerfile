# Builds Like Her and serves it with nginx under /lh/ (as the hosted site does).
#   docker build -t like-her . && docker run -p 8080:8080 -e SITE_ORIGIN=http://localhost:8080 -e RELAY_TOKEN=... like-her
FROM node:22-alpine AS build
WORKDIR /app
COPY . .
RUN node likeher/scripts/build.mjs
# Europe PMC's copy of every quoted paper, fetched now and saved in the image (the relay's fallback after a restart,
# and the saved check the page shows when Europe PMC is slow). Papers it cannot fetch keep the committed check.
RUN node likeher/scripts/epmc_bake.mjs --budget 200 --xml-dir likeher/site/epmc-saved || echo "Europe PMC bake skipped"

FROM nginx:1.27-alpine
COPY deploy/default.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/nginx.conf /etc/nginx/nginx.conf
COPY deploy/njs/ /etc/nginx/njs/
ENV RELAY_TOKEN="" SITE_ORIGIN="http://localhost:8080"
RUN apk add --no-cache ca-certificates >/dev/null
COPY --from=build /app/likeher/site /usr/share/nginx/html/lh/
EXPOSE 8080
