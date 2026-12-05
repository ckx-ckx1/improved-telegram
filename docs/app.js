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
const APP_VERSION = '2.4.0';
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

/* ---- 目标层 ---- */
const GOAL_CATS = [
  { id: 'body', name: '身体', icon: '💪' },
  { id: 'work', name: '事业', icon: '🚀' },
  { id: 'mind', name: '心智', icon: '🧠' },
  { id: 'money', name: '财务', icon: '💎' },
  { id: 'social', name: '关系', icon: '🤝' },
  { id: 'life', name: '生活', icon: '🌿' },
];
const GOAL_ICONS = ['💪', '🚀', '🧠', '💎', '🤝', '🌿', '🎯', '📚', '🏃', '💻', '🎸', '✍️'];
const MS_EXP = 150;    // 完成一个里程碑
const GOAL_EXP = 500;  // 完成一个大目标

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
  { id: 'first_ms', icon: '🧱', name: '第一块砖', desc: '完成第一个里程碑' },
  { id: 'first_goal', icon: '🎯', name: '说到做到', desc: '完成第一个大目标' },
  { id: 'goal3', icon: '🏛️', name: '连下三城', desc: '累计完成 3 个大目标' },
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
    v: 3,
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
    goals: [],
    plan: {},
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
  out.day.tasks = (out.day.tasks || []).map(t => Object.assign({
    id: uid(), title: '', diff: 'normal', done: false, awarded: false,
    exp: 0, carried: false, extra: false, goalId: null, msId: null,
  }, t));
  out.goals = Array.isArray(s.goals) ? s.goals.map(normalizeGoal) : [];
  // 未来排期：{ 'YYYY-MM-DD': [task, ...] }，到那天自动并进今日
  out.plan = (s.plan && typeof s.plan === 'object' && !Array.isArray(s.plan)) ? s.plan : {};
  Object.keys(out.plan).forEach(k => {
    if (!Array.isArray(out.plan[k])) delete out.plan[k];
    else out.plan[k] = out.plan[k].map(t => Object.assign({
      id: uid(), title: '', diff: 'normal', done: false, awarded: false,
      exp: 0, carried: false, extra: false, goalId: null, msId: null,
    }, t));
  });
  out.v = 4;
  return out;
}

/** 目标/里程碑的形状统一在这里收口，老数据、手改的备份都能安全进来 */
function normalizeMs(m) {
  return {
    id: (m && m.id) || uid(),
    title: String((m && m.title) || ''),
    type: m && m.type === 'count' ? 'count' : 'check',
    target: Math.max(1, parseInt(m && m.target, 10) || 1),
    progress: Math.max(0, parseInt(m && m.progress, 10) || 0),
    done: !!(m && m.done),
    doneAt: (m && m.doneAt) || null,
    awarded: !!(m && m.awarded),
    // 时间轴：相对于目标开始日期的第几周；0 = 还没排期
    kind: m && m.kind === 'task' ? 'task' : 'milestone',
    w1: clamp(parseInt(m && m.w1, 10) || 0, 0, 200),
    w2: clamp(parseInt(m && m.w2, 10) || 0, 0, 200),
  };
}

