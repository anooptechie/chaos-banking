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

for i in {1..6}; do
  curl -X POST [http://127.0.0.1:3000/api/v1/transfer](http://127.0.0.1:3000/api/v1/transfer) \
       -H "Content-Type: application/json" \
       -d '{"amount": 250, "source": "savings", "destination": "checking"}'
done

Result: 100% of generated transaction spans successfully bypassed background OTLP loops, registering sub-2ms traces inside the Jaeger dashboard under the explicit banking-core-service identifier.


## 🧪 Manual Context Propagation & Fault Injection (Day 3 Complete)
The runtime was enhanced with an infrastructure-agnostic programmatic fault-injection layer to simulate downstream system degradation and protocol connection drops directly inside the application execution frame without altering binary systemd topologies.

### ⚙️ Telemetry & Middleware Layout
1. **Core OpenTelemetry Context Extractor (`src/middleware/chaos.ts`)**
   - Leverages `@opentelemetry/api` `context.active()` to intercept and bind metadata to the active execution frame without spawning isolated root loops.
   - Monitors ingress traffic for the explicit trigger header `x-chaos-mode` to evaluate telemetry overrides dynamically at runtime.

2. **Injected Failure Modes**
   - **`latency`**: Enforces an asynchronous promise-wrapped `setTimeout` block injecting a random execution penalty between 1000ms and 3000ms.
   - **`failure`**: Aborts the execution flow early, logging an explicit `ETIMEDOUT` database stack trace via `recordException`, stamping the span status to `ERROR`, and returning an uncacheable HTTP `500` JSON payload.

### 🎯 Network Socket Verification Matrix (Updated)
Verified using `sudo ss -tulpn | grep -E '9411|16686|3000'`:
- `127.0.0.1:9411`  ──> Owned by `jaeger-all-in-one` (Zipkin Trace Ingestion Receiver)
- `*:16686`          ──> Owned by `jaeger-all-in-one` (Web UI Outbound)
- `*:3000`           ──> Owned by `tsx` / `express` (Global Banking API Gateway Engine)

### 🧪 Fault Engine Verification Payloads
The asynchronous state tracking boundaries were verified by passing targeted control headers over the loopback interface:

# 1. Verify Trace Serialization and Latency Retention Over the Active Engine Loop
curl -i -H "Content-Type: application/json" \
     -H "x-chaos-mode: latency" \
     -d '{"amount": 100, "source": "savings", "destination": "checking"}' \
     [http://127.0.0.1:3000/api/v1/transfer](http://127.0.0.1:3000/api/v1/transfer)

# 2. Verify Explicit Status Exception Handling and UI Red-Badge Mapping
curl -i -H "Content-Type: application/json" \
     -H "x-chaos-mode: failure" \
     -d '{"amount": 500, "source": "savings", "destination": "checking"}' \
     [http://127.0.0.1:3000/api/v1/transfer](http://127.0.0.1:3000/api/v1/transfer)

Result: Injected execution frames successfully evaluated. Latency traces registered precise duration expansion inside Jaeger matching the chaos.latency_ms tracking attributes. Fault requests registered immediate HTTP 500 server errors with complete serialized stack traces bound under the global banking-core-service identifier.


## 階 Manual Child Spans & Waterfall Hierarchies (Day 4 Complete)
To prevent disconnected root loops and capture granular downstream workflows, the application layer was updated to instantiate custom transaction-scoped telemetry spans anchored cleanly within the active asynchronous context.

### 🔌 Span Cascade & Execution Design
1. **Tracer Instantiation (`src/app.ts`)**
   - Initialized a named tracker interface bounded under the service identity (`banking-core-service`) to preserve domain isolation.
   - Leverages `context.active()` at the absolute edge of the route execution context to fetch the ambient parent HTTP span from memory.

2. **Downstream IO Simulation Block**
   - Spawns a dedicated child span (`db.ledger_balance_check`) explicitly linked to the parent request context.
   - Stamps targeted execution indicators (`db.system=postgresql`, `banking.action=read_balance`) to isolate database tracing footprints.
   - Enforces explicit lifecycle execution using a structured `try/catch/finally` block to ensure `childSpan.end()` evaluates precise execution latency even during unhandled handler panic modes.

### 🎯 Network Socket Verification Matrix (Updated)
Verified using `sudo ss -tulpn | grep -E '9411|16686|3000'`:
- `127.0.0.1:9411`  ──> Owned by `jaeger-all-in-one` (Zipkin Trace Ingestion Receiver)
- `*:16686`          ──> Owned by `jaeger-all-in-one` (Web UI Outbound)
- `*:3000`           ──> Owned by `tsx` / `express` (Global Banking API Gateway Engine)

### 🧪 Waterfall Architecture Verification Payload
Verified the propagation tree structure by firing a clean operational payload across the network boundary:

curl -i -H "Content-Type: application/json" \
     -d '{"amount": 250, "source": "savings", "destination": "checking"}' \
     [http://127.0.0.1:3000/api/v1/transfer](http://127.0.0.1:3000/api/v1/transfer)


Result: Total Spans value successfully advanced from 1 to 2. Jaeger cleanly rendered a multi-tier dependency waterfall tree displaying db.ledger_balance_check nested indented inside the HTTP POST timeline frame with an independent ~80ms hardware delay trace.


## 🛣️ Route Expansion & Full Span Coverage (Day 5 Complete)
The application architecture was refactored from single inline route structures into a decoupled, modular Express Router pipeline (`src/routes/banking.ts`) to comprehensively cover core ledger operations under unified telemetry constraints.

### 📐 Expanded Telemetry Fingerprints
Every ingress channel maps custom metadata parameters to the parent execution frame before delegating IO tasks to matching database child spans:

1. **`GET /api/v1/balance/:accountId`**
   - **Parent Attributes**: `banking.action=view_balance`, `banking.account_id`
   - **Child Operation**: `db.query_balance` (Captures mock hardware query seek variations of 15ms - 45ms)

2. **`GET /api/v1/history/:accountId`**
   - **Parent Attributes**: `banking.action=audit_history`, `banking.account_id`
   - **Child Operation**: `db.fetch_history` (Captures disk page scans simulating a fixed 140ms data compile layout)

### 🎯 Network Socket Verification Matrix (Updated)
Verified using `sudo ss -tulpn | grep -E '9411|16686|3000'`:
- `127.0.0.1:9411`  ──> Owned by `jaeger-all-in-one` (Zipkin Trace Ingestion Receiver)
- `*:16686`          ──> Owned by `jaeger-all-in-one` (Web UI Outbound)
- `*:3000`           ──> Owned by `tsx` / `express` (Global Banking API Gateway Engine)

### 🧪 Multi-Route Execution Verification Payloads
The structural verification across the expanded API surface area was confirmed using targeted loopback inquiries:


# 1. Verify Balance Query Ingress and Variable Database Seek Simulation Loop
curl -i [http://127.0.0.1:3000/api/v1/balance/acc_99382](http://127.0.0.1:3000/api/v1/balance/acc_99382)

# 2. Verify Deep History Ledger Fetch and Long-Tail Disk Scan Delay
curl -i [http://127.0.0.1:3000/api/v1/history/acc_99382](http://127.0.0.1:3000/api/v1/history/acc_99382)

# 3. Verify End-to-End Fault Resilience Interception Across Expanded Routes
curl -i -H "x-chaos-mode: latency" [http://127.0.0.1:3000/api/v1/balance/acc_99382](http://127.0.0.1:3000/api/v1/balance/acc_99382)

Result: Router migration completed cleanly. Jaeger interface dropdown parameters successfully registered three active operational signatures: db.ledger_balance_check, db.query_balance, and db.fetch_history. Multi-tier execution timelines show perfect parent-child indentation matching real network/IO block distributions.


## ⚖️ Automated Load Testing & Anomaly Profiles (Day 6 Complete)
The full API pipeline was subjected to concurrent transactional simulation runs utilizing the Grafana k6 engine to establish runtime baselines and observe structural telemetry profiles under heavy load.

### 📊 Simulation Run Configuration
- **Concurrency Curve**: Gradual ramp-up from 0 to 15 Virtual Users (VUs) over 10s, sustained load for 30s, and a 5s cool-down.
- **Traffic Split**: 40% Balance Inquiries (`GET`), 30% Ledger History Queries (`GET`), 30% Funds Transfers (`POST`).
- **Anomaly Injection Rate**: 10% dynamic probability for artificial latency generation (1s–3s), 10% probability for structural application failure triggers.

### 📉 k6 Performance Metric Evaluation Matrix
- **Total Requests Executed**: 443 iterations (~9.70 reqs/sec)
- **Global Error Signature (`http_req_failed`)**: 10.83% (48 structural drops matching the expected 10% failure injection profile)
- **Functional Assertions (`checks_succeeded`)**: 100% verification across all evaluated states (`200 OK` on clean paths, structured `500 Internal Error` on failure branches)
- **Latency Spectrum (`http_req_duration`)**:
  - `Median (p50)`: 82.66ms (Standard uninhibited ledger query and internal IO loop processing time)
  - `Long-Tail (p90)`: 1.29s (Symptom of the asynchronous promise-wrapped chaos engine delay blocks)
  - `Peak (p95)`: 2.12s (Maximum delay compounding during high-latency evaluation windows)

**Result:** Verified multi-route tracking capability under concurrent volume. The error interception frameworks maintained strict data serialization stability. The Jaeger UI dashboard successfully populated distinct traces showing a realistic mix of healthy application cascades, elongated execution timelines, and crimson failure tags across all endpoints.


## 🌟 Structured Span Events & Micro-Diagnostics (Day 7 Complete)
The observability telemetry was finalized by integrating fine-grained, in-line span events inside active database operations to log execution transitions dynamically without creating detached logging contexts.

### 🔬 Telemetry Logging Micro-Architecture
Rather than outputting unstructured console lines, contextual milestones are bound to the `db.ledger_balance_check` execution span lifecycle using `childSpan.addEvent()` to capture micro-timestamped operations:

1. **`ledger.lock_acquired`** – Emitted immediately upon handler entry to map data isolation concurrency initialization parameters.
2. **`ledger.balance_deducted`** – Emitted exactly after the primary source-account debit routine to track asset state adjustments.
3. **`ledger.balance_credited`** – Emitted upon successful ledger commit to confirm the transfer execution pipeline loop completed.

### 🎯 Network Socket Verification Matrix (Final State)
Verified using `sudo ss -tulpn | grep -E '9411|16686|3000'`:
- `127.0.0.1:9411`  ──> Owned by `jaeger-all-in-one` (Zipkin Trace Ingestion Receiver)
- `*:16686`          ──> Owned by `jaeger-all-in-one` (Web UI Outbound)
- `*:3000`           ──> Owned by `tsx` / `express` (Global Banking API Gateway Engine)

### 🧪 Event Trace Verification Payload
The correctness of the fine-grained diagnostic stream was verified under multi-user simulation volume via our automated testing suite:

```bash
k6 run tests/load_simulation.js

Result: Structured event emission successfully validated. The Jaeger UI Logs drop-down maps exact micro-timestamp milestones (17µs, 40.29ms, and 80.54ms) within individual transaction parent rows, capturing step-by-step state changes along with their respective business data payloads.
