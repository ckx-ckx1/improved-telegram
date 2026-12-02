'use strict';
/* =========================================================
   升维 · 双条系统 v2
   血条管今天，经验条管长期。血条扣完 = 通关。
   ========================================================= */

/* ---------------- 工具 ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad2 = n => String(n).padStart(2, '0');
const todayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return todayKey(d); };
const diffDays = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
const weekKeyOf = (k = todayKey()) => { const d = parseKey(k); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return todayKey(d); };
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => (Math.round(n) || 0).toLocaleString('en-US');
const tap = (ms = 8) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };

/* ---------------- 常量 ---------------- */
const STORAGE_KEY = 'shengwei.v2';
const APP_VERSION = '2.0.0';
const WEEK_CN = '一二三四五六日';

const DEFAULT_TIERS = [
  { name: '启程者', icon: '🌱' },
  { name: '自律学徒', icon: '🔰' },
  { name: '专注行者', icon: '🧭' },
  { name: '心流战士', icon: '⚔️' },
  { name: '习惯领主', icon: '🏰' },
  { name: '身体掌控者', icon: '💪' },
  { name: '财富工程师', icon: '💎' },
  { name: '关系大师', icon: '🤝' },
  { name: '创造者', icon: '🛠️' },
  { name: '理想人生', icon: '👑' },
];

const DIFF = { easy: { label: '简单', chip: 'easy' }, normal: { label: '中等', chip: 'normal' }, hard: { label: '困难', chip: 'hard' } };
const DIFF_ORDER = { easy: 0, normal: 1, hard: 2 };

const ACHIEVEMENTS = [
  { id: 'first_clear', icon: '🥇', name: '首次通关', desc: '第一次把血条扣到 0' },
  { id: 'streak7', icon: '🔥', name: '七日不熄', desc: '连续通关 7 天' },
  { id: 'streak30', icon: '💥', name: '三十连击', desc: '连续通关 30 天' },
  { id: 'first_review', icon: '🧠', name: '复盘者', desc: '完成第一次复盘' },
  { id: 'first_boss', icon: '⚔️', name: '弑 BOSS', desc: '击败第一个周 Boss' },
  { id: 'tier_up', icon: '👑', name: '破境', desc: '升入新的大级' },
  { id: 'exp1k', icon: '📈', name: '千点经验', desc: '累计 1000 EXP' },
  { id: 'exp10k', icon: '🚀', name: '万点经验', desc: '累计 10000 EXP' },
  { id: 'first_rest', icon: '🛌', name: '懂得休息', desc: '第一次使用休整卡' },
  { id: 'first_extra', icon: '⭐', name: '加练', desc: '通关后多做一件事' },
  { id: 'clear_backlog', icon: '🧹', name: '清债者', desc: '完成一个结转任务' },
  { id: 'reach_max', icon: '🏔️', name: '登顶', desc: '到达满级' },
];

/* ---------------- 状态 ---------------- */
let S = null;
let pendingCelebrate = false;
let saveTimer = null;

function makeTiers(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = DEFAULT_TIERS[i];
    out.push(d ? { ...d } : { name: `探索者 ${i + 1}`, icon: '✨' });
  }
  return out;
}

function defaultProfile() {
  return {
    goal: '', vision: '',
    tiers: 10, perTier: 50, dailyPlan: 5,
    baseExp: 20, reviewExp: 20,
    bonus: { easy: 0, normal: 10, hard: 20 },
    restTarget: 50, maxCarry: 3, carryMult: 1.25,
    overflowStep: 0.10, overflowMax: 0.50,
  };
}

function newDay(date) {
  return {
    date,
    tasks: [],
    target: 0,
    review: { best: '', block: '', next: '', done: false },
    rested: false,
    cleared: false,
    clearedAt: null,
    streakBonus: 0,
    exp: 0,
    overflow: 0,
  };
}

function defaultState() {
  return {
    v: 2,
    createdAt: new Date().toISOString(),
    profile: defaultProfile(),
    tiers: makeTiers(10),
    progress: { totalExp: 0, totalTasks: 0, clearedDays: 0 },
    day: newDay(todayKey()),
    streak: 0,
    bestStreak: 0,
    lastClearedDate: null,
    history: {},
    boss: { week: weekKeyOf(), title: '', target: 3, progress: 0, done: false, log: [] },
    achievements: {},
    restWeek: null,
    onboarded: false,
  };
}

const P = () => S.profile;

/* ---------------- 存取 ---------------- */
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); }
    catch (e) { console.warn('保存失败', e); toast('保存失败，存储空间可能已满'); }
  }, 120);
}

function saveNow() {
  clearTimeout(saveTimer);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); } catch (e) { }
}

function loadState() {
  let raw = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { }
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return null;
    return migrate(s);
  } catch (e) { console.warn('读取失败', e); return null; }
}

function migrate(s) {
  const d = defaultState();
  const out = Object.assign({}, d, s);
  out.profile = Object.assign({}, d.profile, s.profile || {});
  out.profile.bonus = Object.assign({}, d.profile.bonus, (s.profile && s.profile.bonus) || {});
  out.progress = Object.assign({}, d.progress, s.progress || {});
  out.boss = Object.assign({}, d.boss, s.boss || {});
  out.achievements = s.achievements || {};
  out.history = s.history || {};
  if (!Array.isArray(out.tiers) || !out.tiers.length) out.tiers = makeTiers(out.profile.tiers || 10);
  while (out.tiers.length < out.profile.tiers) out.tiers.push({ name: `探索者 ${out.tiers.length + 1}`, icon: '✨' });
  if (!out.day || !out.day.date) out.day = newDay(todayKey());
  out.day = Object.assign(newDay(out.day.date), out.day);
  out.day.review = Object.assign({ best: '', block: '', next: '', done: false }, out.day.review || {});
  out.day.tasks = (out.day.tasks || []).map(t => Object.assign({ id: uid(), title: '', diff: 'normal', done: false, awarded: false, exp: 0, carried: false, extra: false }, t));
  return out;
}

/* ---------------- 等级数学 ---------------- */
function totalLevels() { return Math.max(1, P().tiers * P().perTier); }

function needExp(level) {
  const N = totalLevels();
  if (N <= 1) return 40;
  return Math.round(40 + 240 * (level - 1) / (N - 1));
}

let _cumCache = { N: 0, arr: null };
function cumExp(level) {
  const N = totalLevels();
  if (_cumCache.N !== N) {
    const arr = new Array(N + 2).fill(0);
    for (let i = 1; i <= N; i++) arr[i + 1] = arr[i] + needExp(i);
    _cumCache = { N, arr };
  }
  return _cumCache.arr[Math.min(level, N + 1)] || 0;
}

function expToMax() { return cumExp(totalLevels() + 1); }

