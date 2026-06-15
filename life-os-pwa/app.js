const STORAGE_KEY = 'lifeOS.entries.v1';
const SETTINGS_KEY = 'lifeOS.settings.v1';

const $ = (id) => document.getElementById(id);
const qsa = (sel) => [...document.querySelectorAll(sel)];

const fieldIds = [
  'entryId','date','dailySummary','tomorrowOne',
  'mood','stress','motivation','focus','mentalNote',
  'sleepHours','sleepQuality','fatigue','pain','bodyWeight','activityLevel','physicalNote',
  'didClimb','climbPlace','sessionHours','maxGrade','sendCount','tryQuality','intensity','climbNote',
  'spending','income','cashBalance','expeditionSavings','buyUrge','spendingSatisfaction','spendingCategory','financeNote',
  'photoAction','skillAction','creativeNote'
];

const rangeIds = ['mood','stress','motivation','focus','sleepQuality','fatigue','pain','tryQuality','intensity','buyUrge','spendingSatisfaction'];
const rangeOut = {
  mood: 'moodOut', stress: 'stressOut', motivation: 'motivationOut', focus: 'focusOut', sleepQuality: 'sleepQualityOut',
  fatigue: 'fatigueOut', pain: 'painOut', tryQuality: 'tryQualityOut', intensity: 'intensityOut', buyUrge: 'buyUrgeOut',
  spendingSatisfaction: 'spendingSatisfactionOut'
};

const todayISO = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0,10);
};

const formatDate = (iso) => {
  if (!iso) return '--';
  const d = new Date(`${iso}T00:00:00`);
  return new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' }).format(d);
};

const yen = (n) => Number(n || 0).toLocaleString('ja-JP');
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const avg = (arr) => arr.length ? arr.reduce((a,b)=>a+b,0)/arr.length : null;
const round1 = (n) => n === null || Number.isNaN(n) ? '--' : (Math.round(n * 10) / 10).toFixed(1);
const asNum = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

function loadEntries() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
}
function saveEntries(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}
function loadSettings() {
  const defaults = { targetExpedition: 450000, dailyBudget: 1500, targetSleep: 7.5, targetWeight: 64.5 };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return defaults; }
}
function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function computeScores(entry) {
  const mood = asNum(entry.mood, 5);
  const stress = asNum(entry.stress, 5);
  const motivation = asNum(entry.motivation, 5);
  const focus = asNum(entry.focus, 5);
  const sleepQ = asNum(entry.sleepQuality, 5);
  const fatigue = asNum(entry.fatigue, 5);
  const pain = asNum(entry.pain, 0);
  const buyUrge = asNum(entry.buyUrge, 0);
  const satisfaction = asNum(entry.spendingSatisfaction, 7);
  const spending = asNum(entry.spending, 0);
  const income = asNum(entry.income, 0);
  const dailyBudget = asNum(loadSettings().dailyBudget, 1500);
  const sleepHours = entry.sleepHours === '' || entry.sleepHours === undefined ? 7 : asNum(entry.sleepHours, 7);
  const sleepScore = clamp(10 - Math.abs(asNum(loadSettings().targetSleep, 7.5) - sleepHours) * 1.5, 1, 10);
  const mental = clamp((mood + motivation + focus + (11 - stress)) / 4, 1, 10);
  const physical = clamp((sleepScore + sleepQ + (11 - fatigue) + (11 - pain)) / 4, 1, 10);
  const budgetScore = dailyBudget > 0 ? clamp(10 - Math.max(0, spending - dailyBudget) / Math.max(500, dailyBudget) * 4, 1, 10) : 7;
  const finance = clamp((budgetScore + satisfaction + (10 - buyUrge) + (income > 0 ? 8 : 6)) / 4, 1, 10);
  const climb = entry.didClimb ? clamp((asNum(entry.tryQuality, 7) + asNum(entry.intensity, 7) + (11 - fatigue) + (11 - pain)) / 4, 1, 10) : null;
  const overallParts = [mental, physical, finance];
  if (climb !== null) overallParts.push(climb);
  return { mental, physical, finance, climb, overall: avg(overallParts) };
}