function normalizeGoal(g) {
  const created = g.createdAt || Date.now();
  const startDate = g.startDate || todayKey(new Date(created));
  const w2fix = v => v;
  const out = {
    id: g.id || uid(),
    title: String(g.title || '未命名目标'),
    icon: g.icon || '🎯',
    cat: GOAL_CATS.some(c => c.id === g.cat) ? g.cat : 'life',
    why: g.why || '',
    due: g.due || '',
    status: g.status === 'done' ? 'done' : 'active',
    createdAt: created,
    doneAt: g.doneAt || null,
    awarded: !!g.awarded,
    startDate,
    weeks: clamp(parseInt(g.weeks, 10) || 12, 1, 104),
    milestones: (Array.isArray(g.milestones) ? g.milestones : []).map(normalizeMs),
  };
  // 结束周不能小于开始周
  out.milestones.forEach(m => { if (m.w2 && m.w2 < m.w1) m.w2 = m.w1; });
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
  // 今天排期过的任务优先并入，再把昨天没做完的结转进来
  const todayPlan = (S.plan && S.plan[tk]) || [];
  if (S.plan) delete S.plan[tk];
  const planned = todayPlan.map(t => ({
    id: uid(), title: t.title, diff: t.diff,
    done: false, awarded: false, exp: 0, carried: false, extra: false,
    goalId: t.goalId || null, msId: t.msId || null,
  }));
  const carried = carry.map(t => ({
    id: uid(), title: t.title, diff: t.diff,
    done: false, awarded: false, exp: 0, carried: true, extra: false,
    goalId: t.goalId || null, msId: t.msId || null,
  }));
  S.day.tasks = planned.concat(carried);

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
  if (allMsDone() >= 1) changed = unlock('first_ms', silent) || changed;
  if (doneGoals().length >= 1) changed = unlock('first_goal', silent) || changed;
  if (doneGoals().length >= 3) changed = unlock('goal3', silent) || changed;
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

      // 关联的计数型里程碑自动 +1，不用手动维护进度
      if (t.msId) {
        const g = findGoal(t.goalId);
        const ms = g && g.milestones.find(m => m.id === t.msId);
        if (ms && !ms.done && ms.type === 'count') {
          ms.progress = Math.min(ms.target, ms.progress + 1);
          if (ms.progress >= ms.target) {
            const r = completeMilestone(ms, g);
            if (r) setTimeout(() => toast(`🧱 里程碑达成「${ms.title}」`, 'gold'), 900);
            if (r === 'goal') setTimeout(() => toast(`🎯 大目标完成「${g.title}」`, 'gold'), 1700);
          }
        } else if (ms && !ms.done && ms.type === 'check') {
          setTimeout(() => toast(`「${ms.title}」要手动打勾才算完成`), 1100);
        }
      }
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

function addTask(title, diff, goalId, msId) {
  if (!title.trim()) return;
  mutate(() => {
    const cleared = S.day.cleared;
    S.day.tasks.push({
      id: uid(), title: title.trim(), diff: diff || 'normal',
      done: false, awarded: false, exp: 0, carried: false, extra: cleared,
      goalId: goalId || null, msId: msId || null,
    });
  });
  toast('已加入今日');
}

function editTask(id, title, diff, goalId, msId) {
  mutate(() => {
    const t = S.day.tasks.find(x => x.id === id);
    if (!t) return;
    t.title = title.trim() || t.title;
    t.goalId = goalId || null;
    t.msId = msId || null;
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
  const nudge = $('#goalNudge');
  if (nudge) nudge.hidden = (S.goals || []).length > 0;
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
            ${goalChip(t)}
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
  // 版本号放在最显眼的位置，方便一眼确认「更新到底成没成」
  const sub = $('#setupSub');
  if (sub) sub.textContent = `v${APP_VERSION} · 改完立刻生效`;
  const foot = $('#appFoot');
  if (foot) foot.textContent = `升维 v${APP_VERSION} · 双条系统`;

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
  renderUpcoming();
  renderWeekPlan();
  renderGoals();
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
  const cur = t || { title: '', diff: 'normal', msId: null };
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
    ${msSelectHTML(cur.msId)}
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
      const sel = $('#shMs');
      let goalId = null, msId = null;
      if (sel && sel.value) {
        const parts = sel.value.split('::');
        goalId = parts[0];
        msId = parts[1];
      }
      closeSheet();
      if (isEdit) editTask(id, title, diff, goalId, msId);
      else addTask(title, diff, goalId, msId);
    };
    if (isEdit) {
      $('#shDel').onclick = () => {
        closeSheet();
        setTimeout(() => removeTask(id), 60);
      };
    }
  });
}

/* =========================================================
   目标层：大目标 → 里程碑 → 今日任务
   ========================================================= */
function catMeta(id) { return GOAL_CATS.find(c => c.id === id) || GOAL_CATS[5]; }
function findGoal(gid) { return (S.goals || []).find(g => g.id === gid) || null; }
function findMs(gid, mid) { const g = findGoal(gid); return g ? (g.milestones.find(m => m.id === mid) || null) : null; }
function activeGoals() { return (S.goals || []).filter(g => g.status !== 'done'); }
function doneGoals() { return (S.goals || []).filter(g => g.status === 'done'); }
function allMsDone() {
  return (S.goals || []).reduce((n, g) => n + g.milestones.filter(m => m.done).length, 0);
}

function goalProgress(g) {
  const n = g.milestones.length;
  if (!n) return g.status === 'done' ? 100 : 0;
  return Math.round(g.milestones.filter(m => m.done).length / n * 100);
}

function dueText(g) {
  if (!g.due) return '';
  const d = diffDays(todayKey(), g.due);
  if (d > 0) return `剩 ${d} 天`;
  if (d === 0) return '今天到期';
  return `超期 ${-d} 天`;
}

/* ---------------- 时间轴：第几周 ---------------- */
function goalStart(g) { return g.startDate || todayKey(new Date(g.createdAt || Date.now())); }

/** 今天是这个目标的第几周（1 起算） */
function goalWeek(g, dateKey = todayKey()) {
  return Math.floor(diffDays(goalStart(g), dateKey) / 7) + 1;
}

function goalWeekRange(g, w) {
  const s = addDays(goalStart(g), (w - 1) * 7);
  return [s, addDays(s, 6)];
}

function msWeekEnd(m) { return m.w2 && m.w2 > m.w1 ? m.w2 : m.w1; }

function msWeeksText(m) {
  if (!m.w1) return '';
  return msWeekEnd(m) > m.w1 ? `第 ${m.w1}–${msWeekEnd(m)} 周` : `第 ${m.w1} 周`;
}

function msActiveInWeek(g, m, w) {
  if (!m.w1) return false;
  return w >= m.w1 && w <= msWeekEnd(m);
}

