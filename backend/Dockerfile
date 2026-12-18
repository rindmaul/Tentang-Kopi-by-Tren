# syntax=docker/dockerfile:1.7
# Build di luar beban VPS; container final tidak mengompilasi apa pun.
FROM golang:1.25.7-alpine AS build
WORKDIR /src
RUN apk add --no-cache ca-certificates git
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api \
 && CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/worker ./cmd/worker \
 && CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate \
 && CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/admin ./cmd/admin \
 && CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/seed ./cmd/seed

FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata \
 && adduser -D -H -u 10001 app
COPY --from=build /out/api /usr/local/bin/api
COPY --from=build /out/worker /usr/local/bin/worker
COPY --from=build /out/migrate /usr/local/bin/migrate
COPY --from=build /out/admin /usr/local/bin/admin
COPY --from=build /out/seed /usr/local/bin/seed
USER 10001
EXPOSE 8080
# CMD, bukan ENTRYPOINT: compose menjalankan migrate/worker/seed/admin lewat
# `command`. Dengan ENTRYPOINT api, semua service itu diam-diam menjalankan API.
CMD ["/usr/local/bin/api"]
