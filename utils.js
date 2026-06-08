/* js/utils.js — Shared helpers */
'use strict';

/* ── ETB Formatter ──────────────────────────────────────────────── */
const ETB = {
  format: (amount) => {
    const n = Math.round(Number(amount) || 0);
    return n.toLocaleString('en-ET') + ' ETB';
  },
  formatShort: (amount) => {
    const n = Math.round(Number(amount) || 0);
    if (n >= 1000) return (n/1000).toFixed(1).replace(/\.0$/,'') + 'K ETB';
    return n + ' ETB';
  }
};

/* ── LocalStorage Helpers ───────────────────────────────────────── */
const Store = {
  get: (key, fallback = null) => {
    try {
      const v = localStorage.getItem('nexora_' + key);
      return v !== null ? JSON.parse(v) : fallback;
    } catch { return fallback; }
  },
  set: (key, value) => {
    try { localStorage.setItem('nexora_' + key, JSON.stringify(value)); }
    catch (e) { console.warn('Store.set failed:', e); }
  },
  remove: (key) => { localStorage.removeItem('nexora_' + key); },
  clear: () => {
    Object.keys(localStorage)
      .filter(k => k.startsWith('nexora_'))
      .forEach(k => localStorage.removeItem(k));
  }
};

/* ── User State ─────────────────────────────────────────────────── */
const State = {
  user: null,

  getUser() { return this.user || Store.get('currentUser'); },
  isLoggedIn() { return !!this.getUser(); },

  loadUser() {
    this.user = Store.get('currentUser');
    return this.user;
  },

  saveUser(data) {
    this.user = data;
    Store.set('currentUser', data);
    // Also update in users list
    const users = Store.get('users', {});
    users[data.phone] = data;
    Store.set('users', users);
  },

  getBalance() { return this.getUser()?.balance ?? 0; },
  getTotalEarned() { return this.getUser()?.totalEarned ?? 0; },
  getTodayEarned() {
    const u = this.getUser();
    if (!u) return 0;
    const today = todayStr();
    if (u.lastEarnDate !== today) return 0;
    return u.todayEarned ?? 0;
  },

  // Credit earnings (simulates Cloud Function)
  credit(amount, reason = '') {
    const u = this.getUser();
    if (!u) return false;
    const today = todayStr();
    u.balance = (u.balance || 0) + amount;
    u.totalEarned = (u.totalEarned || 0) + amount;
    if (u.lastEarnDate !== today) {
      u.lastEarnDate = today;
      u.todayEarned = 0;
    }
    u.todayEarned = (u.todayEarned || 0) + amount;

    // Log earnings
    const logs = Store.get('earnings_' + u.phone, []);
    logs.unshift({ type: reason, amount, ts: Date.now(), date: today });
    if (logs.length > 100) logs.pop();
    Store.set('earnings_' + u.phone, logs);

    this.saveUser(u);
    return true;
  },

  // Debit (for investments)
  debit(amount, reason = '') {
    const u = this.getUser();
    if (!u || u.balance < amount) return false;
    u.balance -= amount;
    this.saveUser(u);
    return true;
  },

  getVipLevel() { return this.getUser()?.vipLevel ?? 0; },
  getReferralCode() { return this.getUser()?.referralCode ?? 'NEX-XXXX'; },
  getReferrals() {
    const u = this.getUser();
    if (!u) return [];
    return Store.get('referrals_' + u.phone, []);
  },
  addReferral(referredPhone) {
    const u = this.getUser();
    if (!u) return;
    const refs = this.getReferrals();
    if (!refs.includes(referredPhone)) {
      refs.push(referredPhone);
      Store.set('referrals_' + u.phone, refs);
      u.inviteCount = (u.inviteCount || 0) + 1;
      this.saveUser(u);
    }
  },

  getTasksCompletedToday() {
    const u = this.getUser();
    if (!u) return {};
    const today = todayStr();
    const rec = Store.get('tasks_' + u.phone + '_' + today, {});
    return rec;
  },
  markTaskDone(taskKey) {
    const u = this.getUser();
    if (!u) return;
    const today = todayStr();
    const key = 'tasks_' + u.phone + '_' + today;
    const rec = Store.get(key, {});
    rec[taskKey] = (rec[taskKey] || 0) + 1;
    Store.set(key, rec);
    u.tasksCompleted = (u.tasksCompleted || 0) + 1;
    this.saveUser(u);
  },
  getTaskCount(taskKey) {
    return this.getTasksCompletedToday()[taskKey] || 0;
  },

  getEarningsLog() {
    const u = this.getUser();
    if (!u) return [];
    return Store.get('earnings_' + u.phone, []);
  },

  getWithdrawals() {
    const u = this.getUser();
    if (!u) return [];
    return Store.get('withdrawals_' + u.phone, []);
  },
  addWithdrawal(req) {
    const u = this.getUser();
    if (!u) return;
    const list = this.getWithdrawals();
    list.unshift(req);
    Store.set('withdrawals_' + u.phone, list);
  },

  getDeposits() {
    const u = this.getUser();
    if (!u) return [];
    return Store.get('deposits_' + u.phone, []);
  },

  getInvestments() {
    const u = this.getUser();
    if (!u) return [];
    return Store.get('investments_' + u.phone, []);
  },
  addInvestment(inv) {
    const u = this.getUser();
    if (!u) return;
    const list = this.getInvestments();
    list.push(inv);
    Store.set('investments_' + u.phone, list);
  },

  getWheelSpins() {
    const u = this.getUser();
    if (!u) return 0;
    return Store.get('wheel_spins_' + u.phone, 0);
  },
  setWheelSpins(n) {
    const u = this.getUser();
    if (!u) return;
    Store.set('wheel_spins_' + u.phone, n);
  },

  getCardDraws() {
    const u = this.getUser();
    if (!u) return 0;
    return Store.get('card_draws_' + u.phone, 0);
  },
  setCardDraws(n) {
    const u = this.getUser();
    if (!u) return;
    Store.set('card_draws_' + u.phone, n);
  },
  isTrialActive() {
    const u = this.getUser();
    return u ? !!Store.get('trial_active_' + u.phone, false) : false;
  },
  claimTrial() {
    const u = this.getUser();
    if (!u) return false;
    if (Store.get('trial_claimed_' + u.phone, false)) return false;

    // Credit 100,000 ETB
    this.credit(100000, 'trial_package');

    // Grant spins and draws
    this.setWheelSpins(10);
    this.setCardDraws(20);

    // Set trial active
    Store.set('trial_active_' + u.phone, true);
    Store.set('trial_claimed_' + u.phone, true);

    this.saveUser(u);
    return true;
  }
};