/** 所有目标里，本周该动、还没完成的计划项 */
function currentWeekItems() {
  const out = [];
  activeGoals().forEach(g => {
    const cw = goalWeek(g);
    if (cw < 1) return;
    g.milestones.forEach(m => {
      if (!m.done && msActiveInWeek(g, m, cw)) out.push({ g, m, cw });
    });
  });
  return out;
}

function fmtDay(k) {
  const d = parseKey(k);
  return `${d.getMonth() + 1}/${d.getDate()} 周${WEEK_CN[(d.getDay() + 6) % 7]}`;
}

/* ---------------- 排期：把计划项放到某一天 ---------------- */
function scheduleTask(gid, mid, dateKey) {
  const g = findGoal(gid);
  const m = g && g.milestones.find(x => x.id === mid);
  if (!g || !m) return;
  const task = {
    id: uid(), title: m.title, diff: 'normal',
    done: false, awarded: false, exp: 0, carried: false, extra: false,
    goalId: gid, msId: mid,
  };
  if (dateKey === todayKey()) {
    mutate(() => { S.day.tasks.push(Object.assign({}, task, { extra: !!S.day.cleared })); });
    toast('已加入今日', 'good');
  } else {
    mutate(() => {
      if (!S.plan[dateKey]) S.plan[dateKey] = [];
      S.plan[dateKey].push(task);
    });
    toast(`已排到 ${fmtDay(dateKey)}`, 'good');
  }
  tap(10);
}

function openScheduleSheet(gid, mid) {
  const g = findGoal(gid);
  const m = g && g.milestones.find(x => x.id === mid);
  if (!m) return;
  const today = todayKey();
  let html = `<p class="note" style="margin-top:0">把「${esc(m.title)}」排到哪天？</p><div class="day-picker">`;
  for (let i = 0; i < 7; i++) {
    const k = addDays(today, i);
    const d = parseKey(k);
    const label = i === 0 ? '今天' : i === 1 ? '明天' : `周${WEEK_CN[(d.getDay() + 6) % 7]}`;
    html += `<button data-date="${k}"><b>${label}</b><i>${d.getMonth() + 1}/${d.getDate()}</i></button>`;
  }
  html += '</div>';
  openSheet('排到哪天', html, () => {
    $$('#sheetBody .day-picker button').forEach(b => {
      b.onclick = () => {
        const date = b.dataset.date;
        closeSheet();
        setTimeout(() => scheduleTask(gid, mid, date), 60);
      };
    });
  });
}

function upcomingList(limit = 40) {
  const today = todayKey();
  const out = [];
  Object.keys(S.plan || {}).sort().forEach(k => {
    if (k <= today) return;
    (S.plan[k] || []).forEach(t => out.push({ date: k, task: t }));
  });
  return out.slice(0, limit);
}

function removePlanned(dateKey, id) {
  mutate(() => {
    const arr = S.plan[dateKey];
    if (!arr) return;
    const i = arr.findIndex(t => t.id === id);
    if (i >= 0) arr.splice(i, 1);
    if (!arr.length) delete S.plan[dateKey];
  });
  toast('已取消排期');
}

/** 完成里程碑；返回 'goal' | 'ms' | null。不自带 mutate，由调用方统一结算经验 */
function completeMilestone(ms, goal) {
  if (!ms || ms.done) return null;
  ms.done = true;
  ms.doneAt = Date.now();
  if (ms.type === 'count') ms.progress = Math.max(ms.progress, ms.target);
  if (!ms.awarded) { ms.awarded = true; S.progress.totalExp += MS_EXP; }

  const allDone = goal && goal.milestones.length > 0 && goal.milestones.every(m => m.done);
  if (allDone && goal.status !== 'done') {
    goal.status = 'done';
    goal.doneAt = Date.now();
    if (!goal.awarded) { goal.awarded = true; S.progress.totalExp += GOAL_EXP; }
    return 'goal';
  }
  return 'ms';
}

function clickMilestone(gid, mid) {
  const g = findGoal(gid);
  const ms = g && g.milestones.find(m => m.id === mid);
  if (!ms) return;

  if (ms.done) {
    if (g.status === 'done') { toast('目标已完成，里程碑不再改动'); return; }
    if (ms.type === 'count') { toast('已完成，想重来在 ⋯ 里重置进度'); return; }
    mutate(() => { ms.done = false; ms.doneAt = null; });
    return;
  }

  const before = resolveLevel(S.progress.totalExp);
  let res = null;

  if (ms.type === 'count') {
    ms.progress = Math.min(ms.target, ms.progress + 1);
    if (ms.progress >= ms.target) res = completeMilestone(ms, g);
    mutate(() => { }, before);
    if (res) toast(`🧱 里程碑达成「${ms.title}」 +${MS_EXP} EXP`, 'gold');
    else { toast(`进度 ${ms.progress} / ${ms.target}`); tap(8); }
  } else {
    res = completeMilestone(ms, g);
    mutate(() => { }, before);
    if (res) toast(`🧱 里程碑达成「${ms.title}」 +${MS_EXP} EXP`, 'gold');
  }

  if (res === 'goal') {
    tap([12, 40, 12]);
    setTimeout(() => toast(`🎯 大目标完成「${g.title}」 +${GOAL_EXP} EXP`, 'gold'), 700);
  } else if (res) {
    tap(14);
  }
}

