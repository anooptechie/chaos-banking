# Phase 2: Chaos Mesh Banking Lab (Telemetry Platform)

This repository contains the application layer and core configurations for a distributed tracing and runtime fault-injection lab deployed natively on an AWS EC2 instance.

## 🏢 Infrastructure Architecture (Day 1 Complete)
The observability pipeline is deployed as native Linux binaries managed via `systemd` on Ubuntu 24, avoiding containerization layers to maximize performance and study OS-level systems engineering.

### ⚙️ System Service Layout
1. **Jaeger Backend (`jaeger.service`)**
   - Location: `/home/ubuntu/jaeger/jaeger-all-in-one`
   - Configured via systemd to bind the gRPC ingestion model strictly to `127.0.0.1:14250` and disable its internal OTLP listener to avoid port collisions on `4317`.
   - Web UI exposed on port `16686`.

2. **OpenTelemetry Collector (`otelcol-contrib.service`)**
   - Location: `/etc/otelcol-contrib/config.yaml`
   - Configured with an OTLP receiver listening on `127.0.0.1:4317` to ingest traces from the application runtime and export them over gRPC to Jaeger.

### 🎯 Network Socket Verification Matrix
Verified using `sudo ss -tulpn | grep -E '4317|14250|16686'`:
- `127.0.0.1:14250` ──> Owned by `jaeger-all-in-one` (Ingestion)
- `127.0.0.1:4317`  ──> Owned by `otelcol-contrib` (OTel Collection Inbound)
- `*:16686`           ──> Owned by `jaeger-all-in-one` (Web UI Outbound)
