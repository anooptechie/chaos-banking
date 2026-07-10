# Chaos Banking Lab — Observability Platform

A production-style distributed tracing platform built on AWS EC2, designed to answer a real engineering question: **how do you make a backend system fully visible without sacrificing performance?**

Built with Node.js, Express, OpenTelemetry, and Jaeger — running as native Linux services on Ubuntu, managed via systemd.

---

## What This Project Does

This project instruments a banking API with a full observability stack. Every HTTP request, every database operation, and every injected failure produces a structured, correlated trace visible in the Jaeger UI.

The system supports three request modes:

| Mode | Behaviour |
|---|---|
| Normal | Request processes cleanly, trace shows sub-5ms execution |
| `x-chaos-mode: latency` | 1–3 second artificial delay injected, visible as a long span in Jaeger |
| `x-chaos-mode: failure` | Request fails with 503, span marked ERROR with exception recorded |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js, TypeScript, Express |
| Tracing SDK | OpenTelemetry (`@opentelemetry/sdk-node`) |
| Trace Exporter | Zipkin (`@opentelemetry/exporter-zipkin`) |
| Trace Backend | Jaeger All-In-One v1.57 |
| Infrastructure | AWS EC2, Ubuntu 24, systemd |
| Load Testing | Grafana k6 |

---

## API Endpoints

```
POST /api/v1/transfer              # Funds transfer with ledger balance check
GET  /api/v1/balance/:accountId    # Account balance query
GET  /api/v1/history/:accountId    # Transaction history fetch
```

Each endpoint produces a **parent-child trace hierarchy** in Jaeger:

```
POST /api/v1/transfer  →  82ms  (parent span)
  └── db.ledger_balance_check  →  80ms  (child span)
        ├── ledger.lock_acquired       @ 15µs
        ├── ledger.balance_deducted    @ 40ms
        └── ledger.balance_credited    @ 80ms
```

---

## Key Engineering Decisions

### 1. Native Binaries over Docker
Jaeger and the OTel Collector run as native systemd services rather than containers. This gave hands-on experience with Linux service management, process supervision, and port-level debugging — skills closer to real infrastructure work than a Docker Compose abstraction.

### 2. Zipkin Protocol over OTLP
The original design used OTLP HTTP to forward traces through the OTel Collector to Jaeger. After debugging 9 distinct failure modes — port collisions, protocol mismatches, version deprecations, and silent exporter failures — the pipeline was re-architected to use the Zipkin protocol directly. Zipkin is battle-tested with Jaeger and eliminated the silent failure modes that plagued the OTLP path.

### 3. Manual Span Creation with context.active()
Rather than relying entirely on auto-instrumentation, child spans are manually created and explicitly chained to the active request context using `context.active()`. This creates the nested waterfall hierarchy visible in Jaeger and ensures database operations appear as children of their parent HTTP request — not as disconnected root spans.

### 4. Span Events over Log Statements
Critical business milestones are attached directly to active spans using `childSpan.addEvent()` rather than written as separate log lines. This eliminates the need to correlate logs and traces across two separate systems during incident investigation.

---

## Infrastructure Layout

```
AWS EC2 (Ubuntu 24)
├── Express App (port 3000)           — Banking API
├── Jaeger All-In-One (port 16686)    — Trace storage + UI
│     └── Zipkin receiver (port 9411) — Trace ingestion
└── OTel Collector (port 4317/4318)   — Optional collection layer
```

All inter-service traffic stays on `localhost`. Port 3000 and 16686 are the only ports exposed externally, restricted to a specific IP via AWS Security Group.

---

## Load Test Results (k6)

Sustained load test: 15 virtual users, 30 seconds, across all three endpoints.

| Metric | Result |
|---|---|
| Total requests | 443 (~9.70 req/s) |
| Error rate | 10.83% (matching 10% chaos injection probability) |
| Assertion pass rate | 100% |
| Median latency (p50) | 82.66ms |
| p90 latency | 1.29s |
| p95 latency | 2.12s |

The p90 and p95 spikes reflect intentional chaos latency injection (1–3s delays). Normal requests consistently completed under 100ms.

---

## What I Learned

- **Observability tooling fails silently.** The OTel SDK never crashes your app on export errors. Every misconfiguration — wrong port, wrong protocol, wrong exporter version — produces zero error logs. Debugging required isolating each layer of the pipeline independently.

- **Import order determines trace completeness.** OpenTelemetry must be initialized before any other module is imported. If Express loads first, parts of the request lifecycle escape instrumentation entirely.

- **context.active() is what creates the waterfall.** Calling `tracer.startSpan()` without passing the active context creates a root span — a completely separate trace in Jaeger. Passing `context.active()` chains the new span as a child. One line of code, completely different debugging experience.

- **Span events replace log correlation.** Attaching milestones directly to spans means one tool, one timeline, zero manual timestamp alignment during incidents.

---

## Running the Project

### Prerequisites
- AWS EC2 instance (Ubuntu 24, t3.small or larger)
- Node.js v20+
- Jaeger All-In-One binary
- otelcol-contrib (optional)

### Start Jaeger
```bash
sudo systemctl start jaeger
```

### Start the App
```bash
cd chaos-banking
OTEL_SERVICE_NAME=banking-core-service npx tsx src/app.ts
```

### Fire Test Requests
```bash
# Normal request
curl -X POST http://localhost:3000/api/v1/transfer \
  -H "Content-Type: application/json" \
  -d '{"amount": 100, "source": "savings", "destination": "checking"}'

# Latency injection
curl -X POST http://localhost:3000/api/v1/transfer \
  -H "Content-Type: application/json" \
  -H "x-chaos-mode: latency" \
  -d '{"amount": 100, "source": "savings", "destination": "checking"}'

# Failure injection
curl -X POST http://localhost:3000/api/v1/transfer \
  -H "Content-Type: application/json" \
  -H "x-chaos-mode: failure" \
  -d '{"amount": 100, "source": "savings", "destination": "checking"}'
```

### View Traces
Open `http://<YOUR_EC2_IP>:16686` in your browser, select `banking-core-service` from the dropdown, and click **Find Traces**.

### Run Load Test
```bash
k6 run tests/load_simulation.js
```

---

## Infrastructure Config Files

See the `/infra` directory for:
- `jaeger.service` — systemd unit file for Jaeger
- `otelcol-config.yaml` — OTel Collector configuration

---

## Project Context

This is Phase 2 of a 4-phase backend systems engineering portfolio:

| Phase | Project | Focus |
|---|---|---|
| 1 | Multi-Tenant Analytics | PostgreSQL storage engines, B-Tree vs BRIN indexing, PgBouncer |
| 2 | **Chaos Banking Lab** | **Distributed tracing, OpenTelemetry, chaos engineering** |
| 3 | Fleet Geo-Tracking | Kafka, event streaming, consumer groups |
| 4 | Stock Ticker | gRPC, Protocol Buffers, bidirectional streaming |