function saveGoal(data, gid) {
  mutate(() => {
    if (gid) {
      const g = findGoal(gid);
      if (g) Object.assign(g, data);
    } else {
      S.goals.push(normalizeGoal(Object.assign({
        id: uid(), title: '新目标', icon: '🎯', cat: 'life', why: '', due: '',
        status: 'active', createdAt: Date.now(), milestones: [],
      }, data)));
    }
  });
}

function removeGoal(gid) {
  mutate(() => {
    const i = S.goals.findIndex(g => g.id === gid);
    if (i >= 0) S.goals.splice(i, 1);
    S.day.tasks.forEach(t => { if (t.goalId === gid) { t.goalId = null; t.msId = null; } });
  });
  toast('目标已删除');
}

function setGoalStatus(gid, status) {
  const g = findGoal(gid);
  if (!g) return;
  if (status === 'done' && g.status !== 'done') {
    const before = resolveLevel(S.progress.totalExp);
    g.status = 'done';
    g.doneAt = Date.now();
    if (!g.awarded) { g.awarded = true; S.progress.totalExp += GOAL_EXP; }
    mutate(() => { }, before);
    toast(`🎯 目标完成 +${GOAL_EXP} EXP`, 'gold');
  } else {
    mutate(() => { g.status = 'active'; g.doneAt = null; });
  }
}

function saveMilestone(gid, data, mid) {
  mutate(() => {
    const g = findGoal(gid);
    if (!g) return;
    if (mid) {
      const m = g.milestones.find(x => x.id === mid);
      if (!m) return;
      Object.assign(m, data);
      if (m.type === 'count') {
        m.progress = clamp(m.progress, 0, m.target);
        if (m.progress >= m.target && !m.done) completeMilestone(m, g);
      } else {
        m.target = 1;
        m.progress = m.done ? 1 : 0;
      }
    } else {
      g.milestones.push(normalizeMs(Object.assign({ type: 'check', target: 1 }, data)));
    }
  });
}

function removeMilestone(gid, mid) {
  mutate(() => {
    const g = findGoal(gid);
    if (!g) return;
    const i = g.milestones.findIndex(m => m.id === mid);
    if (i >= 0) g.milestones.splice(i, 1);
    S.day.tasks.forEach(t => { if (t.msId === mid) { t.msId = null; if (!findGoal(t.goalId)) t.goalId = null; } });
  });
  toast('里程碑已删除');
}

function resetMilestone(gid, mid) {
  mutate(() => {
    const m = findMs(gid, mid);
    if (!m) return;
    m.progress = 0;
    m.done = false;
    m.doneAt = null;
  });
  toast('进度已重置（经验不回收）');
}

/** 从里程碑一键生成今日任务 */
function taskFromMs(gid, mid) {
  const g = findGoal(gid);
  const ms = g && g.milestones.find(m => m.id === mid);
  if (!ms) return;
  const cleared = S.day.cleared;
  mutate(() => {
    S.day.tasks.push({
      id: uid(), title: ms.title, diff: 'normal',
      done: false, awarded: false, exp: 0,
      carried: false, extra: cleared, goalId: gid, msId: mid,
    });
  });
  toast(`已加入今日：${ms.title.length > 12 ? ms.title.slice(0, 12) + '…' : ms.title}`, 'good');
  tap(10);
}

/* ---------------- 渲染：目标 ---------------- */
function msSelectHTML(selectedMsId) {
  const list = activeGoals().filter(g => g.milestones.some(m => !m.done));
  if (!list.length) return '';
  let html = '<label class="field"><span>属于哪个目标（可选）</span><select id="shMs">';
  html += '<option value="">不关联</option>';
  for (const g of list) {
    const open = g.milestones.filter(m => !m.done);
    if (!open.length) continue;
    html += `<optgroup label="${esc((g.icon || '🎯') + ' ' + g.title)}">`;
    for (const m of open) {
      const label = m.type === 'count' ? `${m.title}（${m.progress}/${m.target}）` : m.title;
      const sel = selectedMsId === m.id ? ' selected' : '';
      html += `<option value="${g.id}::${m.id}"${sel}>${esc(label)}</option>`;
    }
    html += '</optgroup>';
  }
  html += '</select></label>';
  return html;
}

function goalChip(t) {
  if (!t.goalId) return '';
  const g = findGoal(t.goalId);
  if (!g) return '';
  const name = g.title.length > 7 ? g.title.slice(0, 7) + '…' : g.title;
  return `<span class="chip goal">${esc(g.icon || '🎯')} ${esc(name)}</span>`;
}

