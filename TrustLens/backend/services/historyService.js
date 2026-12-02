import Analysis from '../models/Analysis.js';
import { isDBConnected } from '../config/db.js';

// Used when MongoDB is not configured (lost on server restart)
const memoryHistory = [];

export async function saveHistory(entry) {
  const record = { ...entry, input: String(entry.input).slice(0, 2048), summary: entry.summary?.slice(0, 1000) };
  try {
    if (isDBConnected()) {
      await Analysis.create(record);
      return;
    }
  } catch (err) {
    console.error('Failed to save history to MongoDB:', err.message);
  }
  memoryHistory.unshift({ ...record, _id: String(Date.now()) + Math.random().toString(16).slice(2, 6), createdAt: new Date() });
  memoryHistory.splice(50);
}

export async function getHistory(limit = 10) {
  if (isDBConnected()) {
    const items = await Analysis.find().sort({ createdAt: -1 }).limit(limit).lean();
    return { storage: 'mongodb', items };
  }
  return { storage: 'memory', items: memoryHistory.slice(0, limit) };
}

export async function clearHistory() {
  if (isDBConnected()) await Analysis.deleteMany({});
  memoryHistory.length = 0;
}