/* ── Date Helpers ───────────────────────────────────────────────── */
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function isWeekend() {
  const d = new Date().getDay();
  return d === 0 || d === 6; // 0=Sunday, 6=Saturday
}
function isWeekday() { return !isWeekend(); }
function getDayName() {
  return ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date().getDay()];
}

/* ── VIP Data ───────────────────────────────────────────────────── */
const VIP_TIERS = [
  { level: 1, recharge: 2000, daily: 30,  annual: 10950,  adReward: 10, maxAds: 3,  surveyReward: 15 },
  { level: 2, recharge: 4500, daily: 150, annual: 54750,  adReward: 30, maxAds: 5,  surveyReward: 15 },
  { level: 3, recharge: 10999, daily: 400, annual: 146000, adReward: 50, maxAds: 8,  surveyReward: 15 },
  { level: 4, recharge: 22999, daily: 815, annual: 297475, adReward: 74, maxAds: 11, surveyReward: 15 },
  { level: 5, recharge: 32999, daily: 1140, annual: 416100, adReward: 95, maxAds: 12, surveyReward: 15 }
];

function getVipTier(level) {
  return VIP_TIERS.find(v => v.level === level) || null;
}

/* ── Invite Rewards ─────────────────────────────────────────────── */
const INVITE_REWARDS = { 1: 200, 2: 400, 3: 2000, 4: 3500, 5: 5000 };

