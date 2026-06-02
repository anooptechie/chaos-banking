import { NodeSDK } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-grpc';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';

// Configure the OpenTelemetry SDK Node engine
const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter({
    url: '127.0.0.1:4317', // Clean host:port string without 'http://' to prevent silent drops
  }),
  instrumentations: [
    new HttpInstrumentation(),    // Generates parent traces for incoming HTTP transactions
    new ExpressInstrumentation(), // Hooks inside Express routers to track route execution paths
  ],
});

// Fire up the tracking engine
sdk.start();
console.log("🚀 OpenTelemetry SDK initialized over native gRPC (Port 4317).");

// Graceful infrastructure handlers to clean up queues before the app process drops
const flushAndExit = (signal: string) => {
  console.log(`\nReceived ${signal}. Flushing telemetry memory buffers to collector...`);
  sdk.shutdown()
    .then(() => console.log('OTel SDK terminated cleanly.'))
    .catch((err) => console.error('Error during OTel shutdown:', err))
    .finally(() => process.exit(0));
};

process.on('SIGTERM', () => flushAndExit('SIGTERM')); // Triggered by systemd stops
process.on('SIGINT',  () => flushAndExit('SIGINT'));  // Triggered by manual terminal Ctrl+C commands
