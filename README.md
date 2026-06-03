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

## 🔄 Telemetry & Pipeline Realignment (Day 2 Complete)
Due to upstream version deprecations in `otelcol-contrib v0.100.0` (removal of the native Jaeger Thrift exporter) and silent serialization drops over standard OTLP HTTP channels, the telemetry pipeline was re-architected to route traces over the battle-tested Zipkin protocol.

### 🔌 Application Instrumentation & Exporter Layout
1. **Core SDK Engine (`src/middleware/tracer.ts`)**
   - Switched from OTLP to `@opentelemetry/exporter-zipkin` to guarantee trace delivery.
   - Configured to export spans directly to Jaeger's native Zipkin endpoint at `http://127.0.0.1:9411/api/v2/spans`.
   - Setup graceful `SIGINT` and `SIGTERM` handlers to cleanly flush the memory span buffers to the network layer before process termination.

2. **Runtime Environment Isolation**
   - Telemetry boundaries are enforced at the process boot stage by injecting the service name as an environment variable (`OTEL_SERVICE_NAME=banking-core-service`) to prevent fallback identity mapping in downstream dashboards.

### 🎯 Network Socket Verification Matrix (Updated)
Verified using `sudo ss -tulpn | grep -E '4317|4318|9411|16686|3000'`:
- `127.0.0.1:4317`  ──> Owned by `otelcol-contrib` (System Inbound Daemon)
- `127.0.0.1:9411`  ──> Owned by `jaeger-all-in-one` (Zipkin Ingestion Receiver)
- `*:16686`          ──> Owned by `jaeger-all-in-one` (Web UI Dashboard)
- `*:3000`           ──> Owned by `jaeger-all-in-one` / `tsx` (Express Server Global)

### 🧪 Pipeline Sanity Validation
End-to-end telemetry flow was verified by executing rapid structural transfer payloads from an external console to cross memory batching thresholds:
```bash
for i in {1..6}; do
  curl -X POST [http://127.0.0.1:3000/api/v1/transfer](http://127.0.0.1:3000/api/v1/transfer) \
       -H "Content-Type: application/json" \
       -d '{"amount": 250, "source": "savings", "destination": "checking"}'
done

Result: 100% of generated transaction spans successfully bypassed background OTLP loops, registering sub-2ms traces inside the Jaeger dashboard under the explicit banking-core-service identifier.