function resolveLevel(total) {
  const N = totalLevels();
  let lo = 1, hi = N;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (cumExp(mid) <= total) lo = mid; else hi = mid - 1;
  }
  const level = clamp(lo, 1, N);
  const into = Math.max(0, total - cumExp(level));
  const need = level >= N ? 0 : needExp(level);
  const isMax = level >= N;
  const tier = clamp(Math.ceil(level / P().perTier), 1, P().tiers);
  const small = ((level - 1) % P().perTier) + 1;
  return { level, into, need, isMax, tier, small };
}

function tierMeta(tier) {
  const t = S.tiers[tier - 1];
  return t || { name: `探索者 ${tier}`, icon: '✨' };
}

/* ---------------- 每日计算 ---------------- */
function dayStats() {
  const d = S.day;
  const total = d.tasks.length;
  const done = d.tasks.filter(t => t.done).length;
  const denom = d.target > 0 ? d.target : Math.max(total, 1);
  let progress = denom > 0 ? done / denom : 0;
  const allDone = total > 0 && done === total;
  if (allDone) progress = 1;
  let blood = Math.round(100 * (1 - clamp(progress, 0, 1)));
  if (d.cleared) blood = 0;
  if (total === 0 && d.target === 0) blood = 100;

  const goalLine = d.rested ? P().restTarget : 100;
  const cleared = d.cleared || allDone || (done > 0 && progress * 100 >= goalLine);

  const extras = d.tasks.filter(t => t.extra && t.done).length;
  return { total, done, denom, progress, blood, cleared, allDone, extras, goalLine };
}

function streakBonus(streak) {
  if (streak <= 3) return 5;
  if (streak <= 6) return 10;
  if (streak <= 9) return 15;
  return 20;
}

function previewExp(task) {
  let base = P().baseExp + (P().bonus[task.diff] || 0);
  let mult = 1;
  if (task.carried) mult *= P().carryMult;
  if (task.extra) mult *= 1 + Math.min(P().overflowMax, P().overflowStep * Math.max(1, (S.day.overflow || 0) + 1));
  return Math.max(1, Math.round(base * mult));
}

function computeTaskExp(task, wasCleared) {
  let base = P().baseExp + (P().bonus[task.diff] || 0);
  let mult = 1;
  if (task.carried) mult *= P().carryMult;
  if (task.extra || wasCleared) mult *= 1 + Math.min(P().overflowMax, P().overflowStep * Math.max(0, S.day.overflow));
  return Math.max(1, Math.round(base * mult));
}

function recomputeDayExp() {
  const d = S.day;
  let e = 0;
  d.tasks.forEach(t => { if (t.awarded) e += (t.exp || 0); });
  if (d.review.done) e += P().reviewExp;
  e += d.streakBonus || 0;
  d.exp = e;
  return e;
}

function syncHistory() {
  if (!S.day || !S.day.date) return;
  const d = S.day;
  if (!d.tasks.length && !d.exp && !d.cleared) { delete S.history[d.date]; return; }
  S.history[d.date] = {
    t: d.tasks.filter(t => !t.extra).length || d.tasks.length,
    d: d.tasks.filter(t => t.done).length,
    e: d.exp || 0,
    c: d.cleared ? 1 : 0,
    r: d.rested ? 1 : 0,
  };
}

function syncDay() {
  const d = S.day;
  const st = dayStats();
  if (!d.cleared && st.cleared) {
    d.cleared = true;
    d.clearedAt = Date.now();
    const yest = addDays(d.date, -1);
    if (S.lastClearedDate === yest) S.streak += 1;
    else if (S.lastClearedDate !== d.date) S.streak = 1;
    S.lastClearedDate = d.date;
    if (S.streak > S.bestStreak) S.bestStreak = S.streak;
    S.progress.clearedDays = (S.progress.clearedDays || 0) + 1;
    if (!d.rested) {
      d.streakBonus = streakBonus(S.streak);
      S.progress.totalExp += d.streakBonus;
    }
    pendingCelebrate = true;
  }
  recomputeDayExp();
}

/* ---------------- 日期滚动 ---------------- */
function rollover() {
  const tk = todayKey();
  if (S.day && S.day.date === tk) return false;
  const old = S.day;
  let carry = [];
  if (old && old.date) {
    syncHistoryFor(old);
    if (diffDays(old.date, tk) === 1) {
      carry = old.tasks
        .filter(t => !t.done && !t.extra)
        .sort((a, b) => DIFF_ORDER[b.diff] - DIFF_ORDER[a.diff])
        .slice(0, P().maxCarry);
    }
  }
  S.day = newDay(tk);
  S.day.tasks = carry.map(t => ({
    id: uid(), title: t.title, diff: t.diff,
    done: false, awarded: false, exp: 0, carried: true, extra: false,
  }));

  const yest = addDays(tk, -1);
  if (S.lastClearedDate !== yest) S.streak = 0;

  const wk = weekKeyOf();
  if (S.boss.week !== wk) {
    if (S.boss.title && (S.boss.progress > 0 || S.boss.done)) {
      S.boss.log = S.boss.log || [];
      S.boss.log.unshift({ week: S.boss.week, title: S.boss.title, target: S.boss.target, progress: S.boss.progress, done: S.boss.done });
      S.boss.log = S.boss.log.slice(0, 40);
    }
    S.boss = { week: wk, title: '', target: 3, progress: 0, done: false, log: S.boss.log || [] };
  }
  saveNow();
  return true;
}

function syncHistoryFor(day) {
  if (!day || !day.date) return;
  if (!day.tasks.length && !day.exp && !day.cleared) { delete S.history[day.date]; return; }
  S.history[day.date] = {
    t: day.tasks.length,
    d: day.tasks.filter(t => t.done).length,
    e: day.exp || 0,
    c: day.cleared ? 1 : 0,
    r: day.rested ? 1 : 0,
  };
}

/* ---------------- 变更管道 ---------------- */
function mutate(fn, beforeOverride) {
  const before = beforeOverride || resolveLevel(S.progress.totalExp);
  const beforeTier = before.tier;
  fn();
  syncDay();
  const after = resolveLevel(S.progress.totalExp);
  save();
  render();
  if (after.tier > beforeTier) showLevelUp(before, after);
  else if (after.level > before.level) toastLevel(`▸ 小级提升 · Lv.${after.level}`);
  checkAchievements();
}

/* ---------------- 成就 ---------------- */
function unlock(id, silent) {
  if (S.achievements[id]) return false;
  S.achievements[id] = Date.now();
  if (!silent) {
    const a = ACHIEVEMENTS.find(x => x.id === id);
    if (a) toast(`${a.icon} 解锁成就「${a.name}」`, 'gold');
  }
  return true;
}

