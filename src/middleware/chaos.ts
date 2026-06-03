import type { Request, Response, NextFunction } from 'express';
import { trace, context, SpanStatusCode } from '@opentelemetry/api';

export async function chaosMiddleware(req: Request, res: Response, next: NextFunction) {
  // CORRECT WAY: Pass the active context directly from the context manager
  const currentSpan = trace.getSpan(context.active());

  const chaosMode = req.header('x-chaos-mode');

  if (chaosMode && currentSpan) {
    // Tag the span so we can easily filter by chaos types inside the Jaeger UI
    currentSpan.setAttribute('chaos.enabled', true);
    currentSpan.setAttribute('chaos.mode', chaosMode);

    // MODE A: Injected Latency / Performance Degradation
    if (chaosMode === 'latency') {
      const delay = Math.floor(Math.random() * 2000) + 1000; // 1s to 3s delay
      currentSpan.setAttribute('chaos.latency_ms', delay);
      
      console.warn(`⏳ [CHAOS ENGINE] Injecting artificial latency: ${delay}ms`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    // MODE B: Hard System Failure / Service Disruption
    if (chaosMode === 'failure') {
      console.error(`💥 [CHAOS ENGINE] Triggering hard runtime failure exception.`);
      
      const chaosError = new Error('Chaos Engine simulated a critical banking failure.');
      
      // Record the exception to the span so it highlights red in Jaeger
      currentSpan.recordException(chaosError);
      currentSpan.setStatus({
        code: SpanStatusCode.ERROR,
        message: chaosError.message,
      });

      // Terminate the request cycle early with a 500 server error
      res.status(500).json({
        status: 'error',
        error_code: 'ERR_CHAOS_INJECTED',
        message: 'Internal ledger synchronization failure occurred.',
      });
      return;
    }
  }

  next();
}
