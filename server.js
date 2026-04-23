const express = require('express');
const axios   = require('axios');
const crypto  = require('crypto');
const cors    = require('cors');

const app  = express();
const PORT = process.env.PORT || 3000;

// Allow requests from your GitHub Pages domain
const allowedOrigins = [
  'https://azuredragon3000.github.io',
  'http://localhost',
  'http://127.0.0.1'
];

app.use(cors({
  origin: function(origin, cb) {
    if (!origin || allowedOrigins.some(o => origin.startsWith(o))) cb(null, true);
    else cb(new Error('Not allowed by CORS'));
  }
}));

// ── Binance signing helpers ──
const API_KEY = process.env.BINANCE_API_KEY    || '';
const SECRET  = process.env.BINANCE_SECRET_KEY || '';

const SPOT_BASE    = 'https://api.binance.com';
const FUTURES_BASE = 'https://fapi.binance.com';

function sign(params) {
  const qs = new URLSearchParams({ ...params, timestamp: Date.now() }).toString();
  const sig = crypto.createHmac('sha256', SECRET).update(qs).digest('hex');
  return qs + '&signature=' + sig;
}

function headers() {
  return { 'X-MBX-APIKEY': API_KEY };
}

async function binanceGet(base, path, params = {}) {
  const url = `${base}${path}?${sign(params)}`;
  const res = await axios.get(url, { headers: headers() });
  return res.data;
}

// ── Endpoints ──

// Spot balance
app.get('/api/spot/balance', async (req, res) => {
  try {
    const data = await binanceGet(SPOT_BASE, '/api/v3/account');
    const balances = data.balances.filter(b =>
      parseFloat(b.free) > 0 || parseFloat(b.locked) > 0
    );
    res.json(balances);
  } catch (e) {
    res.status(500).json({ error: e?.response?.data || e.message });
  }
});

// Futures balance (wallet)
app.get('/api/futures/balance', async (req, res) => {
  try {
    const data = await binanceGet(FUTURES_BASE, '/fapi/v2/balance');
    const balances = data.filter(b => parseFloat(b.balance) > 0);
    res.json(balances);
  } catch (e) {
    res.status(500).json({ error: e?.response?.data || e.message });
  }
});

// Futures open positions
app.get('/api/futures/positions', async (req, res) => {
  try {
    const data = await binanceGet(FUTURES_BASE, '/fapi/v2/positionRisk');
    const open = data.filter(p => parseFloat(p.positionAmt) !== 0);
    res.json(open);
  } catch (e) {
    res.status(500).json({ error: e?.response?.data || e.message });
  }
});

// Futures open orders
app.get('/api/futures/orders', async (req, res) => {
  try {
    const data = await binanceGet(FUTURES_BASE, '/fapi/v1/openOrders');
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e?.response?.data || e.message });
  }
});

// Futures PnL (last 7 days income history)
app.get('/api/futures/pnl', async (req, res) => {
  try {
    const startTime = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const data = await binanceGet(FUTURES_BASE, '/fapi/v1/income', {
      incomeType: 'REALIZED_PNL',
      startTime,
      limit: 100
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e?.response?.data || e.message });
  }
});

// Health check
app.get('/', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
