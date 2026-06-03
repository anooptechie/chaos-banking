import { Router } from 'express';
import type { Request, Response } from 'express';
import { trace, context, SpanStatusCode } from '@opentelemetry/api';

const router = Router();
const tracer = trace.getTracer('banking-core-service');

// ==========================================
// 1. POST /api/v1/transfer
// ==========================================
router.post('/transfer', async (req: Request, res: Response) => {
  const parentContext = context.active();
  const activeSpan = trace.getSpan(parentContext);
  const transactionId = `tx_${Math.random().toString(36).substring(2, 11)}`;

  if (activeSpan) {
    activeSpan.setAttribute('banking.action', 'ledger_transfer');
    activeSpan.setAttribute('banking.transaction_id', transactionId);
    activeSpan.setAttribute('banking.source_account', req.body.source || 'anonymous');
    activeSpan.setAttribute('banking.destination_account', req.body.destination || 'anonymous');
    activeSpan.setAttribute('banking.amount', req.body.amount || 0);
  }

  const childSpan = tracer.startSpan('db.ledger_balance_check', {}, parentContext);
  try {
    childSpan.setAttribute('db.system', 'postgresql');
    childSpan.setAttribute('banking.action', 'read_balance');
    await new Promise((resolve) => setTimeout(resolve, 80));
    childSpan.setStatus({ code: SpanStatusCode.OK });
  } catch (err: any) {
    childSpan.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
    childSpan.recordException(err);
  } finally {
    childSpan.end();
  }

  return res.status(200).json({
    status: 'success',
    transaction_id: transactionId,
    message: 'Transfer request received by core banking pipeline.'
  });
});

// ==========================================
// 2. GET /api/v1/balance/:accountId
// ==========================================
router.get('/balance/:accountId', async (req: Request, res: Response) => {
  const parentContext = context.active();
  const activeSpan = trace.getSpan(parentContext);
  const accountId = req.params.accountId;

  if (activeSpan) {
    activeSpan.setAttribute('banking.action', 'view_balance');
    activeSpan.setAttribute('banking.account_id', accountId);
  }

  const childSpan = tracer.startSpan('db.query_balance', {}, parentContext);
  try {
    childSpan.setAttribute('db.system', 'postgresql');
    childSpan.setAttribute('db.operation', 'SELECT');
    
    // Simulate cache hit/miss query latency variation
    const queryLatency = Math.floor(Math.random() * 30) + 15; // 15ms - 45ms
    await new Promise((resolve) => setTimeout(resolve, queryLatency));
    
    childSpan.setStatus({ code: SpanStatusCode.OK });
  } catch (err: any) {
    childSpan.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
    childSpan.recordException(err);
  } finally {
    childSpan.end();
  }

  return res.status(200).json({
    status: 'success',
    account_id: accountId,
    balance: Math.floor(Math.random() * 5000) + 1200,
    currency: 'INR'
  });
});

// ==========================================
// 3. GET /api/v1/history/:accountId
// ==========================================
router.get('/history/:accountId', async (req: Request, res: Response) => {
  const parentContext = context.active();
  const activeSpan = trace.getSpan(parentContext);
  const accountId = req.params.accountId;

  if (activeSpan) {
    activeSpan.setAttribute('banking.action', 'audit_history');
    activeSpan.setAttribute('banking.account_id', accountId);
  }

  const childSpan = tracer.startSpan('db.fetch_history', {}, parentContext);
  try {
    childSpan.setAttribute('db.system', 'postgresql');
    childSpan.setAttribute('db.operation', 'SELECT_ALL');
    
    // Audit logs take longer to seek across database pages
    await new Promise((resolve) => setTimeout(resolve, 140)); // 140ms data compile
    
    childSpan.setStatus({ code: SpanStatusCode.OK });
  } catch (err: any) {
    childSpan.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
    childSpan.recordException(err);
  } finally {
    childSpan.end();
  }

  return res.status(200).json({
    status: 'success',
    account_id: accountId,
    records_returned: 3,
    history: [
      { id: 'tx_98b7c5a', type: 'credit', amount: 1200 },
      { id: 'tx_21fa4bc', type: 'debit', amount: 350 },
      { id: 'tx_0b0ctyv', type: 'credit', amount: 100 }
    ]
  });
});

export default router;
