import 'dotenv/config';
import express from 'express';
import fetch from 'node-fetch';
import path from 'path';
import { fileURLToPath } from 'url';
import { calculateChart } from './src/server/astro-engine.js';

const app = express();
const port = Number(process.env.PORT) || 3001;
const root = path.dirname(fileURLToPath(import.meta.url));
const aiApiUrl = process.env.AI_API_URL?.trim();
const aiApiKey = process.env.AI_API_KEY?.trim();
const aiModel = process.env.AI_MODEL?.trim();
const geocodeApiKey = process.env.GEOCODE_API_KEY?.trim();
const allowedOrigins = new Set(
  (process.env.CORS_ORIGIN || '').split(',').map(origin => origin.trim()).filter(Boolean)
);

app.disable('x-powered-by');
app.use((req, res, next) => {
  const origin = req.get('Origin');
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});
app.use(express.json({ limit: '512kb' }));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(aiApiUrl && aiModel),
    geocoderConfigured: Boolean(geocodeApiKey)
  });
});

app.get('/vendor/react.js', (req, res) => {
  res.sendFile(path.join(root, 'node_modules', 'react', 'umd', 'react.production.min.js'));
});

app.get('/vendor/react-dom.js', (req, res) => {
  res.sendFile(path.join(root, 'node_modules', 'react-dom', 'umd', 'react-dom.production.min.js'));
});

app.get('/app.js', (req, res) => {
  res.sendFile(path.join(root, 'src', 'main.js'));
});

app.get('/styles.css', (req, res) => {
  res.sendFile(path.join(root, 'src', 'styles.css'));
});

app.post('/api/calculate', async (req, res) => {
  try {
    const chart = await calculateChart(req.body || {});
    res.json(chart);
  } catch (error) {
    const status = /must be|Enter a|Lunar node/.test(error.message) ? 400 : 500;
    res.status(status).json({ error: error.message || 'Chart calculation failed.' });
  }
});

app.get('/api/geocode', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length > 200) {
    return res.status(400).json({ error: 'Enter a location with no more than 200 characters.' });
  }
  if (!geocodeApiKey) {
    return res.status(503).json({ error: 'Geocoding is not configured. Add GEOCODE_API_KEY to the server .env file.' });
  }

  const requestedLimit = Number(req.query.limit) || 1;
  const limit = Math.max(1, Math.min(5, Math.floor(requestedLimit)));
  const url = new URL('https://geocode.maps.co/search');
  url.searchParams.set('q', query);
  url.searchParams.set('api_key', geocodeApiKey);
  url.searchParams.set('limit', String(limit));

  try {
    const response = await fetch(url.toString(), { timeout: 15000 });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      return res.status(502).json({ error: `Geocoding provider returned HTTP ${response.status}.` });
    }
    if (!Array.isArray(payload)) {
      return res.status(502).json({ error: 'Geocoding provider returned an invalid response.' });
    }
    return res.json(payload);
  } catch (error) {
    return res.status(502).json({ error: `Geocoding request failed: ${error.message}` });
  }
});

app.post('/api/astrology-chat', async (req, res) => {
  const { question, context, history } = req.body || {};
  if (typeof question !== 'string' || !question.trim() || question.length > 3000) {
    return res.status(400).json({ error: 'Question must contain 1–3000 characters.' });
  }
  if (context === undefined || context === null || typeof context !== 'object') {
    return res.status(400).json({ error: 'Chart context must be a JSON object.' });
  }
  const contextText = JSON.stringify(context);
  if (contextText.length > 120000) {
    return res.status(413).json({ error: 'Chart context is too large. Select a narrower data context and refresh.' });
  }
  if (!aiApiUrl || !aiModel) {
    return res.status(503).json({ error: 'AI is not configured. Set AI_API_URL and AI_MODEL in the server .env file.' });
  }

  const messages = [{
    role: 'system',
    content: 'You are an assistant explaining the astrology information supplied by the user. Use only the provided chart context when discussing the chart, say when information is missing, and do not present astrological interpretations as scientific fact or as medical, legal, or financial advice.'
  }];
  const cleanHistory = Array.isArray(history)
    ? history.filter(item =>
      item && (item.role === 'user' || item.role === 'assistant') &&
      typeof item.content === 'string'
    ).slice(-10)
    : [];
  if (cleanHistory.length) {
    const last = cleanHistory[cleanHistory.length - 1];
    if (last.role === 'user' && last.content.trim() === question.trim()) cleanHistory.pop();
  }
  cleanHistory.forEach(item => {
    messages.push({ role: item.role, content: item.content.slice(0, 6000) });
  });
  messages.push({
    role: 'user',
    content: `Question: ${question.trim()}\n\nChart context:\n${contextText}`
  });

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (aiApiKey) headers.Authorization = `Bearer ${aiApiKey}`;
    const response = await fetch(aiApiUrl, {
      method: 'POST',
      headers,
      timeout: 45000,
      body: JSON.stringify({ model: aiModel, messages, temperature: 0.4 })
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = payload?.error?.message || `AI provider returned HTTP ${response.status}.`;
      return res.status(502).json({ error: detail });
    }
    const answer = payload?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      return res.status(502).json({ error: 'AI provider returned an empty or unsupported response.' });
    }
    return res.json({ answer: answer.trim() });
  } catch (error) {
    return res.status(502).json({ error: `AI request failed: ${error.message}` });
  }
});

app.use(express.static(path.join(root, 'public')));

app.get('*', (req, res, next) => {
  if (req.accepts('html')) {
    return res.sendFile(path.join(root, 'index.html'), error => {
      if (error) next();
    });
  }
  return next();
});

app.use((error, req, res, next) => {
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  console.error(error);
  return res.status(500).json({ error: 'Unexpected server error.' });
});

app.listen(port, () => {
  console.log(`Astrology API listening on http://localhost:${port}`);
});
