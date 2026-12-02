import { parseUserUrl, cleanText } from '../utils/validators.js';
import { analyzeUrl } from '../services/urlAnalyzer.js';
import { analyzePolicyText, fetchPolicyText } from '../services/policyAnalyzer.js';
import { answerQuestion, isAiEnabled, getAiModel, summarizePolicyWithAi } from '../services/aiService.js';
import { saveHistory, getHistory, clearHistory } from '../services/historyService.js';
import { getDBStatus } from '../config/db.js';
import { ApiError } from '../middleware/errorHandler.js';

export function health(req, res) {
  res.json({
    status: 'ok',
    ai: { enabled: isAiEnabled(), provider: isAiEnabled() ? 'Google Gemini' : 'rule-based', model: isAiEnabled() ? getAiModel() : null },
    database: getDBStatus(),
    time: new Date().toISOString(),
  });
}

export async function analyzeUrlHandler(req, res) {
  const url = parseUserUrl(req.body?.url);
  const result = await analyzeUrl(url);
  await saveHistory({ type: 'url', input: result.url, score: result.score, category: result.category, summary: result.explanation });
  res.json(result);
}

export async function analyzePolicyHandler(req, res) {
  const { url, text, useAi } = req.body || {};
  let result;
  if (typeof text === 'string' && text.trim()) {
    const clean = cleanText(text, 100000, 'Policy text');
    if (clean.length < 200) throw new ApiError(400, 'Please paste the full privacy policy (at least 200 characters).');
    result = analyzePolicyText(clean, 'text');
  } else if (url) {
    const parsed = parseUserUrl(url);
    const fetched = await fetchPolicyText(parsed);
    result = analyzePolicyText(fetched.text, 'url', fetched.finalUrl);
  } else {
    throw new ApiError(400, 'Provide either a privacy policy URL or the policy text.');
  }

  if (useAi) result.aiSummary = await summarizePolicyWithAi(result.textForAi);

  await saveHistory({
    type: 'policy',
    input: result.sourceUrl || `Pasted text (${result.wordCount} words)`,
    score: result.concernScore,
    category: result.overallConcern,
    summary: result.summary,
  });
  res.json(result);
}

export async function askAiHandler(req, res) {
  const question = cleanText(req.body?.question, 1000, 'Question');
  const context = req.body?.context;
  const safeContext = context && ['url', 'policy'].includes(context.type) ? context : null;
  const result = await answerQuestion(question, safeContext);
  res.json(result);
}

export async function historyHandler(req, res) {
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
  res.json(await getHistory(limit));
}

export async function clearHistoryHandler(req, res) {
  await clearHistory();
  res.json({ message: 'History cleared.' });
}