function msRowHTML(g, m) {
  const isCount = m.type === 'count';
  const pct = isCount ? clamp(Math.round(m.progress / m.target * 100), 0, 100) : 0;
  const bits = [];
  if (m.kind === 'milestone') bits.push('⭐ 里程碑');
  const wk = msWeeksText(m);
  bits.push(wk || '未排期');
  if (isCount) bits.push(`${m.progress}/${m.target}`);
  const sub = m.done ? '已完成' : bits.join(' · ');
  return `<div class="ms-row ${m.done ? 'done' : ''} ${m.kind === 'milestone' ? 'is-ms' : ''}" data-mid="${m.id}">
    <button class="ms-check" data-act="mtoggle">${m.done ? '✓' : (isCount ? '+' : '')}</button>
    <div class="ms-body" data-act="medit">
      <div class="ms-title">${esc(m.title)}</div>
      ${isCount ? `<div class="ms-progress"><i style="width:${pct}%"></i></div>` : ''}
      <div class="ms-sub">${esc(sub)}</div>
    </div>
    ${m.done ? '' : '<button class="ms-add" data-act="msch">排期</button>'}
  </div>`;
}

function goalCardHTML(g) {
  const c = catMeta(g.cat);
  const total = g.milestones.length;
  const doneN = g.milestones.filter(m => m.done).length;
  const pct = goalProgress(g);
  const due = dueText(g);
  const cw = goalWeek(g);
  const weekTxt = cw < 1 ? '未开始' : cw > g.weeks ? `超出 ${g.weeks} 周计划` : `第 ${cw}/${g.weeks} 周`;
  const meta = [c.name, weekTxt, total ? `${doneN}/${total}` : '还没排计划', due].filter(Boolean).join(' · ');
  const rows = g.milestones.map(m => msRowHTML(g, m)).join('');
  return `<div class="card goal-card" data-gid="${g.id}">
    <div class="goal-head">
      <div class="goal-icon">${esc(g.icon || c.icon)}</div>
      <div class="goal-meta">
        <div class="goal-title">${esc(g.title)}</div>
        <div class="goal-sub">${esc(meta)}</div>
      </div>
      <button class="task-menu" data-act="gedit">⋯</button>
    </div>
    <div class="goal-bar"><i style="width:${pct}%"></i></div>
    ${g.why ? `<div class="goal-why">「${esc(g.why)}」</div>` : ''}
    <div class="ms-list">${rows || '<div class="ms-empty">还没有计划项。加一条，写上「第几周做」，就能排到具体某天。</div>'}</div>
    <div class="goal-foot">
      <button class="ghost-btn" data-act="madd">+ 计划项</button>
    </div>
  </div>`;
}

function renderGoals() {
  const act = activeGoals(), dn = doneGoals();
  $('#goalsSub').textContent = act.length
    ? `${act.length} 个进行中${dn.length ? ` · ${dn.length} 已完成` : ''}`
    : (dn.length ? `${dn.length} 个已完成` : '还没有目标');

  const goalTxt = (S.profile.goal || '').trim();
  $('#northTitle').textContent = goalTxt || '还没有写满级的样子';
  $('#northVision').textContent = (S.profile.vision || '').trim() || '去「设定」写下你要变成谁';

  $('#goalEmpty').hidden = (S.goals || []).length > 0;
  $('#goalList').innerHTML = act.map(goalCardHTML).join('');

  const dcard = $('#goalDoneCard');
  if (dcard) {
    dcard.hidden = dn.length === 0;
    $('#goalDoneCount').textContent = dn.length;
    $('#goalDoneList').innerHTML = dn.map(g => {
      const c = catMeta(g.cat);
      return `<div class="done-goal" data-gid="${g.id}">
        <span class="dg-ico">${esc(g.icon || c.icon)}</span>
        <div class="dg-body">
          <div class="dg-title">${esc(g.title)}</div>
          <div class="dg-sub">${c.name} · ${g.milestones.length} 个里程碑</div>
        </div>
        <button class="task-menu" data-act="gedit">⋯</button>
      </div>`;
    }).join('');
  }
}

/* ---------------- 渲染：本周要做的 ---------------- */
function renderWeekPlan() {
  const card = $('#weekCard');
  if (!card) return;
  const items = currentWeekItems();
  card.hidden = items.length === 0;
  if (!items.length) return;

  const wkStart = weekKeyOf();
  $('#weekLabel').textContent = `${wkStart.slice(5)}–${addDays(wkStart, 6).slice(5)}`;

  $('#weekList').innerHTML = items.map(({ g, m }) => `
    <div class="ms-row wk-row" data-gid="${g.id}" data-mid="${m.id}">
      <span class="wk-ico">${esc(g.icon || '🎯')}</span>
      <div class="ms-body">
        <div class="ms-title">${esc(m.title)}</div>
        <div class="ms-sub">${esc(g.title)}${m.kind === 'milestone' ? ' · ⭐ 里程碑' : ''}</div>
      </div>
      <button class="ms-add" data-act="wsch">排期</button>
    </div>`).join('');
}

