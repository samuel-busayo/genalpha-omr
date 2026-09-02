FROM rust:1.82-slim-bookworm AS builder

WORKDIR /app

# Install system dependencies for SQLx native TLS
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Cache dependencies layer first
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs
RUN cargo build --release --bin server
RUN rm -rf src

# Build real application
COPY . .
RUN touch src/main.rs && cargo build --release --bin server

# ── Runtime image ────────────────────────────────────────────────────────────
FROM debian:bookworm-slim AS runtime

RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --from=builder /app/target/release/server ./server
COPY --from=builder /app/migrations ./migrations

# Non-root user for security
RUN useradd -m -u 1001 omrapi
USER omrapi

EXPOSE 8080

CMD ["./server"]