/* ── Investment Funds ───────────────────────────────────────────── */
const INVESTMENTS = [
  { id:'uae', name:'UAE Global Market', icon:'🇦🇪', cost:850,  roi:1.2,  days:26, cat:'Forex' },
  { id:'dxy1', name:'DXY Global Market', icon:'💹', cost:1450, roi:1.8,  days:10, cat:'Forex' },
  { id:'dxy2', name:'DXY Global Market+', icon:'📈', cost:1450, roi:2.4, days:8,  cat:'Forex' },
  { id:'broker', name:'Broker Wealth Fund', icon:'🏦', cost:2600, roi:4.6, days:3, cat:'Fund' },
  { id:'lipo', name:'Lithium Li-Po', icon:'⚡', cost:2200, roi:5.2, days:3, cat:'Commodities' },
  { id:'bonds', name:'Treasury Bonds', icon:'📜', cost:2800, roi:7.8, days:2, cat:'Bonds' },
  { id:'ai', name:'AI Data Centers', icon:'🤖', cost:3200, roi:9.2, days:1, cat:'Tech' },
  { id:'gpu', name:'GPU Supply Chain', icon:'🖥️', cost:3400, roi:12.5, days:1, cat:'Tech' },
  { id:'eth', name:'Ether Currencies', icon:'🌐', cost:4200, roi:17.0, days:1, cat:'Crypto' }
];

/* ── Referral Code Generator ────────────────────────────────────── */
function generateRefCode(phone) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'NEX-';
  // Deterministic from phone
  const seed = phone.split('').reduce((a,c) => a + c.charCodeAt(0), 0);
  for (let i = 0; i < 4; i++) {
    code += chars[(seed * (i+7) * 13) % chars.length];
  }
  return code;
}

/* ── Toast ──────────────────────────────────────────────────────── */
const Toast = {
  show(msg, type = 'info', duration = 3000) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = msg;
    container.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      t.style.transform = 'translateX(100%)';
      t.style.transition = 'all 0.3s';
      setTimeout(() => t.remove(), 300);
    }, duration);
  },
  success: (msg) => Toast.show('✅ ' + msg, 'success'),
  error:   (msg) => Toast.show('❌ ' + msg, 'error'),
  warning: (msg) => Toast.show('⚠️ ' + msg, 'warning'),
  info:    (msg) => Toast.show('ℹ️ ' + msg, 'info')
};

/* ── Modal Manager ──────────────────────────────────────────────── */
const Modal = {
  show(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.remove('hidden'); el.style.display = 'flex'; }
  },
  hide(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.add('hidden'); el.style.display = ''; }
  },
  hideAll() {
    document.querySelectorAll('.modal-overlay').forEach(m => {
      m.classList.add('hidden');
      m.style.display = '';
    });
  }
};

/* ── Near-Miss Weighted RNG (Lucky Wheel) ───────────────────────── */
const WHEEL_SEGMENTS = [
  { label:'17',     value:17,    color:'#00D4FF', weight:320  },
  { label:'25',     value:25,    color:'#00BCD4', weight:270  },
  { label:'35',     value:35,    color:'#9D4EDD', weight:220  },
  { label:'50',     value:50,    color:'#7B2FBE', weight:170  },
  { label:'75',     value:75,    color:'#00D4FF', weight:120  },
  { label:'100',    value:100,   color:'#0097A7', weight:90   },
  { label:'150',    value:150,   color:'#9D4EDD', weight:55   },
  { label:'200',    value:200,   color:'#6A1B9A', weight:32   },
  { label:'500',    value:500,   color:'#FFD700', weight:13   },
  { label:'1,000',  value:1000,  color:'#FF8C00', weight:5    },
  { label:'2,500',  value:2500,  color:'#FF4444', weight:1.8  },
  { label:'5,000',  value:5000,  color:'#FF1493', weight:0.6  },
  { label:'10,999', value:10999, color:'#8B00FF', weight:0.1  }
];

