import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { SimpleSpanProcessor, BasicTracerProvider } from '@opentelemetry/sdk-trace-node';
import { Resource } from '@opentelemetry/resources';

const provider = new BasicTracerProvider({
  resource: new Resource({ 'service.name': 'banking-core-service' }),
});

const exporter = new OTLPTraceExporter({
  url: 'http://127.0.0.1:4321/v1/traces',
});

provider.addSpanProcessor(new SimpleSpanProcessor(exporter));
provider.register();

const tracer = provider.getTracer('test');
const span = tracer.startSpan('real-app-span');
span.setAttribute('test', 'true');
span.end();

await new Promise(resolve => setTimeout(resolve, 2000));
await provider.shutdown();
console.log('Done — check Jaeger now');
