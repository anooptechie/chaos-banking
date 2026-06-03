// CRITICAL: This import must happen first to trigger OTel network auto-patching!
import './middleware/tracer';

import express from 'express';
import type { Request, Response } from 'express';
import { trace, context } from '@opentelemetry/api'; // 1. Imported context alongside trace
import { chaosMiddleware } from './middleware/chaos';

const app = express();
const PORT = 3000;

// Standard global middleware parser
app.use(express.json());

// Mount the Day 3 Fault-Injection and Context Propagation layer globally
app.use(chaosMiddleware);

// Core Banking Transfer API Route
app.post('/api/v1/transfer', (req: Request, res: Response) => {
  console.log("📥 Received incoming transfer request...");

  // 2. FIXED: Swapped trace.getActiveContext() for context.active()
  const activeSpan = trace.getSpan(context.active());
  
  // Generate a distinct, trackable ledger transaction identity string
  const transactionId = `tx_${Math.random().toString(36).substring(2, 11)}`;

  if (activeSpan) {
    // Stamp the span with critical business context for precise trace auditing
    activeSpan.setAttribute('banking.action', 'ledger_transfer');
    activeSpan.setAttribute('banking.transaction_id', transactionId);
    activeSpan.setAttribute('banking.source_account', req.body.source || 'anonymous');
    activeSpan.setAttribute('banking.destination_account', req.body.destination || 'anonymous');
    activeSpan.setAttribute('banking.amount', req.body.amount || 0);
  }

  return res.status(200).json({
    status: 'success',
    transaction_id: transactionId,
    message: 'Transfer request received by core banking pipeline.'
  });
});

// Capture the server reference to keep the internal socket pipeline explicitly alive
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🏦 Chaos Banking Server listening globally on port ${PORT}`);
});