function checkAchievements(silent) {
  let changed = false;
  const st = dayStats();
  if (S.progress.clearedDays > 0 || st.cleared) changed = unlock('first_clear', silent) || changed;
  if (S.bestStreak >= 7) changed = unlock('streak7', silent) || changed;
  if (S.bestStreak >= 30) changed = unlock('streak30', silent) || changed;
  if (S.day.review.done) changed = unlock('first_review', silent) || changed;
  if (S.boss.done) changed = unlock('first_boss', silent) || changed;
  if (resolveLevel(S.progress.totalExp).tier > 1) changed = unlock('tier_up', silent) || changed;
  if (S.progress.totalExp >= 1000) changed = unlock('exp1k', silent) || changed;
  if (S.progress.totalExp >= 10000) changed = unlock('exp10k', silent) || changed;
  if (S.day.rested) changed = unlock('first_rest', silent) || changed;
  if (S.day.overflow > 0) changed = unlock('first_extra', silent) || changed;
  if (S.day.tasks.some(t => t.awarded && t.carried)) changed = unlock('clear_backlog', silent) || changed;
  if (resolveLevel(S.progress.totalExp).isMax) changed = unlock('reach_max', silent) || changed;
  if (changed) { save(); renderGrowth(); }
}

/* ---------------- 任务操作 ---------------- */
function toggleTask(id) {
  const t = S.day.tasks.find(x => x.id === id);
  if (!t) return;

  if (!t.done) {
    // 先记住升级前的等级：经验在 mutate 之前就要入账
    const lvBefore = resolveLevel(S.progress.totalExp);
    const wasCleared = dayStats().cleared || S.day.cleared;
    const willOverflow = wasCleared && !t.awarded;
    if (!S.day.target) S.day.target = S.day.tasks.length;
    // 加练：先记一次，才能让这一件立刻吃到 10% 加成
    if (willOverflow) S.day.overflow = (S.day.overflow || 0) + 1;
    const amt = computeTaskExp(t, wasCleared);
    t.done = true;
    if (!t.awarded) {
      t.awarded = true;
      t.exp = amt;
      S.progress.totalExp += amt;
      S.progress.totalTasks = (S.progress.totalTasks || 0) + 1;
      if (willOverflow) t.extra = true;
    }
    mutate(() => {
      const el = document.querySelector(`.task[data-id="${id}"] .task-exp`);
      if (el) floatAt(el, `+${amt}`, t.extra);
    }, lvBefore);
    tap(14);
    const track = $('#bloodTrack');
    if (track) { track.classList.add('hit'); setTimeout(() => track.classList.remove('hit'), 460); }
  } else {
    t.done = false;
    if (t.awarded) toast('已完成过，经验不回收');
    mutate(() => { });
    tap(6);
  }
}

function addTask(title, diff) {
  if (!title.trim()) return;
  mutate(() => {
    const cleared = S.day.cleared;
    S.day.tasks.push({
      id: uid(), title: title.trim(), diff: diff || 'normal',
      done: false, awarded: false, exp: 0, carried: false, extra: cleared,
    });
  });
  toast('已加入今日');
}

function editTask(id, title, diff) {
  mutate(() => {
    const t = S.day.tasks.find(x => x.id === id);
    if (!t) return;
    t.title = title.trim() || t.title;
    if (!t.awarded) t.diff = diff;
    else if (diff !== t.diff) toast('已完成的任务不能改难度');
  });
}

function removeTask(id) {
  mutate(() => {
    const i = S.day.tasks.findIndex(x => x.id === id);
    if (i >= 0) S.day.tasks.splice(i, 1);
  });
  toast('已删除，血量不返还');
}

/* ---------------- 复盘 ---------------- */
function submitReview() {
  const best = $('#rvBest').value.trim();
  const block = $('#rvBlock').value.trim();
  const next = $('#rvNext').value.trim();
  if (!best && !block && !next) { toast('至少写一行'); return; }
  mutate(() => {
    S.day.review = { best, block, next, done: true };
    if (!S.day.reviewAwarded) {
      S.day.reviewAwarded = true;
      S.progress.totalExp += P().reviewExp;
    }
  });
  toast(`🧠 复盘完成 +${P().reviewExp} EXP`, 'good');
  tap(16);
}

/* ---------------- 休整卡 ---------------- */
function toggleRest() {
  const wk = weekKeyOf();
  if (S.day.rested) {
    mutate(() => { S.day.rested = false; if (S.restWeek === wk) S.restWeek = null; });
    toast('已取消休整');
    return;
  }
  if (S.restWeek === wk) { toast('这周的休整卡已经用过了'); return; }
  openSheet('使用休整卡', `
    <p class="note" style="margin-top:0;font-size:13px;line-height:1.7">
      今天只需完成 <b style="color:#67e8f9">${P().restTarget}%</b> 的任务就算通关，没做完的自动转到明天。<br>
      连击不会断，但今天没有连击奖励。<br><br>
      每周只有 1 张。休息是计划的一部分，不是失败。
    </p>
    <button class="primary-btn wide" id="restOk" style="margin-top:8px">用掉休整卡</button>
    <button class="ghost-btn wide" id="restNo" style="margin-top:9px">再撑一下</button>
  `, () => {
    $('#restOk').onclick = () => {
      closeSheet();
      mutate(() => { S.day.rested = true; S.restWeek = wk; });
      toast('🛌 休整日：完成一半即通关', 'good');
    };
    $('#restNo').onclick = closeSheet;
  });
}

/* ---------------- Boss ---------------- */
function openBossSheet() {
  const b = S.boss;
  openSheet('设置本周 Boss', `
    <label class="field"><span>这周要打赢什么</span><input id="bsTitle" type="text" placeholder="例如：运动 3 次 / 完成那个拖了三个月的项目" value="${esc(b.title)}"></label>
    <label class="field"><span>需要达成几次</span><input id="bsTarget" type="number" min="1" max="20" step="1" value="${b.target || 3}"></label>
    <p class="note">达标 +100 EXP 并解锁徽章。周一自动结算。</p>
    <button class="primary-btn wide" id="bsSave" style="margin-top:8px">保存</button>
  `, () => {
    focusLater('#bsTitle');
    $('#bsSave').onclick = () => {
      const title = $('#bsTitle').value.trim();
      const target = clamp(parseInt($('#bsTarget').value, 10) || 3, 1, 20);
      if (!title) { toast('先写个标题'); return; }
      closeSheet();
      mutate(() => { Object.assign(S.boss, { title, target }); });
      toast('Boss 已设定');
    };
  });
}

function hitBoss() {
  const b = S.boss;
  if (!b.title) { openBossSheet(); return; }
  if (b.done) { toast('本周 Boss 已经打完了'); return; }
  mutate(() => {
    b.progress = Math.min(b.target, (b.progress || 0) + 1);
    if (b.progress >= b.target && !b.done) {
      b.done = true;
      S.progress.totalExp += 100;
    }
  });
  tap(18);
  if (S.boss.done) toast('⚔️ 本周 Boss 击败！+100 EXP', 'gold');
  else toast(`进度 ${S.boss.progress}/${S.boss.target}`);
}

