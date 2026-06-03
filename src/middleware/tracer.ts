import { NodeSDK } from '@opentelemetry/sdk-node';
import { ZipkinExporter } from '@opentelemetry/exporter-zipkin';
import { SimpleSpanProcessor } from '@opentelemetry/sdk-trace-node';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';

const exporter = new ZipkinExporter({
  url: 'http://127.0.0.1:9411/api/v2/spans',
  serviceName: 'banking-core-service',
});

const sdk = new NodeSDK({
  spanProcessor: new SimpleSpanProcessor(exporter),
  instrumentations: [
    new HttpInstrumentation(),
    new ExpressInstrumentation(),
  ],
});

sdk.start();
console.log("🚀 OTel initialized with Zipkin exporter");

const flushAndExit = (signal: string) => {
  sdk.shutdown()
    .then(() => console.log('OTel SDK terminated cleanly.'))
    .catch((err) => console.error('Error during OTel shutdown:', err))
    .finally(() => process.exit(0));
};

process.on('SIGTERM', () => flushAndExit('SIGTERM'));
process.on('SIGINT',  () => flushAndExit('SIGINT'));
