FROM --platform=$BUILDPLATFORM node:22.23.2-alpine@sha256:b6f26b36c8ff49624cfdac716b8ea1138d606df02586a77d364bb5536a634f85 AS build

ARG VERSION
ARG COMMIT
ARG BUILD_TIME

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
ENV OWNDOCK_WEB_VERSION=${VERSION} \
    OWNDOCK_WEB_COMMIT=${COMMIT} \
    OWNDOCK_WEB_BUILD_TIME=${BUILD_TIME} \
    OWNDOCK_WEB_RELEASE=1
RUN npm run build

FROM nginx:1.30.5-alpine-slim@sha256:0985e772fb9f729e6fa0980da05fca5d9c468e870eed43071545afa9d2e27d94

ARG VERSION
ARG COMMIT
ARG BUILD_TIME

LABEL org.opencontainers.image.title="OwnDock Web" \
      org.opencontainers.image.description="OwnDock delivery and operations control plane" \
      org.opencontainers.image.version=${VERSION} \
      org.opencontainers.image.revision=${COMMIT} \
      org.opencontainers.image.created=${BUILD_TIME} \
      org.opencontainers.image.source="https://github.com/owndock/owndock-web"

COPY --chown=nginx:nginx deploy/nginx-main.conf /etc/nginx/nginx.conf
COPY --chown=nginx:nginx deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build --chown=nginx:nginx /app/dist/ /usr/share/nginx/html/
RUN mkdir -p /tmp/nginx/client /tmp/nginx/proxy /tmp/nginx/fastcgi /tmp/nginx/uwsgi /tmp/nginx/scgi \
    && chown -R nginx:nginx /tmp/nginx

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/release.json || exit 1

CMD ["nginx", "-g", "daemon off;"]