/* ---------------- 渲染：今日 ---------------- */
function renderToday() {
  const d = S.day, st = dayStats();
  const dt = parseKey(d.date);
  $('#todayDate').textContent = `${dt.getMonth() + 1}月${dt.getDate()}日 周${WEEK_CN[(dt.getDay() + 6) % 7]}`;

  const dayN = S.createdAt ? diffDays(todayKey(new Date(S.createdAt)), d.date) + 1 : 1;
  $('#dayLine').textContent = `第 ${dayN} 天${d.rested ? ' · 休整日' : ''}`;

  $('#streakNum').textContent = S.streak;
  $('#streakPill').classList.toggle('zero', S.streak === 0);
  $('#flameIcon').textContent = S.streak >= 10 ? '🔥' : S.streak > 0 ? '🔥' : '💤';

  /* 血条 */
  $('#bloodVal').textContent = st.blood;
  $('#bloodFill').style.width = st.blood + '%';
  const track = $('#bloodTrack');
  track.classList.toggle('low', st.blood > 0 && st.blood <= 25);
  track.classList.toggle('drained', st.blood === 0);

  const ticks = [];
  if (st.denom > 1 && st.denom <= 20) {
    for (let i = 1; i < st.denom; i++) ticks.push(`<i style="left:${(i / st.denom * 100).toFixed(3)}%"></i>`);
  }
  $('#bloodTicks').innerHTML = ticks.join('');

  const state = $('#bloodState');
  if (d.cleared) { state.textContent = '今日通关'; state.className = 'blood-state ready'; }
  else if (d.rested) { state.textContent = '休整中'; state.className = 'blood-state rest'; }
  else if (st.done === 0) { state.textContent = '待出击'; state.className = 'blood-state'; }
  else { state.textContent = '交战中'; state.className = 'blood-state'; }

  $('#bloodPlan').textContent = `计划 ${st.denom} 项${st.extras ? ` · 加练 ${st.extras}` : ''}`;
  $('#bloodDone').textContent = `${Math.min(st.done, st.denom)} / ${st.denom} 完成`;

  const rb = $('#restBtn');
  if (rb) {
    const spent = S.restWeek === weekKeyOf();
    rb.textContent = d.rested ? '休整中' : spent ? '已休整' : '休整';
    rb.classList.toggle('on', !!d.rested);
    rb.classList.toggle('muted', !d.rested);
  }

  $('#clearedBanner').hidden = !d.cleared;
  if (d.cleared) {
    const parts = [`今天清完了`, `+${d.exp} EXP`];
    if (S.streak > 1) parts.push(`连击 ×${S.streak}`);
    $('#clearedSub').textContent = parts.join(' · ');
  }

  /* 任务 */
  const list = $('#taskList');
  if (!d.tasks.length) {
    list.innerHTML = '';
    $('#taskEmpty').hidden = false;
    $('#taskEmpty').classList.add('fade-in');
  } else {
    $('#taskEmpty').hidden = true;
    list.innerHTML = d.tasks.map(t => {
      const dm = DIFF[t.diff] || DIFF.normal;
      const val = t.awarded ? t.exp : previewExp(t);
      return `<div class="task ${t.done ? 'done' : ''} ${t.extra ? 'extra' : ''} ${t.carried ? 'carried' : ''}" data-id="${t.id}">
        <button class="tick" data-act="toggle" aria-label="完成">✓</button>
        <div class="task-body" data-act="edit">
          <div class="task-title">${esc(t.title)}</div>
          <div class="task-meta">
            <span class="chip ${dm.chip}">${dm.label}</span>
            ${t.carried ? '<span class="chip carry">🔁 结转</span>' : ''}
            ${t.extra ? '<span class="chip extra">加练</span>' : ''}
            ${t.awarded && !t.done ? '<span class="chip">经验已计</span>' : ''}
          </div>
        </div>
        <div class="task-exp" style="${t.done ? '' : 'opacity:.72'}">+${val}</div>
        <button class="task-menu" data-act="menu">⋯</button>
      </div>`;
    }).join('');
  }

  /* 复盘 */
  const rv = d.review;
  $('#reviewBody').hidden = rv.done;
  $('#reviewDone').hidden = !rv.done;
  $('#reviewTag').textContent = rv.done ? '已结算' : `+${P().reviewExp} EXP`;
  if (rv.done) {
    $('#rdBest').textContent = rv.best || '—';
    $('#rdBlock').textContent = rv.block || '—';
    $('#rdNext').textContent = rv.next || '—';
  }

  /* 今日战绩 */
  const lv = resolveLevel(S.progress.totalExp);
  $('#todayExp').textContent = d.exp || 0;
  $('#todayDoneNum').textContent = st.done;
  $('#todayOverflow').textContent = d.overflow || 0;

  const pct = lv.isMax ? 100 : (lv.need ? (lv.into / lv.need * 100) : 0);
  $('#expMiniFill').style.width = clamp(pct, 0, 100) + '%';
  $('#expMiniLabel').textContent = lv.isMax
    ? `Lv.${lv.level} 已满级`
    : `Lv.${lv.level} · 小级 ${lv.small}/${P().perTier} · 再 ${nf(lv.need - lv.into)} EXP 升级`;
}

/* ---------------- 渲染：成长 ---------------- */
function renderGrowth() {
  const lv = resolveLevel(S.progress.totalExp);
  const tm = tierMeta(lv.tier);

  $('#levelRing').style.setProperty('--p', (lv.small / P().perTier * 100).toFixed(2));
  $('#ringIcon').textContent = tm.icon;
  $('#tierLabel').textContent = `Lv.${lv.level} · 第 ${lv.tier} 大级`;
  $('#tierName').textContent = tm.name;
  $('#smallLevel').textContent = `小级 ${lv.small} / ${P().perTier}`;

  $('#expText').textContent = lv.isMax ? '已满级' : `${nf(lv.into)} / ${nf(lv.need)} EXP`;
  $('#expFill').style.width = (lv.isMax ? 100 : clamp(lv.into / lv.need * 100, 0, 100)) + '%';

  $('#tierProgress').textContent = `${lv.tier} / ${P().tiers}`;
  const maxE = expToMax();
  const totalPct = clamp(S.progress.totalExp / maxE * 100, 0, 100);
  $('#totalProgress').textContent = totalPct < 10 ? totalPct.toFixed(1) + '%' : Math.round(totalPct) + '%';
  $('#totalFill').style.width = totalPct + '%';

  /* 预计满级天数 */
  let activeDays = Object.keys(S.history).filter(k => S.history[k].e > 0).length || 1;
  const avg = S.progress.totalExp / Math.max(1, activeDays);
  const remainExp = Math.max(0, maxE - S.progress.totalExp);
  $('#toMaxDays').textContent = remainExp <= 0 ? '已满级'
    : avg > 1 ? `约 ${Math.ceil(remainExp / avg)} 天` : '—';

  $('#growthSubtitle').textContent = S.profile.goal ? S.profile.goal : '还没有写满级的样子';

  /* 数据 */
  $('#statTotalExp').textContent = nf(S.progress.totalExp);
  $('#statCleared').textContent = S.progress.clearedDays || 0;
  $('#statStreak').textContent = S.streak;
  $('#statBest').textContent = S.bestStreak;
  $('#statTasks').textContent = S.progress.totalTasks || 0;
  $('#statActive').textContent = Object.keys(S.history).length;

  renderHeatmap();
  renderAchievements();
}

