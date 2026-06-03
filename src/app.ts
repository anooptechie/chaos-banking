// CRITICAL: This import must happen first to trigger OTel network auto-patching!
import './middleware/tracer'; 

import express from 'express';
import type { Request, Response } from 'express';

const app = express();
const PORT = 3000;

app.use(express.json());

app.post('/api/v1/transfer', (req: Request, res: Response) => {
  console.log("📥 Received incoming transfer request...");
  return res.status(200).json({
    status: 'success',
    transaction_id: `tx_${Math.random().toString(36).substring(2, 11)}`,
    message: 'Transfer request received by core banking pipeline.'
  });
});

// Capture the server reference to keep the internal socket pipeline explicitly alive
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🏦 Chaos Banking Server listening globally on port ${PORT}`);
});
