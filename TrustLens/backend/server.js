import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { connectDB } from './config/db.js';
import apiRoutes from './routes/apiRoutes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();
const PORT = process.env.PORT || 5050;

// Allowed frontend origins (comma separated in .env)
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // Allow tools like curl/Postman (no origin), our React app, and the Chrome extension popup
      if (!origin || allowedOrigins.includes(origin) || origin.startsWith('chrome-extension://')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);
app.use(express.json({ limit: '500kb' }));

// Basic rate limiting to protect the API (and the LLM quota) from abuse
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a minute and try again.' },
  })
);

app.get('/', (req, res) => {
  res.json({ name: 'TrustLens API', docs: 'See /api/health' });
});

app.use('/api', apiRoutes);

app.use(notFound);
app.use(errorHandler);

connectDB().finally(() => {
  app.listen(PORT, () => {
    console.log(`TrustLens API running on http://localhost:${PORT}`);
  });
});