function renderHeatmap() {
  const weeks = 20;
  const end = weekKeyOf();
  const start = addDays(end, -7 * (weeks - 1));
  const tk = todayKey();
  let html = '';
  for (let w = 0; w < weeks; w++) {
    for (let dd = 0; dd < 7; dd++) {
      const k = addDays(start, w * 7 + dd);
      const h = S.history[k];
      let lvl = 0;
      if (h) {
        const ratio = h.t ? h.d / h.t : 0;
        lvl = h.c ? 4 : ratio >= 0.66 ? 3 : ratio >= 0.33 ? 2 : h.d > 0 ? 1 : 0;
        if (h.c && h.r) lvl = 2;
      }
      const cls = ['hm', 'l' + lvl];
      if (k === tk) cls.push('today');
      if (!h && k < tk) cls.push('empty');
      html += `<i class="${cls.join(' ')}"></i>`;
    }
  }
  $('#heatmap').innerHTML = html;
  $('#heatHint').textContent = `近 ${weeks} 周`;
}

function renderAchievements() {
  const keys = Object.keys(S.achievements);
  $('#achCount').textContent = `${keys.length} / ${ACHIEVEMENTS.length}`;
  $('#achGrid').innerHTML = ACHIEVEMENTS.map(a => {
    const on = !!S.achievements[a.id];
    return `<div class="ach ${on ? 'unlocked' : 'locked'}" data-ach="${a.id}">
      <span>${on ? a.icon : '🔒'}</span>
      <span class="ach-name">${a.name}</span>
    </div>`;
  }).join('');
  $$('#achGrid .ach').forEach(el => {
    el.onclick = () => {
      const a = ACHIEVEMENTS.find(x => x.id === el.dataset.ach);
      const on = !!S.achievements[a.id];
      toast(on ? `${a.icon} ${a.name} — ${a.desc}` : `🔒 ${a.name}：${a.desc}`);
    };
  });
}

/* ---------------- 渲染：周战 ---------------- */
function renderQuest() {
  const b = S.boss;
  const wkStart = weekKeyOf();
  const wkEnd = addDays(wkStart, 6);
  const s1 = parseKey(wkStart), s2 = parseKey(wkEnd);
  $('#weekLabel').textContent = `${s1.getMonth() + 1}/${s1.getDate()} – ${s2.getMonth() + 1}/${s2.getDate()}`;
  $('#bossWeek').textContent = `${s1.getMonth() + 1}/${s1.getDate()} 开战`;

  $('#bossTitle').textContent = b.title || '还没有设 Boss';
  $('#bossHint').textContent = b.title
    ? (b.done ? '本周已击败，周一换新' : '打赢一次点一下')
    : '设一个本周要打赢的东西';
  const pct = b.target ? clamp((b.progress || 0) / b.target * 100, 0, 100) : 0;
  $('#bossFill').style.width = pct + '%';
  $('#bossProgress').textContent = `${b.progress || 0} / ${b.target || 3}`;
  $('#bossEditBtn').textContent = b.title ? '修改' : '设置';
  const hit = $('#bossHitBtn');
  hit.textContent = b.done ? '已击败 ✓' : '打赢一次 ❯';
  hit.disabled = !!b.done;

  /* 本周概览 */
  let we = 0, wt = 0, wc = 0;
  for (let i = 0; i < 7; i++) {
    const h = S.history[addDays(wkStart, i)];
    if (h) { we += h.e || 0; wt += h.d || 0; wc += h.c ? 1 : 0; }
  }
  $('#wkExp').textContent = nf(we);
  $('#wkTasks').textContent = wt;
  $('#wkClear').textContent = wc;

  let bars = '';
  for (let i = 0; i < 7; i++) {
    const k = addDays(wkStart, i);
    const h = S.history[k];
    const ratio = h && h.t ? h.d / h.t : 0;
    const cls = !h ? 'none' : h.c ? 'cleared' : '';
    const hg = h ? Math.max(4, Math.round(ratio * 100)) : 0;
    bars += `<div class="wb"><div class="wb-bar"><div class="wb-fill ${cls}" style="height:${hg}%"></div></div><div class="wb-lbl">${WEEK_CN[i]}</div></div>`;
  }
  $('#weekBars').innerHTML = bars;

  /* 战记 */
  const log = b.log || [];
  const cur = b.title ? [{ week: b.week, title: b.title, target: b.target, progress: b.progress, done: b.done, live: true }] : [];
  const all = cur.concat(log);
  $('#bossLog').innerHTML = all.length
    ? all.map(x => `<div class="bl-item">
        <span class="bl-ico">${x.done ? '🏆' : '⚔️'}</span>
        <div class="bl-body">
          <div class="bl-title">${esc(x.title)}</div>
          <div class="bl-sub">${x.week || ''} · ${x.progress || 0}/${x.target || 3}</div>
        </div>
        <span class="bl-ok" style="${x.done ? '' : 'color:#8b90a5'}">${x.live ? '进行中' : x.done ? '已击败' : '未完成'}</span>
      </div>`).join('')
    : `<p class="note" style="margin-top:0">还没有 Boss 战记。这周先赢一个。</p>`;
}

/* ---------------- 渲染：设置 ---------------- */
function setVal(sel, v) {
  const el = $(sel);
  if (!el) return;
  if (document.activeElement === el) return;
  if (el.value !== String(v)) el.value = v;
}

function renderSetup() {
  setVal('#setGoal', S.profile.goal);
  setVal('#setVision', S.profile.vision);
  setVal('#setTiers', S.profile.tiers);
  setVal('#setPerTier', S.profile.perTier);
  setVal('#setBaseExp', S.profile.baseExp);
  setVal('#setReviewExp', S.profile.reviewExp);
  setVal('#setEasy', S.profile.bonus.easy);
  setVal('#setNormal', S.profile.bonus.normal);
  setVal('#setHard', S.profile.bonus.hard);
  setVal('#setRestTarget', S.profile.restTarget);
  setVal('#setMaxCarry', S.profile.maxCarry);
  $('#levelStructHint').textContent = `${S.profile.tiers} 大级 × ${S.profile.perTier} 小级 = ${totalLevels()} 级`;

  const ed = $('#tierEditor');
  if (ed.dataset.sig !== String(S.profile.tiers) || ed.dataset.tierRev !== String(S._tierRev || 0)) {
    ed.dataset.sig = String(S.profile.tiers);
    ed.dataset.tierRev = String(S._tierRev || 0);
    ed.innerHTML = S.tiers.map((t, i) => `<div class="tier-row">
      <span class="tier-idx">Lv.${i + 1}</span>
      <input class="ico" maxlength="2" value="${esc(t.icon)}" data-i="${i}" data-k="icon">
      <input class="nm" value="${esc(t.name)}" data-i="${i}" data-k="name" placeholder="大级名称">
    </div>`).join('');
    $$('#tierEditor input').forEach(inp => {
      inp.oninput = () => {
        const i = +inp.dataset.i, k = inp.dataset.k;
        if (!S.tiers[i]) return;
        S.tiers[i][k] = inp.value;
        S._tierRev = (S._tierRev || 0) + 1;
        save();
        renderGrowth();
      };
    });
  }

  $('#buildInfo').textContent = `升维 v${APP_VERSION} · ${Object.keys(S.history).length} 天记录 · ${(JSON.stringify(S).length / 1024).toFixed(1)} KB`;
}