function spinWheelRNG() {
  const total = WHEEL_SEGMENTS.reduce((s,seg) => s + seg.weight, 0);
  let r = Math.random() * total;
  let idx = 0;
  for (let i = 0; i < WHEEL_SEGMENTS.length; i++) {
    r -= WHEEL_SEGMENTS[i].weight;
    if (r <= 0) { idx = i; break; }
  }
  // Near-miss psychology
  const val = WHEEL_SEGMENTS[idx].value;
  if (val >= 10000 && Math.random() < 0.999) idx = Math.max(0, idx - 3);
  else if (val >= 5000 && Math.random() < 0.98) idx = Math.max(0, idx - 2);
  else if (val >= 1000 && Math.random() < 0.92) idx = Math.max(0, idx - 1);
  else if (val >= 500  && Math.random() < 0.85) idx = Math.max(0, idx - 1);
  return idx;
}

/* ── Playing Card Deck ──────────────────────────────────────────── */
const SUITS   = ['♠','♥','♦','♣'];
const RANKS   = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const RED_SUITS = ['♥','♦'];

function buildDeck() {
  const deck = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ rank, suit });
  // Shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i+1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function cardBlackjackValue(rank) {
  if (['J','Q','K'].includes(rank)) return 10;
  if (rank === 'A') return 11;
  return parseInt(rank);
}

function blackjackHandValue(cards) {
  let total = cards.reduce((s, c) => s + cardBlackjackValue(c.rank), 0);
  let aces = cards.filter(c => c.rank === 'A').length;
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

/* ── Validate Ethiopian Phone ───────────────────────────────────── */
function validatePhone(raw) {
  // Must be exactly 9 digits (the part after +251)
  return /^[0-9]{9}$/.test(raw.trim());
}

/* ── Validate Password ──────────────────────────────────────────── */
function validatePassword(pw) {
  return pw && pw.length >= 8;
}

/* ── Clipboard ──────────────────────────────────────────────────── */
async function copyToClipboard(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      const orig = btn.textContent;
      btn.textContent = 'Copied!';
      btn.classList.add('copied');
      setTimeout(() => { btn.textContent = orig; btn.classList.remove('copied'); }, 2000);
    }
    Toast.success('Copied to clipboard!');
  } catch {
    Toast.error('Could not copy');
  }
}

/* ── Simple Bar Chart ────────────────────────────────────────────── */
function drawBarChart(canvas, data, colors = null) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0,0,W,H);
  const max = Math.max(...data, 1);
  const bw = (W / data.length) * 0.6;
  const gap = (W / data.length) * 0.4;
  data.forEach((v, i) => {
    const bh = (v / max) * (H - 10);
    const x = i * (bw + gap) + gap/2;
    const y = H - bh;
    const grad = ctx.createLinearGradient(x, y, x, H);
    if (colors && colors[i]) {
      grad.addColorStop(0, colors[i]);
      grad.addColorStop(1, colors[i] + '44');
    } else {
      grad.addColorStop(0, '#00D4FF');
      grad.addColorStop(1, '#9D4EDD44');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, [3,3,0,0]);
    ctx.fill();
  });
}

/* ── Simple QR placeholder ──────────────────────────────────────── */
function drawQRPlaceholder(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,W,H);
  // Draw simple pattern
  ctx.fillStyle = '#000';
  const cell = W / 10;
  const pattern = [
    [0,0,1,1,1,0,0,1,0,0],
    [0,1,0,0,0,1,0,0,1,0],
    [0,1,0,1,0,1,0,1,0,0],
    [1,0,0,0,0,0,1,0,0,1],
    [0,1,0,1,0,1,0,0,1,0],
    [0,0,1,0,0,0,1,1,0,0],
    [1,1,0,0,1,0,0,0,1,1],
    [0,1,0,1,0,0,1,0,1,0],
    [0,0,0,0,1,1,0,0,0,1],
    [1,0,1,0,0,1,0,1,0,0],
  ];
  pattern.forEach((row, ri) => {
    row.forEach((c, ci) => {
      if (c) ctx.fillRect(ci*cell+2, ri*cell+2, cell-1, cell-1);
    });
  });
}

/* ── Number Animation ────────────────────────────────────────────── */
function animateNumber(el, from, to, dur = 800, format = (n) => n) {
  if (!el) return;
  const start = performance.now();
  function tick(now) {
    const t = Math.min((now - start) / dur, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    const val = from + (to - from) * ease;
    el.textContent = format(Math.round(val));
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