function collectForm() {
  const entry = {};
  fieldIds.forEach((id) => {
    const el = $(id);
    if (!el) return;
    if (el.type === 'checkbox') entry[id] = el.checked;
    else entry[id] = el.value;
  });
  entry.id = entry.entryId || crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  delete entry.entryId;
  entry.updatedAt = new Date().toISOString();
  entry.scores = computeScores(entry);
  return entry;
}

function fillForm(entry) {
  fieldIds.forEach((id) => {
    const el = $(id);
    if (!el) return;
    const key = id === 'entryId' ? 'id' : id;
    if (el.type === 'checkbox') el.checked = Boolean(entry[key]);
    else if (entry[key] !== undefined) el.value = entry[key];
  });
  toggleClimbFields();
  updateLiveOutputs();
  switchView('log');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function clearForm(keepDate = true) {
  $('dailyForm').reset();
  $('entryId').value = '';
  if (keepDate) $('date').value = todayISO();
  toggleClimbFields();
  updateLiveOutputs();
}

function upsertEntry(entry) {
  const entries = loadEntries();
  const existingIndex = entries.findIndex(e => e.id === entry.id || e.date === entry.date);
  if (existingIndex >= 0) entries[existingIndex] = { ...entries[existingIndex], ...entry };
  else entries.push(entry);
  entries.sort((a,b) => b.date.localeCompare(a.date));
  saveEntries(entries);
  return entries;
}

function updateLiveOutputs() {
  rangeIds.forEach(id => {
    const el = $(id), out = $(rangeOut[id]);
    if (el && out) out.textContent = el.value;
  });
  const entry = collectForm();
  const s = computeScores(entry);
  $('mentalScoreLive').textContent = `${round1(s.mental)}/10`;
  $('physicalScoreLive').textContent = `${round1(s.physical)}/10`;
  $('financeScoreLive').textContent = `${round1(s.finance)}/10`;
  $('climbScoreLive').textContent = s.climb === null ? '未実施' : `${round1(s.climb)}/10`;
  setOverall(s.overall);
}

function setOverall(score) {
  $('overallScore').textContent = score ? round1(score) : '--';
  document.querySelector('.score-ring')?.style.setProperty('--score', String(score || 0));
}

function toggleClimbFields() {
  $('climbFields').classList.toggle('hidden', !$('didClimb').checked);
}

function switchView(view) {
  qsa('.tab').forEach(btn => btn.classList.toggle('active', btn.dataset.view === view));
  qsa('.view').forEach(el => el.classList.remove('active'));
  $(`view-${view}`).classList.add('active');
  if (view === 'dashboard') renderDashboard();
  if (view === 'history') renderHistory();
}

function renderDashboard() {
  const entries = loadEntries().sort((a,b)=>a.date.localeCompare(b.date));
  const last7 = entries.slice(-7);
  if (!entries.length) {
    setOverall(null);
    $('dashMental').textContent = '--';
    $('dashPhysical').textContent = '--';
    $('dashFinance').textContent = '--';
    $('dailyAnalysis').textContent = 'まだログがありません。まずは今日の入力を保存してください。';
    $('weeklyReview').textContent = '7日分に近づくほど精度が上がります。';
    $('chatPrompt').value = buildChatPrompt([]);
    drawTrend([]);
    return;
  }
  last7.forEach(e => e.scores = e.scores || computeScores(e));
  $('dashMental').textContent = round1(avg(last7.map(e=>e.scores.mental)));
  $('dashPhysical').textContent = round1(avg(last7.map(e=>e.scores.physical)));
  $('dashFinance').textContent = round1(avg(last7.map(e=>e.scores.finance)));
  const latest = entries[entries.length - 1];
  setOverall((latest.scores || computeScores(latest)).overall);
  $('dailyAnalysis').innerHTML = buildDailyAnalysis(latest);
  $('weeklyReview').innerHTML = buildWeeklyReview(entries);
  $('chatPrompt').value = buildChatPrompt(last7);
  drawTrend(last7);
}

function buildDailyAnalysis(entry) {
  const s = entry.scores || computeScores(entry);
  const warnings = [];
  const actions = [];
  const positives = [];
  const settings = loadSettings();
  if (s.mental >= 7) positives.push('気分・集中・モチベーションは比較的よく、行動に移しやすい日です。');
  if (s.physical >= 7) positives.push('身体状態は良好寄りです。疲労を増やしすぎなければ強度を出せます。');
  if (s.finance >= 7) positives.push('支出管理は崩れていません。遠征資金を守る流れです。');
  if (asNum(entry.fatigue,0) >= 8) warnings.push('疲労が高いです。明日は限界トライより、軽め・短時間・回復優先が安全です。');
  if (asNum(entry.pain,0) >= 4) warnings.push('痛み・違和感が出ています。指・肘・肩の状態を分けてメモし、悪化する保持やロックを避けてください。');
  if (asNum(entry.sleepHours, settings.targetSleep) < settings.targetSleep - 1) warnings.push('睡眠が目標より短めです。翌日の判断力・回復・買い物衝動に影響する可能性があります。');
  if (asNum(entry.spending,0) > asNum(settings.dailyBudget,1500)) warnings.push(`今日の支出は目安の${yen(settings.dailyBudget)}円を超えています。満足度が低い支出なら次回からルール化しましょう。`);
  if (asNum(entry.buyUrge,0) >= 7) warnings.push('買い物衝動が高めです。24時間保留ルールを入れる価値があります。');
  if (entry.didClimb && asNum(entry.tryQuality,0) >= 7) positives.push('登りのトライ品質は高めです。気づきを次回の1トライ目に接続してください。');
  if (!entry.didClimb && entry.activityLevel === 'rest') actions.push('明日は20〜40分の散歩か軽い可動域作りで、レストの質を上げる。');
  if (entry.didClimb) actions.push('次回の最初に、今日の気づきを1つだけ検証する。トライ数より再現性を優先。');
  if (asNum(entry.spending,0) === 0) actions.push('0円デーを維持できています。小さく勝ちとして記録。');
  if (entry.photoAction !== 'none') actions.push('写真活動は「撮る/選ぶ/出す」のどれに効いたかを明日も一言で残す。');
  if (!actions.length) actions.push(entry.tomorrowOne || '明日は「睡眠・支出・身体メモ」の3つだけ崩さない。');
  return `
    <ul>
      <li><strong>総合：</strong>${round1(s.overall)}/10。Mental ${round1(s.mental)} / Physical ${round1(s.physical)} / Finance ${round1(s.finance)}${s.climb ? ` / Climb ${round1(s.climb)}` : ''}</li>
      <li><strong>良い流れ：</strong>${positives.length ? positives.join(' ') : 'ログを残せたこと自体が勝ち。まずは継続データを作る段階です。'}</li>
      <li><strong>注意点：</strong>${warnings.length ? warnings.join(' ') : '大きな警戒サインは少なめです。油断せず睡眠と支出だけ固定してください。'}</li>
      <li><strong>明日の一手：</strong>${actions[0]}</li>
    </ul>`;
}

function buildWeeklyReview(entries) {
  const sorted = [...entries].sort((a,b)=>a.date.localeCompare(b.date));
  const last7 = sorted.slice(-7).map(e => ({ ...e, scores: e.scores || computeScores(e) }));
  const prev7 = sorted.slice(-14, -7).map(e => ({ ...e, scores: e.scores || computeScores(e) }));
  if (!last7.length) return 'まだログがありません。';
  const m = avg(last7.map(e=>e.scores.mental));
  const p = avg(last7.map(e=>e.scores.physical));
  const f = avg(last7.map(e=>e.scores.finance));
  const fatigueAvg = avg(last7.map(e=>asNum(e.fatigue, 0)));
  const spendingSum = last7.reduce((sum,e)=>sum+asNum(e.spending,0),0);
  const climbDays = last7.filter(e=>e.didClimb).length;
  const zeroDays = last7.filter(e=>asNum(e.spending,0)===0).length;
  const prevOverall = prev7.length ? avg(prev7.map(e=>e.scores.overall)) : null;
  const currentOverall = avg(last7.map(e=>e.scores.overall));
  const trend = prevOverall === null ? '比較対象の前週データはまだありません。' : currentOverall >= prevOverall ? `前週比で総合状態は+${round1(currentOverall - prevOverall)}改善。` : `前週比で総合状態は${round1(currentOverall - prevOverall)}低下。`;
  const risk = [];
  if (fatigueAvg >= 7) risk.push('疲労平均が高く、登り込みやMAXトライを詰めると回復負債になりやすい。');
  if (climbDays >= 4) risk.push('登攀日数が多いので、皮膚・肘・睡眠のどれかが落ちたら強度を下げる。');
  if (spendingSum > asNum(loadSettings().dailyBudget,1500) * 7) risk.push('週間支出が目安を超過。遠征資金との接続を毎週確認。');
  const keep = [];
  if (zeroDays >= 2) keep.push(`${zeroDays}日分の0円デー`);
  if (climbDays > 0) keep.push(`${climbDays}日のクライミングログ`);
  if (last7.some(e=>e.photoAction !== 'none')) keep.push('写真活動の記録');
  return `
    <ul>
      <li><strong>7日平均：</strong>Mental ${round1(m)} / Physical ${round1(p)} / Finance ${round1(f)}。${trend}</li>
      <li><strong>実績：</strong>登攀${climbDays}日、週間支出${yen(spendingSum)}円、0円デー${zeroDays}日。</li>
      <li><strong>維持すること：</strong>${keep.length ? keep.join('、') : '毎日1行だけでも保存すること'}。</li>
      <li><strong>リスク：</strong>${risk.length ? risk.join(' ') : '大きな蓄積リスクはまだ見えにくいです。最低7日分までログを増やしてください。'}</li>
      <li><strong>来週の方針：</strong>睡眠・疲労・支出の3つを崩さず、登りは「強度の日」と「品質の日」を分ける。</li>
    </ul>`;
}

function buildChatPrompt(entries) {
  if (!entries.length) return 'ログがありません。まずは入力を保存してください。';
  const compact = entries.map(e => ({
    date: e.date,
    summary: e.dailySummary,
    tomorrowOne: e.tomorrowOne,
    scores: e.scores || computeScores(e),
    mental: { mood: e.mood, stress: e.stress, motivation: e.motivation, focus: e.focus, note: e.mentalNote },
    physical: { sleepHours: e.sleepHours, sleepQuality: e.sleepQuality, fatigue: e.fatigue, pain: e.pain, weight: e.bodyWeight, activity: e.activityLevel, note: e.physicalNote },
    climbing: { didClimb: e.didClimb, place: e.climbPlace, hours: e.sessionHours, maxGrade: e.maxGrade, sends: e.sendCount, tryQuality: e.tryQuality, intensity: e.intensity, note: e.climbNote },
    finance: { spending: e.spending, income: e.income, cashBalance: e.cashBalance, expeditionSavings: e.expeditionSavings, buyUrge: e.buyUrge, satisfaction: e.spendingSatisfaction, category: e.spendingCategory, note: e.financeNote },
    creative: { photoAction: e.photoAction, skillAction: e.skillAction, note: e.creativeNote }
  }));
  return `以下は僕の直近ライフログです。目的は、メンタル・フィジカル・ファイナンス・クライミング・写真/仕事を統合して、翌日の具体行動に落とすことです。\n\n分析してほしい形式：\nA. 良い流れ\nB. 伸びている能力・習慣\nC. 足りない能力・崩れやすい要因\nD. 明日やる具体行動3つ\nE. やりすぎ/浪費/怪我リスク\nF. ロックランズ・ビショップ・V12以上に繋がる示唆\n\nログJSON:\n${JSON.stringify(compact, null, 2)}`;
}

function drawTrend(entries) {
  const canvas = $('trendChart');
  const ctx = canvas.getContext('2d');
  const ratio = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 700;
  const cssH = 320;
  canvas.width = Math.round(cssW * ratio);
  canvas.height = Math.round(cssH * ratio);
  ctx.scale(ratio, ratio);
  ctx.clearRect(0,0,cssW,cssH);
  ctx.fillStyle = 'rgba(255,255,255,.03)';
  ctx.fillRect(0,0,cssW,cssH);
  const pad = 34;
  ctx.strokeStyle = 'rgba(255,255,255,.10)';
  ctx.lineWidth = 1;
  for (let i=0; i<=5; i++) {
    const y = pad + (cssH - pad*2) * i / 5;
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(cssW-pad, y); ctx.stroke();
  }
  if (!entries.length) {
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '14px system-ui'; ctx.fillText('ログ保存後にグラフが表示されます', pad, cssH/2); return;
  }
  const sorted = [...entries].sort((a,b)=>a.date.localeCompare(b.date));
  const x = (i) => sorted.length === 1 ? cssW/2 : pad + (cssW - pad*2) * i / (sorted.length - 1);
  const y10 = (v) => cssH - pad - (cssH - pad*2) * clamp(v,0,10) / 10;
  const maxSpend = Math.max(1, ...sorted.map(e=>asNum(e.spending,0)));
  const drawLine = (vals, width = 3, dash = []) => {
    ctx.setLineDash(dash);
    ctx.lineWidth = width;
    ctx.beginPath();
    vals.forEach((v,i)=>{ const px=x(i), py=y10(v); if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py); });
    ctx.stroke();
    ctx.setLineDash([]);
    vals.forEach((v,i)=>{ const px=x(i), py=y10(v); ctx.beginPath(); ctx.arc(px,py,3,0,Math.PI*2); ctx.fill(); });
  };
  ctx.strokeStyle = '#84cc16'; ctx.fillStyle = '#84cc16'; drawLine(sorted.map(e => (e.scores || computeScores(e)).overall));
  ctx.strokeStyle = '#38bdf8'; ctx.fillStyle = '#38bdf8'; drawLine(sorted.map(e => asNum(e.fatigue,0)), 2, [4,4]);
  ctx.strokeStyle = '#fbbf24'; ctx.fillStyle = '#fbbf24'; drawLine(sorted.map(e => asNum(e.spending,0) / maxSpend * 10), 2, [2,5]);
  ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.font = '11px system-ui';
  sorted.forEach((e,i)=> ctx.fillText(formatDate(e.date).replace('曜日',''), x(i)-14, cssH-10));
}