/* ---------------- 主渲染 ---------------- */
function render() {
  syncHistory();
  renderToday();
  renderGrowth();
  renderQuest();
  renderSetup();
  if (pendingCelebrate) {
    pendingCelebrate = false;
    celebrate();
  }
}

/* ---------------- 特效 ---------------- */
function floatAt(el, text, gold) {
  const r = el.getBoundingClientRect();
  const n = document.createElement('div');
  n.className = 'float-exp' + (gold ? ' gold' : '');
  n.textContent = text;
  n.style.left = (r.left + r.width / 2) + 'px';
  n.style.top = (r.top - 4) + 'px';
  $('#fxLayer').appendChild(n);
  setTimeout(() => n.remove(), 1250);
}

function celebrate() {
  const layer = $('#fxLayer');
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight * 0.28;
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('i');
    s.className = 'spark';
    const a = Math.random() * Math.PI * 2;
    const r = 60 + Math.random() * 150;
    s.style.setProperty('--dx', Math.cos(a) * r + 'px');
    s.style.setProperty('--dy', Math.sin(a) * r + 'px');
    s.style.left = cx + 'px';
    s.style.top = cy + 'px';
    s.style.background = i % 3 === 0
      ? 'radial-gradient(circle,#fff,#fbbf24)'
      : i % 3 === 1 ? 'radial-gradient(circle,#fff,#22d3ee)' : 'radial-gradient(circle,#fff,#a855f7)';
    layer.appendChild(s);
    setTimeout(() => s.remove(), 700);
  }
  tap([12, 40, 12]);
  setTimeout(() => toast('⚔️ 今日通关', 'good'), 260);
}

function showLevelUp(before, after) {
  const tm = tierMeta(after.tier);
  $('#luIcon').textContent = tm.icon;
  $('#luKicker').textContent = after.tier > before.tier ? 'NEW TIER · 破境' : 'LEVEL UP';
  $('#luTitle').textContent = tm.name;
  $('#luSub').innerHTML = `Lv.<b>${before.level}</b> → Lv.<b>${after.level}</b>`;
  $('#levelupLayer').hidden = false;
  tap([16, 60, 16, 60, 24]);
}

/* ---------------- Toast ---------------- */
function toast(msg, kind) {
  const layer = $('#toastLayer');
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = msg;
  layer.appendChild(el);
  while (layer.children.length > 3) layer.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 2100);
}

/** 升级提示用同一个 toast 就地更新，避免连升几级时刷屏 */
function toastLevel(msg) {
  const layer = $('#toastLayer');
  let el = layer.querySelector('.toast.level');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast good level';
    layer.appendChild(el);
  }
  clearTimeout(el._timer);
  el.classList.remove('out');
  el.textContent = msg;
  el._timer = setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, 1700);
}

/* ---------------- 弹层 ---------------- */
/** 延迟聚焦；弹层可能已经被关掉，所以必须判空 */
function focusLater(sel, ms = 280) {
  setTimeout(() => {
    const el = $(sel);
    if (el && !el.disabled) el.focus();
  }, ms);
}

function openSheet(title, html, mount) {
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  $('#sheetLayer').hidden = false;
  document.documentElement.style.overflow = 'hidden';
  if (mount) mount();
}
function closeSheet() {
  $('#sheetLayer').hidden = true;
  $('#sheetBody').innerHTML = '';
  document.documentElement.style.overflow = '';
}

function openTaskSheet(id) {
  const t = id ? S.day.tasks.find(x => x.id === id) : null;
  const isEdit = !!t;
  const cur = t || { title: '', diff: 'normal' };
  openSheet(isEdit ? '编辑任务' : '添加任务', `
    <label class="field"><span>要做什么</span>
      <input id="shTitle" type="text" placeholder="动词开头，小到能立刻开始" value="${esc(cur.title)}">
    </label>
    <label class="field"><span>难度</span>
      <div class="seg" id="shDiff">
        <button data-v="easy" class="${cur.diff === 'easy' ? 'on' : ''}">简单</button>
        <button data-v="normal" class="${cur.diff === 'normal' ? 'on' : ''}">中等</button>
        <button data-v="hard" class="${cur.diff === 'hard' ? 'on' : ''}">困难</button>
      </div>
    </label>
    <p class="note" id="shExpNote" style="margin-top:0"></p>
    <button class="primary-btn wide" id="shSave" style="margin-top:10px">${isEdit ? '保存' : '加入今日'}</button>
    ${isEdit ? '<button class="danger-btn wide" id="shDel" style="margin-top:9px">删除这个任务</button>' : ''}
  `, () => {
    let diff = cur.diff;
    const note = $('#shExpNote');
    const upd = () => { note.textContent = `完成可得 +${P().baseExp + (P().bonus[diff] || 0)} EXP${cur.carried ? ' · 结转补偿已含' : ''}`; };
    upd();
    $$('#shDiff button').forEach(b => {
      b.onclick = () => {
        diff = b.dataset.v;
        $$('#shDiff button').forEach(x => x.classList.toggle('on', x === b));
        upd(); tap(6);
      };
    });
    if (!isEdit) focusLater('#shTitle', 300);
    $('#shSave').onclick = () => {
      const title = $('#shTitle').value.trim();
      if (!title) { toast('写点内容'); return; }
      closeSheet();
      if (isEdit) editTask(id, title, diff);
      else addTask(title, diff);
    };
    if (isEdit) {
      $('#shDel').onclick = () => {
        closeSheet();
        setTimeout(() => removeTask(id), 60);
      };
    }
  });
}

/* ---------------- 引导 ---------------- */
let obStep = 1;
let obCount = 5;

function startOnboarding() {
  $('#onboard').hidden = false;
  document.documentElement.style.overflow = 'hidden';
  showObStep(1);
}

function showObStep(n) {
  obStep = n;
  $$('.ob-step').forEach(el => { el.hidden = +el.dataset.ob !== n; });
  $$('#obSteps i').forEach((el, i) => el.classList.toggle('on', i < n));
  $('#obBack').hidden = n === 1;
  $('#obNext').textContent = n === 3 ? '开始变强' : '下一步';
  if (n === 2) updateObPreview();
  if (n === 3 && !$('#obTasks').children.length) {
    for (let i = 0; i < 3; i++) addObRow();
  }
  $('#onboard').scrollTop = 0;
}

