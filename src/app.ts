// CRITICAL: This import must happen first to trigger OTel network auto-patching!
import './middleware/tracer';

import express from 'express';
import type { Request, Response } from 'express';
import { trace, context, SpanStatusCode } from '@opentelemetry/api';
import { chaosMiddleware } from './middleware/chaos';

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(chaosMiddleware);

app.post('/api/v1/transfer', async (req: Request, res: Response) => {
  // 1. CAPTURE CONTEXT IMMEDIATELY: Pull the active parent context at the very edge of the handler
  const parentContext = context.active();
  const activeSpan = trace.getSpan(parentContext);
  
  console.log("📥 Received incoming transfer request...");
  const transactionId = `tx_${Math.random().toString(36).substring(2, 11)}`;

  if (activeSpan) {
    activeSpan.setAttribute('banking.action', 'ledger_transfer');
    activeSpan.setAttribute('banking.transaction_id', transactionId);
    activeSpan.setAttribute('banking.source_account', req.body.source || 'anonymous');
    activeSpan.setAttribute('banking.destination_account', req.body.destination || 'anonymous');
    activeSpan.setAttribute('banking.amount', req.body.amount || 0);
  }

  // 2. GET TRACER & SPAWN CHILD: Chain this explicitly under the parent context
  const tracer = trace.getTracer('banking-core-service');
  const childSpan = tracer.startSpan('db.ledger_balance_check', {}, parentContext);

  try {
    childSpan.setAttribute('db.system', 'postgresql');
    childSpan.setAttribute('banking.action', 'read_balance');

    // Simulate database network I/O
    await new Promise((resolve) => setTimeout(resolve, 80));

    childSpan.setStatus({ code: SpanStatusCode.OK });
  } catch (err: any) {
    childSpan.setStatus({
      code: SpanStatusCode.ERROR,
      message: err.message,
    });
    childSpan.recordException(err);
  } finally {
    // CRITICAL: Spans must be explicitly ended to compute actual latency duration!
    childSpan.end();
  }

  return res.status(200).json({
    status: 'success',
    transaction_id: transactionId,
    message: 'Transfer request received by core banking pipeline.'
  });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🏦 Chaos Banking Server listening globally on port ${PORT}`);
});