function renderHistory() {
  const query = $('historySearch').value.trim().toLowerCase();
  const entries = loadEntries().filter(e => !query || JSON.stringify(e).toLowerCase().includes(query));
  const list = $('historyList');
  list.innerHTML = '';
  if (!entries.length) {
    list.innerHTML = '<p class="muted">該当するログがありません。</p>';
    return;
  }
  entries.forEach(entry => {
    const s = entry.scores || computeScores(entry);
    const item = document.createElement('div');
    item.className = 'history-item';
    item.innerHTML = `
      <div class="history-top">
        <div><div class="history-date">${formatDate(entry.date)}</div><div class="history-meta">${escapeHtml(entry.dailySummary || '総括なし')}</div></div>
        <div class="history-score">${round1(s.overall)}</div>
      </div>
      <div class="history-meta">睡眠 ${entry.sleepHours || '-'}h / 疲労 ${entry.fatigue || '-'} / 支出 ${yen(entry.spending)}円 / ${entry.didClimb ? `登攀 ${escapeHtml(entry.maxGrade || '')}` : '登攀なし'}</div>
      <div class="history-actions">
        <button class="ghost" data-action="edit" data-id="${entry.id}">編集</button>
        <button class="ghost danger" data-action="delete" data-id="${entry.id}">削除</button>
      </div>`;
    list.appendChild(item);
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function entriesToCsv(entries) {
  const columns = ['date','dailySummary','tomorrowOne','mood','stress','motivation','focus','sleepHours','sleepQuality','fatigue','pain','bodyWeight','activityLevel','didClimb','climbPlace','sessionHours','maxGrade','sendCount','tryQuality','intensity','spending','income','cashBalance','expeditionSavings','buyUrge','spendingSatisfaction','spendingCategory','photoAction','skillAction','mentalNote','physicalNote','climbNote','financeNote','creativeNote','overall','mentalScore','physicalScore','financeScore','climbScore'];
  const rows = entries.map(e => {
    const s = e.scores || computeScores(e);
    const row = { ...e, overall: round1(s.overall), mentalScore: round1(s.mental), physicalScore: round1(s.physical), financeScore: round1(s.finance), climbScore: s.climb ? round1(s.climb) : '' };
    return columns.map(c => `"${String(row[c] ?? '').replace(/"/g,'""')}"`).join(',');
  });
  return [columns.join(','), ...rows].join('\n');
}

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2400);
}

function initSettingsForm() {
  const s = loadSettings();
  ['targetExpedition','dailyBudget','targetSleep','targetWeight'].forEach(id => $(id).value = s[id]);
}

function setupEvents() {
  qsa('.tab').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  rangeIds.forEach(id => $(id)?.addEventListener('input', updateLiveOutputs));
  ['sleepHours','fatigue','pain','spending','income','didClimb','tryQuality','intensity','sleepQuality','buyUrge','spendingSatisfaction'].forEach(id => $(id)?.addEventListener('input', updateLiveOutputs));
  $('didClimb').addEventListener('change', () => { toggleClimbFields(); updateLiveOutputs(); });
  $('loadTodayBtn').addEventListener('click', () => {
    const found = loadEntries().find(e => e.date === todayISO());
    if (found) { fillForm(found); showToast('今日のログを読み込みました'); }
    else { clearForm(true); showToast('今日の新規入力を開始します'); }
  });
  $('clearFormBtn').addEventListener('click', () => { clearForm(true); showToast('入力をクリアしました'); });
  $('dailyForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const entry = collectForm();
    upsertEntry(entry);
    fillForm(entry);
    renderDashboard();
    renderHistory();
    showToast('保存しました');
  });
  $('refreshAnalysisBtn').addEventListener('click', renderDashboard);
  $('copyPromptBtn').addEventListener('click', async () => {
    const text = $('chatPrompt').value;
    try { await navigator.clipboard.writeText(text); showToast('プロンプトをコピーしました'); }
    catch { $('chatPrompt').select(); showToast('選択した本文をコピーしてください'); }
  });
  $('historySearch').addEventListener('input', renderHistory);
  $('historyList').addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-action]');
    if (!btn) return;
    const entries = loadEntries();
    const entry = entries.find(e => e.id === btn.dataset.id);
    if (btn.dataset.action === 'edit' && entry) fillForm(entry);
    if (btn.dataset.action === 'delete' && entry) {
      if (confirm(`${entry.date}のログを削除しますか？`)) {
        saveEntries(entries.filter(e => e.id !== entry.id));
        renderHistory(); renderDashboard(); showToast('削除しました');
      }
    }
  });
  $('exportJsonBtn').addEventListener('click', () => {
    const payload = { exportedAt: new Date().toISOString(), settings: loadSettings(), entries: loadEntries() };
    download(`life-os-backup-${todayISO()}.json`, JSON.stringify(payload, null, 2), 'application/json');
  });
  $('exportCsvBtn').addEventListener('click', () => download(`life-os-logs-${todayISO()}.csv`, entriesToCsv(loadEntries()), 'text/csv;charset=utf-8'));
  $('importJsonInput').addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const importedEntries = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(importedEntries)) throw new Error('entries not found');
      if (parsed.settings) saveSettings({ ...loadSettings(), ...parsed.settings });
      saveEntries(importedEntries.map(e => ({ ...e, scores: computeScores(e) })).sort((a,b)=>b.date.localeCompare(a.date)));
      initSettingsForm(); renderDashboard(); renderHistory(); showToast('読み込みました');
    } catch (err) { showToast('JSONを読み込めませんでした'); }
  });
  $('deleteAllBtn').addEventListener('click', () => {
    if (confirm('全ログを削除します。バックアップ済みですか？')) {
      localStorage.removeItem(STORAGE_KEY); renderDashboard(); renderHistory(); clearForm(true); showToast('全削除しました');
    }
  });
  $('saveSettingsBtn').addEventListener('click', () => {
    const next = {
      targetExpedition: asNum($('targetExpedition').value, 450000),
      dailyBudget: asNum($('dailyBudget').value, 1500),
      targetSleep: asNum($('targetSleep').value, 7.5),
      targetWeight: asNum($('targetWeight').value, 64.5),
    };
    saveSettings(next);
    updateLiveOutputs(); renderDashboard(); showToast('目標を保存しました');
  });
}

function boot() {
  $('todayPill').textContent = formatDate(todayISO());
  $('date').value = todayISO();
  initSettingsForm();
  const todayEntry = loadEntries().find(e => e.date === todayISO());
  if (todayEntry) fillForm(todayEntry);
  rangeIds.forEach(id => { if ($(id) && $(rangeOut[id])) $(rangeOut[id]).textContent = $(id).value; });
  setupEvents();
  toggleClimbFields();
  updateLiveOutputs();
  renderDashboard();
  renderHistory();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot();