function updateObPreview() {
  const tiers = clamp(parseInt($('#obTiers').value, 10) || 10, 3, 20);
  const perTier = clamp(parseInt($('#obPerTier').value, 10) || 50, 10, 100);
  const N = tiers * perTier;
  let total = 0;
  for (let i = 1; i <= N; i++) total += Math.round(40 + 240 * (i - 1) / (N - 1));
  const daily = obCount * (20 + 10) + 20 + 15;
  $('#obPreview').innerHTML =
    `满级共 <b>${N}</b> 小级 · <b>${nf(total)}</b> EXP<br>` +
    `按每天 ${obCount} 件，约 <b>${Math.ceil(total / daily)}</b> 天到满级<br>` +
    `<span style="color:#5c6178">第一天大约能升 4 级，不用急</span>`;
}

function addObRow(v = '', d = 'normal') {
  const wrap = document.createElement('div');
  wrap.className = 'ob-task';
  wrap.innerHTML = `<input class="t" type="text" placeholder="例如：健身 30 分钟" value="${esc(v)}">
    <select class="d">
      <option value="easy">简单</option>
      <option value="normal">中等</option>
      <option value="hard">困难</option>
    </select>`;
  wrap.querySelector('select').value = d;
  $('#obTasks').appendChild(wrap);
}

function finishOnboarding() {
  const goal = $('#obGoal').value.trim() || '变强';
  const vision = $('#obVision').value.trim();
  const tiers = clamp(parseInt($('#obTiers').value, 10) || 10, 3, 20);
  const perTier = clamp(parseInt($('#obPerTier').value, 10) || 50, 10, 100);

  S.profile.goal = goal;
  S.profile.vision = vision;
  S.profile.tiers = tiers;
  S.profile.perTier = perTier;
  S.profile.dailyPlan = obCount;
  S.tiers = makeTiers(tiers);
  S.onboarded = true;
  S.day = newDay(todayKey());

  const rows = $$('#obTasks .ob-task');
  rows.forEach(r => {
    const title = r.querySelector('input').value.trim();
    if (!title) return;
    S.day.tasks.push({
      id: uid(), title, diff: r.querySelector('select').value,
      done: false, awarded: false, exp: 0, carried: false, extra: false,
    });
  });

  saveNow();
  $('#onboard').hidden = true;
  document.documentElement.style.overflow = '';
  checkAchievements(true);
  render();
  toast('🌱 开始变强', 'good');
  tap(20);
}

/* ---------------- 事件绑定 ---------------- */
const PAGES = ['today', 'growth', 'quest', 'setup'];

function go(page) {
  if (!PAGES.includes(page)) page = 'today';
  $$('#tabbar .tab').forEach(x => x.classList.toggle('is-active', x.dataset.go === page));
  $$('.page').forEach(p => p.classList.toggle('is-active', p.dataset.page === page));
  try { history.replaceState(null, '', '#' + page); } catch (e) { }
  window.scrollTo({ top: 0 });
}

