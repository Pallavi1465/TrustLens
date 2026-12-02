import { Router } from 'express';
import {
  health,
  analyzeUrlHandler,
  analyzePolicyHandler,
  askAiHandler,
  historyHandler,
  clearHistoryHandler,
} from '../controllers/analysisController.js';

const router = Router();

router.get('/health', health);
router.post('/analyze-url', analyzeUrlHandler);
router.post('/analyze-policy', analyzePolicyHandler);
router.post('/ask-ai', askAiHandler);
router.get('/history', historyHandler);
router.delete('/history', clearHistoryHandler);

export default router;
