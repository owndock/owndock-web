FROM golang:1.26.6-alpine@sha256:3889b425f035be855a72fb4755265311293b6d414521f0a519d819df32222d83 AS build
WORKDIR /src
COPY main.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/portal main.go
FROM scratch
COPY --from=build /out/portal /srv
COPY version /version
ENTRYPOINT ["/srv"]