function bindEvents() {
  /* tab */
  $$('#tabbar .tab').forEach(b => {
    b.onclick = () => { go(b.dataset.go); tap(5); };
  });

  /* 任务列表 */
  $('#taskList').addEventListener('click', e => {
    const row = e.target.closest('.task');
    if (!row) return;
    const id = row.dataset.id;
    const act = e.target.closest('[data-act]');
    const a = act ? act.dataset.act : 'toggle';
    if (a === 'toggle') toggleTask(id);
    else if (a === 'edit' || a === 'menu') openTaskSheet(id);
  });

  $('#addTaskBtn').onclick = () => openTaskSheet();
  $('#emptyAddBtn').onclick = () => openTaskSheet();
  $('#restBtn').onclick = toggleRest;
  $('#reviewSubmit').onclick = submitReview;

  $('#reviewEdit').onclick = () => {
    mutate(() => { S.day.review.done = false; });
    focusLater('#rvBest', 140);
  };

  $('#streakPill').onclick = () => {
    toast(`连击 ${S.streak} 天 · 最长 ${S.bestStreak} 天`);
  };

  /* Boss */
  $('#bossEditBtn').onclick = openBossSheet;
  $('#bossHitBtn').onclick = hitBoss;

  /* 弹层关闭 */
  $('#sheetClose').onclick = closeSheet;
  $('#sheetBackdrop').onclick = closeSheet;
  $('#luClose').onclick = () => { $('#levelupLayer').hidden = true; };

  /* 设置 */
  const bind = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };

  bind('#setGoal', 'input', e => { S.profile.goal = e.target.value; save(); renderGrowth(); });
  bind('#setVision', 'input', e => { S.profile.vision = e.target.value; save(); });

  bind('#setTiers', 'change', e => {
    const n = clamp(parseInt(e.target.value, 10) || 10, 3, 20);
    S.profile.tiers = n;
    const old = S.tiers;
    const nt = [];
    for (let i = 0; i < n; i++) nt.push(old[i] ? { ...old[i] } : (DEFAULT_TIERS[i] ? { ...DEFAULT_TIERS[i] } : { name: `探索者 ${i + 1}`, icon: '✨' }));
    S.tiers = nt;
    S._tierRev = (S._tierRev || 0) + 1;
    e.target.value = n;
    _cumCache = { N: 0, arr: null };
    mutate(() => { });
    toast(`满级改为 ${n} 大级`);
  });

  bind('#setPerTier', 'change', e => {
    const n = clamp(parseInt(e.target.value, 10) || 50, 10, 100);
    S.profile.perTier = n;
    e.target.value = n;
    _cumCache = { N: 0, arr: null };
    mutate(() => { });
  });

  bind('#setBaseExp', 'change', e => { S.profile.baseExp = clamp(parseInt(e.target.value, 10) || 20, 5, 100); mutate(() => { }); });
  bind('#setReviewExp', 'change', e => { S.profile.reviewExp = clamp(parseInt(e.target.value, 10) || 0, 0, 100); mutate(() => { }); });
  bind('#setEasy', 'change', e => { S.profile.bonus.easy = clamp(parseInt(e.target.value, 10) || 0, 0, 50); mutate(() => { }); });
  bind('#setNormal', 'change', e => { S.profile.bonus.normal = clamp(parseInt(e.target.value, 10) || 0, 0, 50); mutate(() => { }); });
  bind('#setHard', 'change', e => { S.profile.bonus.hard = clamp(parseInt(e.target.value, 10) || 0, 0, 50); mutate(() => { }); });
  bind('#setRestTarget', 'change', e => { S.profile.restTarget = clamp(parseInt(e.target.value, 10) || 50, 10, 100); mutate(() => { }); });
  bind('#setMaxCarry', 'change', e => { S.profile.maxCarry = clamp(parseInt(e.target.value, 10) || 0, 0, 10); mutate(() => { }); });

  bind('#toggleAdv', 'click', () => {
    const p = $('#advPanel');
    p.hidden = !p.hidden;
    $('#toggleAdv').textContent = p.hidden ? '展开' : '收起';
  });

  /* 数据 */
  bind('#exportBtn', 'click', () => {
    saveNow();
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `升维备份-${todayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('已导出备份');
  });

  bind('#importBtn', 'click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const obj = JSON.parse(rd.result);
        if (!obj || !obj.profile) throw new Error('格式不对');
        S = migrate(obj);
        _cumCache = { N: 0, arr: null };
        saveNow();
        rollover();
        render();
        checkAchievements(true);
        toast('导入成功', 'good');
      } catch (err) { toast('导入失败：不是有效的备份文件'); }
    };
    rd.readAsText(f);
    e.target.value = '';
  });

  bind('#demoBtn', 'click', () => {
    openSheet('载入示例数据', `
      <p class="note" style="margin-top:0;font-size:13px;line-height:1.7">
        会生成 21 天的模拟战绩（约 3,000 EXP、Lv.20 左右、若干成就），
        用来看看满起来的面板长什么样。<br><br>
        <b style="color:#ff8fa3">这会覆盖你现在的数据。</b>建议先导出备份。
      </p>
      <button class="primary-btn wide" id="demoOk" style="margin-top:8px">确认载入</button>
      <button class="ghost-btn wide" id="demoNo" style="margin-top:9px">取消</button>
    `, () => {
      $('#demoOk').onclick = () => { closeSheet(); loadDemo(); };
      $('#demoNo').onclick = closeSheet;
    });
  });

  bind('#resetBtn', 'click', () => {
    openSheet('清空所有数据', `
      <p class="note" style="margin-top:0;font-size:13px;line-height:1.7">
        等级、经验、记录、成就全部清空，无法恢复。<br>建议先导出备份。
      </p>
      <button class="danger-btn wide" id="rsOk" style="margin-top:8px">我确定，全部清空</button>
      <button class="ghost-btn wide" id="rsNo" style="margin-top:9px">取消</button>
    `, () => {
      $('#rsOk').onclick = () => {
        closeSheet();
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) { }
        S = defaultState();
        _cumCache = { N: 0, arr: null };
        saveNow();
        render();
        startOnboarding();
      };
      $('#rsNo').onclick = closeSheet;
    });
  });

  /* 引导 */
  $$('#obGoalChips button').forEach(b => {
    b.onclick = () => {
      $('#obGoal').value = b.dataset.v;
      $$('#obGoalChips button').forEach(x => x.classList.toggle('on', x === b));
      tap(6);
    };
  });
  $$('#obCount button').forEach(b => {
    b.onclick = () => {
      obCount = +b.dataset.v;
      $$('#obCount button').forEach(x => x.classList.toggle('on', x === b));
      updateObPreview();
      tap(6);
    };
  });
  $('#obTiers').addEventListener('input', updateObPreview);
  $('#obPerTier').addEventListener('input', updateObPreview);
  $('#obAddRow').onclick = () => addObRow();
  $('#obBack').onclick = () => showObStep(obStep - 1);
  $('#obNext').onclick = () => {
    if (obStep < 3) showObStep(obStep + 1);
    else finishOnboarding();
  };

  /* 键盘：输入框回车提交 */
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      if (!$('#sheetLayer').hidden) { const b = $('#shSave') || $('#bsSave'); if (b) b.click(); }
    }
  });
}

/* ---------------- 示例数据 ---------------- */
function loadDemo() {
  const fresh = defaultState();
  fresh.onboarded = true;
  fresh.createdAt = new Date(Date.now() - 21 * 864e5).toISOString();
  fresh.profile.goal = '身体强 · 专注 · 能独立做出东西';
  fresh.profile.vision = '一年后：作息稳、有作品、有副业收入';
  fresh.profile.tiers = 10;
  fresh.profile.perTier = 50;
  fresh.tiers = makeTiers(10);

  const titles = ['健身 30 分钟', '写代码 1 小时', '读书 20 页', '整理房间', '写 300 字', '早起不碰手机', '复盘昨天'];
  const diffs = ['easy', 'normal', 'normal', 'easy', 'hard', 'normal', 'easy'];
  let exp = 0, streak = 0, best = 0;

  for (let i = 21; i >= 1; i--) {
    const k = addDays(todayKey(), -i);
    const n = 4 + (i % 3);
    const doneN = Math.min(n, Math.max(1, n - (Math.random() < 0.25 ? 1 : 0)));
    let de = 0;
    for (let j = 0; j < doneN; j++) de += 20 + (diffs[j % 7] === 'hard' ? 20 : diffs[j % 7] === 'normal' ? 10 : 0);
    const cleared = doneN >= n;
    if (cleared) { streak += 1; best = Math.max(best, streak); } else streak = 0;
    if (cleared) de += streakBonus(streak);
    de += 20;
    fresh.history[k] = { t: n, d: doneN, e: de, c: cleared ? 1 : 0, r: 0 };
    exp += de;
  }
  fresh.progress.totalExp = exp;
  fresh.progress.totalTasks = 90;
  fresh.progress.clearedDays = Object.values(fresh.history).filter(h => h.c).length;
  fresh.streak = streak;
  fresh.bestStreak = Math.max(best, 6);
  fresh.lastClearedDate = addDays(todayKey(), -1);
  fresh.achievements = { first_clear: Date.now(), first_review: Date.now(), exp1k: Date.now(), first_rest: Date.now() };
  fresh.day = newDay(todayKey());
  fresh.day.tasks = [0, 1, 2].map(i => ({
    id: uid(), title: titles[i * 2], diff: diffs[i * 2],
    done: false, awarded: false, exp: 0, carried: false, extra: false,
  }));
  fresh.boss = { week: weekKeyOf(), title: '运动 3 次', target: 3, progress: 1, done: false, log: [] };

  S = fresh;
  _cumCache = { N: 0, arr: null };
  saveNow();
  render();
  toast('已载入示例数据', 'good');
}

/* ---------------- 启动 ---------------- */
function storageOK() {
  try {
    localStorage.setItem('__probe__', '1');
    localStorage.removeItem('__probe__');
    return true;
  } catch (e) { return false; }
}

function boot() {
  const loaded = loadState();
  if (loaded) {
    S = loaded;
    const changed = rollover();
    syncDay();
    render();
    checkAchievements(true);
    if (changed) setTimeout(() => toast('新的一天，血条已重置'), 400);
    if (!S.onboarded) startOnboarding();
  } else {
    S = defaultState();
    saveNow();
    render();
    startOnboarding();
  }

  bindEvents();

  const hash = location.hash.replace('#', '');
  if (PAGES.includes(hash)) go(hash);

  /* 跨天检测 */
  let lastKey = todayKey();
  setInterval(() => {
    const k = todayKey();
    if (k !== lastKey) {
      lastKey = k;
      if (rollover()) { syncDay(); render(); toast('新的一天，血条已重置', 'good'); }
    }
  }, 30000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      const k = todayKey();
      if (S.day.date !== k) { rollover(); syncDay(); render(); toast('新的一天，血条已重置', 'good'); }
    }
  });

  if (!storageOK()) {
    setTimeout(() => toast('这个打开方式存不了数据，请用 serve 的地址打开'), 1400);
  }

  window.addEventListener('beforeunload', saveNow);

  /* 离线缓存 */
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
}

document.addEventListener('DOMContentLoaded', boot);
