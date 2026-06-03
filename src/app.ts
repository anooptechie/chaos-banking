// CRITICAL: This import must happen first to trigger OTel network auto-patching!
import './middleware/tracer';

import express from 'express';
import { chaosMiddleware } from './middleware/chaos';
import bankingRouter from './routes/banking';

const app = express();
const PORT = 3000;

app.use(express.json());

// Mount chaos middleware before routing to ensure fault patterns execute globally
app.use(chaosMiddleware);

// Mount expanded banking route structures under v1 namespace boundary
app.use('/api/v1', bankingRouter);

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🏦 Chaos Banking Server listening globally on port ${PORT}`);
});