/* ---------------- 渲染：接下来几天 ---------------- */
function renderUpcoming() {
  const card = $('#upcomingCard');
  if (!card) return;
  const list = upcomingList();
  card.hidden = list.length === 0;
  if (!list.length) return;

  const days = new Set(list.map(x => x.date)).size;
  $('#upcomingCount').textContent = `${days} 天 · ${list.length} 件`;

  let html = '';
  let cur = '';
  list.forEach(({ date, task }) => {
    if (date !== cur) {
      cur = date;
      html += `<div class="up-date">${fmtDay(date)}</div>`;
    }
    const g = task.goalId ? findGoal(task.goalId) : null;
    html += `<div class="up-row" data-date="${date}" data-id="${task.id}">
      <span class="up-dot"></span>
      <div class="up-body">
        <div class="up-title">${esc(task.title)}</div>
        ${g ? `<div class="up-sub">${esc(g.icon || '🎯')} ${esc(g.title)}</div>` : ''}
      </div>
      <button class="up-del" data-act="updel">✕</button>
    </div>`;
  });
  $('#upcomingList').innerHTML = html;
}

/* ---------------- 弹层：目标 / 里程碑 ---------------- */
function openGoalSheet(gid, preset) {
  const g = gid ? findGoal(gid) : null;
  const isEdit = !!g;
  const cur = g
    ? { title: g.title, icon: g.icon, cat: g.cat, why: g.why, due: g.due, status: g.status, weeks: g.weeks, startDate: g.startDate }
    : Object.assign({ title: '', icon: '🎯', cat: 'life', why: '', due: '', status: 'active', weeks: 12, startDate: todayKey() }, preset || {});

  const iconBtns = GOAL_ICONS.map(i =>
    `<button data-v="${i}" class="${cur.icon === i ? 'on' : ''}">${i}</button>`).join('');
  const catBtns = GOAL_CATS.map(c =>
    `<button data-v="${c.id}" class="${cur.cat === c.id ? 'on' : ''}">${c.name}</button>`).join('');

  openSheet(isEdit ? '编辑目标' : '新建目标', `
    <label class="field"><span>图标</span>
      <div class="icon-picker" id="gIcon">${iconBtns}</div>
    </label>
    <label class="field"><span>目标</span>
      <input id="gTitle" type="text" placeholder="比如：减重 10 公斤 / 上线我的 App" value="${esc(cur.title)}">
    </label>
    <label class="field"><span>分类</span>
      <div class="seg wrap" id="gCat">${catBtns}</div>
    </label>
    <div class="row-2">
      <label class="field"><span>开始日期</span>
        <input id="gStart" type="date" value="${esc(cur.startDate || todayKey())}">
      </label>
      <label class="field"><span>计划几周</span>
        <input id="gWeeks" type="number" min="1" max="104" step="1" value="${cur.weeks || 12}">
      </label>
    </div>
    <label class="field"><span>截止日期（可留空）</span>
      <input id="gDue" type="date" value="${esc(cur.due || '')}">
    </label>
    <label class="field"><span>为什么做（可留空）</span>
      <textarea id="gWhy" rows="2" placeholder="写不动的那天，这句话能把你拉回来">${esc(cur.why)}</textarea>
    </label>
    <button class="primary-btn wide" id="gSave" style="margin-top:6px">${isEdit ? '保存' : '创建目标'}</button>
    ${isEdit ? `<div class="row-2" style="margin-top:9px">
      <button class="ghost-btn" id="gDone">${cur.status === 'done' ? '恢复进行中' : '标记完成'}</button>
      <button class="danger-btn" id="gDel">删除</button>
    </div>` : ''}
  `, () => {
    let icon = cur.icon, cat = cur.cat;
    $$('#gIcon button').forEach(b => {
      b.onclick = () => {
        icon = b.dataset.v;
        $$('#gIcon button').forEach(x => x.classList.toggle('on', x === b));
        tap(6);
      };
    });
    $$('#gCat button').forEach(b => {
      b.onclick = () => {
        cat = b.dataset.v;
        $$('#gCat button').forEach(x => x.classList.toggle('on', x === b));
        tap(6);
      };
    });
    if (!isEdit) focusLater('#gTitle', 300);

    $('#gSave').onclick = () => {
      const title = $('#gTitle').value.trim();
      if (!title) { toast('先写一个目标'); return; }
      const data = {
        title, icon, cat,
        startDate: $('#gStart').value || todayKey(),
        weeks: clamp(parseInt($('#gWeeks').value, 10) || 12, 1, 104),
        due: $('#gDue').value || '',
        why: $('#gWhy').value.trim(),
      };
      closeSheet();
      saveGoal(data, gid);
      toast(isEdit ? '已保存' : '目标已创建，接下来排计划', 'good');
    };

    if (isEdit) {
      $('#gDone').onclick = () => {
        closeSheet();
        setTimeout(() => setGoalStatus(gid, cur.status === 'done' ? 'active' : 'done'), 60);
      };
      $('#gDel').onclick = () => {
        closeSheet();
        setTimeout(() => {
          openSheet('删除目标', `
            <p class="note" style="margin-top:0;font-size:13px;line-height:1.7">
              会一起删掉它下面的 ${g.milestones.length} 个里程碑。<br>
              已经拿到的经验不会回收，关联的今日任务会保留。
            </p>
            <button class="danger-btn wide" id="gdOk" style="margin-top:8px">确认删除</button>
            <button class="ghost-btn wide" id="gdNo" style="margin-top:9px">取消</button>
          `, () => {
            $('#gdOk').onclick = () => { closeSheet(); setTimeout(() => removeGoal(gid), 60); };
            $('#gdNo').onclick = closeSheet;
          });
        }, 80);
      };
    }
  });
}

function openMsSheet(gid, mid) {
  const g = findGoal(gid);
  if (!g) return;
  const m = mid ? findMs(gid, mid) : null;
  const isEdit = !!m;
  const cur = m || { title: '', type: 'check', target: 3, progress: 0, done: false, kind: 'task', w1: 0, w2: 0 };
  const maxW = Math.max(1, g.weeks || 12);

  openSheet(isEdit ? '编辑计划项' : '添加计划项', `
    <label class="field"><span>要做什么</span>
      <input id="mTitle" type="text" placeholder="比如：做完登录和支付流程" value="${esc(cur.title)}">
    </label>

    <label class="field"><span>排在第几周（0 = 还没排）</span>
      <div class="row-2">
        <input id="mW1" type="number" min="0" max="${maxW}" step="1" value="${cur.w1 || 0}" placeholder="从第几周">
        <input id="mW2" type="number" min="0" max="${maxW}" step="1" value="${cur.w2 || 0}" placeholder="到第几周">
      </div>
    </label>
    <p class="note" style="margin-top:-6px">这个目标一共 ${maxW} 周。只填左边 = 单周；两边都填 = 跨周。</p>

    <label class="field"><span>算不算里程碑</span>
      <div class="seg" id="mKind">
        <button data-v="task" class="${cur.kind !== 'milestone' ? 'on' : ''}">普通任务</button>
        <button data-v="milestone" class="${cur.kind === 'milestone' ? 'on' : ''}">⭐ 里程碑</button>
      </div>
    </label>

    <label class="field"><span>怎么算完成</span>
      <div class="seg" id="mType">
        <button data-v="check" class="${cur.type !== 'count' ? 'on' : ''}">打勾（一次性）</button>
        <button data-v="count" class="${cur.type === 'count' ? 'on' : ''}">计数（做够 N 次）</button>
      </div>
    </label>
    <label class="field" id="mTargetRow" ${cur.type === 'count' ? '' : 'hidden'}>
      <span>要做多少次</span>
      <input id="mTarget" type="number" min="1" max="999" step="1" value="${cur.type === 'count' ? cur.target : 3}">
    </label>
    <p class="note" style="margin-top:0">计数型每完成一次关联的今日任务就自动 +1；打勾型要手动点。</p>
    <button class="primary-btn wide" id="mSave" style="margin-top:8px">${isEdit ? '保存' : '添加'}</button>
    ${isEdit ? `<div class="row-2" style="margin-top:9px">
      ${cur.type === 'count' ? '<button class="ghost-btn" id="mReset">重置进度</button>' : '<button class="ghost-btn" id="mReset" disabled>重置进度</button>'}
      <button class="danger-btn" id="mDel">删除</button>
    </div>` : ''}
  `, () => {
    let type = cur.type === 'count' ? 'count' : 'check';
    let kind = cur.kind === 'milestone' ? 'milestone' : 'task';
    const tRow = $('#mTargetRow');

    $$('#mType button').forEach(b => {
      b.onclick = () => {
        type = b.dataset.v;
        $$('#mType button').forEach(x => x.classList.toggle('on', x === b));
        tRow.hidden = type !== 'count';
        tap(6);
      };
    });
    $$('#mKind button').forEach(b => {
      b.onclick = () => {
        kind = b.dataset.v;
        $$('#mKind button').forEach(x => x.classList.toggle('on', x === b));
        tap(6);
      };
    });
    if (!isEdit) focusLater('#mTitle', 300);

    $('#mSave').onclick = () => {
      const title = $('#mTitle').value.trim();
      if (!title) { toast('写点内容'); return; }
      let w1 = clamp(parseInt($('#mW1').value, 10) || 0, 0, 200);
      let w2 = clamp(parseInt($('#mW2').value, 10) || 0, 0, 200);
      if (w1 === 0) w2 = 0;
      if (w2 && w2 < w1) w2 = w1;
      const data = {
        title, type, kind, w1, w2,
        target: type === 'count' ? clamp(parseInt($('#mTarget').value, 10) || 3, 1, 999) : 1,
      };
      closeSheet();
      saveMilestone(gid, data, mid);
      toast(isEdit ? '已保存' : '计划项已添加', 'good');
    };

    if (isEdit) {
      $('#mReset').onclick = () => {
        closeSheet();
        setTimeout(() => resetMilestone(gid, mid), 60);
      };
      $('#mDel').onclick = () => {
        closeSheet();
        setTimeout(() => removeMilestone(gid, mid), 60);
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
const PAGES = ['today', 'goals', 'growth', 'quest', 'setup'];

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

  /* 目标 */
  $('#addGoalBtn').onclick = () => openGoalSheet();
  $('#emptyGoalBtn').onclick = () => openGoalSheet();
  $('#northCard').onclick = () => go('setup');
  $('#goalNudge').onclick = () => go('goals');
  $$('.goal-tpl button').forEach(b => {
    b.onclick = () => openGoalSheet(null, {
      title: b.dataset.t, icon: b.dataset.i, cat: b.dataset.c,
    });
  });
  $('#goalList').addEventListener('click', e => {
    const card = e.target.closest('.goal-card');
    if (!card) return;
    const gid = card.dataset.gid;
    const act = e.target.closest('[data-act]');
    const a = act ? act.dataset.act : null;
    const row = e.target.closest('.ms-row');
    const mid = row ? row.dataset.mid : null;
    if (a === 'gedit') openGoalSheet(gid);
    else if (a === 'madd') openMsSheet(gid);
    else if (a === 'mtoggle' && mid) clickMilestone(gid, mid);
    else if (a === 'medit' && mid) openMsSheet(gid, mid);
    else if (a === 'msch' && mid) openScheduleSheet(gid, mid);
  });
  $('#weekList').addEventListener('click', e => {
    const row = e.target.closest('.wk-row');
    if (!row) return;
    const act = e.target.closest('[data-act]');
    if (!act || act.dataset.act !== 'wsch') return;
    openScheduleSheet(row.dataset.gid, row.dataset.mid);
  });
  $('#upcomingList').addEventListener('click', e => {
    const row = e.target.closest('.up-row');
    if (!row) return;
    const act = e.target.closest('[data-act]');
    if (!act || act.dataset.act !== 'updel') return;
    removePlanned(row.dataset.date, row.dataset.id);
  });
  $('#goalDoneList').addEventListener('click', e => {
    const el = e.target.closest('.done-goal');
    if (el) openGoalSheet(el.dataset.gid);
  });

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

/* ---------------- 版本更新检测 ----------------
   PWA 最常见的坑：手机上点图标是把旧页面从后台恢复，根本不会重新加载，
   于是「明明更新了却看不到新功能」。

   策略：
   - 刚打开、用户还没动手 → 发现新版本直接静默换掉，用户无感
   - 已经在用了 → 顶部弹一条，点一下自己决定何时刷新
   - 最多静默重试 2 次，避免网络异常时无限刷新
*/
let updateBarShown = false;
let userInteracted = false;

function markInteracted() { userInteracted = true; }

function showUpdateBar() {
  if (updateBarShown) return;
  updateBarShown = true;
  const el = $('#updateBar');
  if (el) el.hidden = false;
  document.body.classList.add('has-update');
}

function updTries(n) {
  try {
    if (n === undefined) return +(sessionStorage.getItem('updTries') || 0);
    sessionStorage.setItem('updTries', String(n));
  } catch (e) { }
  return 0;
}

async function checkForUpdate() {
  if (updateBarShown || !navigator.onLine) return;
  try {
    const res = await fetch('sw.js?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const txt = await res.text();
    const m = /shengwei-v([\d.]+)/.exec(txt);
    if (!m || m[1] === APP_VERSION) { updTries(0); return; }

    // 线上确实有更新。还没交互过就直接换掉，不打扰用户
    if (!userInteracted && updTries() < 2) {
      updTries(updTries() + 1);
      forceUpdate();
      return;
    }
    showUpdateBar();
  } catch (e) { /* 断网或跨域，忽略 */ }
}

async function forceUpdate() {
  const bar = $('#updateBar');
  if (bar) bar.textContent = '正在更新…';
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map(r => r.unregister().catch(() => { })));
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
  } catch (e) { }
  location.reload();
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
      checkForUpdate();
      const k = todayKey();
      if (S.day.date !== k) { rollover(); syncDay(); render(); toast('新的一天，血条已重置', 'good'); }
    }
  });

  /* 版本更新：开机先查（此时还没交互，可静默更新），之后回到前台/定时再查 */
  const ub = $('#updateBar');
  if (ub) ub.onclick = forceUpdate;
  document.addEventListener('pointerdown', markInteracted, { capture: true, passive: true });
  document.addEventListener('keydown', markInteracted, { capture: true });
  checkForUpdate();
  setTimeout(checkForUpdate, 2500);
  setInterval(checkForUpdate, 30 * 60 * 1000);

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
