// Dashboard logic: reads bb_transactions from localStorage, updates cards, lists and charts

// Backend base URL used for local development. Keep a single top-level declaration so
// other functions in this file can reuse it without accidental redeclaration.
const API_BASE = 'http://127.0.0.1:5000';

function loadTransactions() {
  try {
    const raw = localStorage.getItem('bb_transactions') || '[]';
    return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse transactions', e);
    return [];
  }
}

function saveTransactions(tx) {
  localStorage.setItem('bb_transactions', JSON.stringify(tx));
}

// small toast helper for dashboard
function showToast(msg, timeout=900){
  try{
    let el = document.getElementById('bb-toast');
    if(!el){ el = document.createElement('div'); el.id = 'bb-toast'; document.body.appendChild(el); el.style.position='fixed'; el.style.left='50%'; el.style.transform='translateX(-50%)'; el.style.bottom='24px'; el.style.padding='10px 14px'; el.style.borderRadius='8px'; el.style.background='rgba(17,24,39,0.95)'; el.style.color='#fff'; el.style.zIndex=99999; el.style.boxShadow='0 6px 20px rgba(2,6,23,0.2)'; }
    el.textContent = msg; el.style.opacity = '1';
    setTimeout(()=>{ try{ el.style.transition='opacity 300ms'; el.style.opacity='0'; }catch(e){} }, timeout);
  }catch(e){ }
}

function currentUser(){ try{ return JSON.parse(localStorage.getItem('bb_current')||'null') }catch(e){ return null } }

function filterTransactionsForCurrent(arr){
  const cur = currentUser();
  // normalize the stored email (trim + lowercase) — guard against missing/empty values
  const email = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
  if(!email) {
    // no logged in user -> return only orphan transactions (no owner) so demo mode shows the global demo data
    return (arr||[]).filter(t => !t.owner);
  }
  // only include transactions that belong to this user (compare normalized owner)
  return (arr||[]).filter(t => {
    const o = t && t.owner ? String(t.owner).trim().toLowerCase() : null;
    return o === email;
  });
}

function formatRupee(n) {
  return '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

let transactions = [];

async function fetchServerTransactions(){
  const token = localStorage.getItem('bb_token');
  if(!token) return null;
  // try same-origin first, but static dev servers often return HTML/405 for /api; if that happens
  // retry the backend at 127.0.0.1:5000. Return null on any failure to let the caller fall back to localStorage.
  const tryFetch = async (url) => {
    try{
      const res = await fetch(url, { headers: { 'Authorization':'Bearer '+token } });
      const ct = (res.headers && res.headers.get) ? (res.headers.get('content-type')||'') : '';
      if(!res.ok) return { ok:false, status: res.status, body: await res.text().catch(()=>''), contentType: ct };
      if(!ct.includes('application/json')) return { ok:false, status: res.status, body: await res.text().catch(()=>''), contentType: ct };
      const data = await res.json();
      return { ok:true, data };
    }catch(e){ return { ok:false, status:0, body: String(e), contentType: '' }; }
  };

  try{
    // call the backend directly to avoid the static dev server intercepting /api paths
    let r = await tryFetch(API_BASE + '/api/transactions');
    if(!r.ok){
      console.warn('fetchServerTransactions: backend 127.0.0.1:5000 failed', r.status, r.contentType, r.body && String(r.body).slice(0,200));
      return null;
    }
    return (r.data||[]).map(d=>({ id:d._id, type:d.type, category:d.category, amount:d.amount, date:d.date, description:d.description }));
  }catch(e){ console.error('fetchServerTransactions error', e); return null; }
}

// initialize transactions from server if logged in, otherwise from localStorage
(async ()=>{
  const serverData = await fetchServerTransactions();
  if(serverData){ transactions = serverData; }
  else { transactions = loadTransactions(); }
  // scope local transactions to the current user (server data is already user-scoped)
  transactions = filterTransactionsForCurrent(transactions);
  refreshAll();
})();

// DOM refs
const cardIncome = document.getElementById('card-income');
const cardExpense = document.getElementById('card-expense');
const cardNet = document.getElementById('card-net');
const txList = document.getElementById('tx-list-dashboard');
const openAdd = document.getElementById('open-add');
const modal = document.getElementById('modal');
const addForm = document.getElementById('add-form');
const cancelBtn = document.getElementById('cancel');
const genReport = document.getElementById('gen-report');

let pieChart = null;
let barChart = null;

function computeTotals(txListData) {
  let income = 0, expense = 0;
  for (const t of txListData) {
    const amt = Number(t.amount) || 0;
    if (t.type === 'Income') income += amt;
    else expense += amt;
  }
  return { income, expense, net: income - expense };
}

function renderCards() {
  const { income, expense, net } = computeTotals(transactions);
  cardIncome.textContent = formatRupee(income);
  cardExpense.textContent = formatRupee(expense);
  cardNet.textContent = formatRupee(net);
}

function renderList() {
  txList.innerHTML = '';
  const recent = transactions.slice().reverse();
  for (const t of recent) {
    const li = document.createElement('li');
    li.className = 'tx-item';
    li.innerHTML = `<div class="left"><div class="tx-cat">${escapeHtml(t.category || '')}</div>
                    <div class="tx-desc">${escapeHtml(t.description || '')}</div></div>
                    <div class="right ${t.type === 'Income' ? 'income' : 'expense'}">${formatRupee(t.amount)}</div>`;
    txList.appendChild(li);
  }
}

function escapeHtml(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function buildCategoryData() {
  const map = new Map();
  for (const t of transactions) {
    const cat = t.category || 'Other';
    const amt = Number(t.amount) || 0;
    if (t.type === 'Expense') {
      map.set(cat, (map.get(cat) || 0) + amt);
    }
  }
  const labels = Array.from(map.keys());
  const data = labels.map(l => map.get(l));
  return { labels, data };
}

function buildMonthlyData() {
  // last 6 months labels
  const now = new Date();
  const months = [];
  for (let i=5;i>=0;i--) {
    const d = new Date(now.getFullYear(), now.getMonth()-i, 1);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()+1}`, label: d.toLocaleString('default', { month: 'short' }) });
  }
  const incomeMap = new Map();
  const expenseMap = new Map();
  for (const m of months) { incomeMap.set(m.key,0); expenseMap.set(m.key,0); }
  for (const t of transactions) {
    const d = new Date(t.date);
    if (isNaN(d)) continue;
    const key = `${d.getFullYear()}-${d.getMonth()+1}`;
    const amt = Number(t.amount) || 0;
    if (!incomeMap.has(key)) continue; // outside range
    if (t.type === 'Income') incomeMap.set(key, incomeMap.get(key)+amt);
    else expenseMap.set(key, expenseMap.get(key)+amt);
  }
  return {
    labels: months.map(m => m.label),
    income: months.map(m => incomeMap.get(m.key)),
    expense: months.map(m => expenseMap.get(m.key)),
  };
}

function renderCharts() {
  const cat = buildCategoryData();
  const ctxPie = document.getElementById('pieChart').getContext('2d');
  try{
    if (pieChart) pieChart.destroy();
    // If no expense categories, show a placeholder slice so the chart remains visible
    const labels = (cat.labels && cat.labels.length>0) ? cat.labels : ['No expenses'];
    const data = (cat.data && cat.data.length>0) ? cat.data : [1];
    const bg = (cat.data && cat.data.length>0) ? generateColors(cat.data.length) : ['#e5e7eb'];
      pieChart = new Chart(ctxPie, {
        type: 'pie',
        data: {
          labels: labels,
          datasets: [{ data: data, backgroundColor: bg }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 0 },
          plugins: { legend: { position: 'bottom' } }
        }
      });
  }catch(e){
    console.error('Failed to render pie chart', e);
    // fallback: draw a simple message into the canvas area
    try{
      const cvs = document.getElementById('pieChart');
      const c = cvs.getContext('2d');
      c.clearRect(0,0,cvs.width,cvs.height);
      c.fillStyle = '#6b7280';
      c.font = '16px Arial';
      c.fillText('No expense data', 10, 20);
    }catch(e2){ /* ignore */ }
  }

  const mon = buildMonthlyData();
  const ctxBar = document.getElementById('barChart').getContext('2d');
  if (barChart) barChart.destroy();
    barChart = new Chart(ctxBar, {
      type: 'bar',
      data: {
        labels: mon.labels,
        datasets: [
          { label: 'Income', data: mon.income, backgroundColor: 'rgba(16,185,129,0.8)' },
          { label: 'Expense', data: mon.expense, backgroundColor: 'rgba(239,68,68,0.8)' }
        ]
      },
      options: {
        responsive: true,
        animation: { duration: 0 },
        scales: { y: { beginAtZero: true } }
      }
    });
}

function generateColors(n){
  const palette = ['#60A5FA','#FB7185','#F59E0B','#34D399','#A78BFA','#F97316','#60A5FA','#F472B6'];
  const out = [];
  for (let i=0;i<n;i++) out.push(palette[i % palette.length]);
  return out;
}

function refreshAll(){
  renderCards();
  renderList();
  renderCharts();
}

// initial render
refreshAll();

openAdd.addEventListener('click', ()=>{ modal.style.display='flex'; document.getElementById('date').value = new Date().toISOString().slice(0,10); });
cancelBtn.addEventListener('click', ()=>{ modal.style.display='none'; addForm.reset(); });

addForm.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const payload = {
    type: document.getElementById('type').value,
    category: document.getElementById('category').value,
    amount: Number(document.getElementById('amount').value),
    date: document.getElementById('date').value,
    description: document.getElementById('description').value
  };
  const token = localStorage.getItem('bb_token');
  if(token){
    // try same-origin POST; if that fails try backend on :5000; on any non-OK or error, fallback to local save to avoid data loss
    try{
      const res = await fetch(API_BASE + '/api/transactions', { method:'POST', headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer '+token }, body: JSON.stringify(payload) });
      if(res.ok){
        const created = await res.json();
  // attach normalized owner (email) so local scoping/filtering shows this transaction for the current user
  const cur = currentUser();
  const owner = cur && cur.email ? String(cur.email).trim().toLowerCase() : (created.owner || null);
  transactions.unshift({ id: created._id, type: created.type, category: created.category, amount: created.amount, date: created.date, description: created.description, owner });
  // persist server-created transaction to localStorage so charts and other tabs see it
  try{ saveTransactions(transactions); }catch(e){ console.warn('Failed to persist transactions after server create', e); }
        try{ const bc = new BroadcastChannel('bb_channel'); bc.postMessage({type:'transactions-updated'}); bc.close(); }catch(e){}
        try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
        showToast('Saved to server');
      } else {
        // same-origin failed; try backend directly then fallback
        try{
          const alt = await fetch('http://127.0.0.1:5000/api/transactions', { method:'POST', headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer '+token }, body: JSON.stringify(payload) });
          if(alt.ok){ const created = await alt.json(); const cur2 = currentUser(); const owner2 = cur2 && cur2.email ? String(cur2.email).trim().toLowerCase() : (created.owner || null); transactions.unshift({ id: created._id, type: created.type, category: created.category, amount: created.amount, date: created.date, description: created.description, owner: owner2 }); try{ saveTransactions(transactions); }catch(e){ console.warn('Failed to persist transactions after alt server create', e); } try{ const bc = new BroadcastChannel('bb_channel'); bc.postMessage({type:'transactions-updated'}); bc.close(); }catch(e){} try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
          } else {
            // backend rejected the request -> fallback to local
            let altBody = {};
            try{ altBody = await alt.json(); }catch(e){ altBody = { message: await alt.text().catch(()=>'' ) }; }
            console.warn('Alt server rejected transaction, falling back to local save', alt.status, altBody);
            const cur = currentUser();
            const owner = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
            const t = { id: Date.now(), ...payload, owner };
            transactions.push(t);
            saveTransactions(transactions);
            try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
          }
        }catch(altErr){
          console.warn('Alt /api/transactions failed, saving locally', altErr);
          const cur = currentUser();
          const owner = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
          const t = { id: Date.now(), ...payload, owner };
          transactions.push(t);
          saveTransactions(transactions);
          try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
        }
      }
    }catch(e){
      console.warn('Server request failed, saving locally', e);
      // fallback to local
      const cur = currentUser();
      const owner = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
      const t = { id: Date.now(), ...payload, owner };
      transactions.push(t);
      saveTransactions(transactions);
      try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
    }
  } else {
    // fallback to local: attach owner so local data is scoped per user
  const cur = currentUser();
  const owner = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
    const t = { id: Date.now(), ...payload, owner };
    transactions.push(t);
    saveTransactions(transactions);
  }
  modal.style.display='none';
  addForm.reset();
  refreshAll();
});

// broadcast update so other open pages (like insights.html) can react immediately
try{
  const bcNotify = () => {
    try{
      const bc = new BroadcastChannel('bb_channel');
      bc.postMessage({ type: 'transactions-updated' });
      bc.close();
    }catch(e){ /* ignore */ }
    try{
      // also write a small ticking key to trigger storage events in other tabs
      localStorage.setItem('bb_transactions_update_ts', String(Date.now()));
    }catch(e){ }
  };
  // call it after transaction changes
  const origPush = Array.prototype.push;
  // call notify immediately after add (we already call saveTransactions above)
  // so just call notify here as well (keeps it simple)
  bcNotify();
}catch(e){ /* no-op */ }

// Listen for cross-tab updates (storage events and BroadcastChannel) and reload transactions when they change
function reloadTransactionsFromStorage(){
  try{
    const raw = loadTransactions();
    transactions = filterTransactionsForCurrent(raw);
    refreshAll();
  }catch(e){ console.error('Failed to reload transactions from storage', e); }
}

// storage event (other tabs writing bb_transactions_update_ts)
window.addEventListener('storage', (ev)=>{
  if(ev.key === 'bb_transactions_update_ts') reloadTransactionsFromStorage();
});

// BroadcastChannel listener for same-tab immediate notifications
try{
  const bcListener = new BroadcastChannel('bb_channel');
  bcListener.onmessage = (ev)=>{ if(ev && ev.data && ev.data.type === 'transactions-updated') reloadTransactionsFromStorage(); };
}catch(e){ /* ignore if not supported */ }

// basic report generation: prepare CSV and trigger download
function generateCSVReport(){
  const headers = ['Date','Type','Category','Amount','Description'];
  const rows = transactions.map(t => [t.date, t.type, t.category, t.amount, t.description]);
  const csv = [headers.join(','), ...rows.map(r => r.map(c => '"'+String(c).replace(/"/g,'""')+'"').join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'budgetbuddy-report.csv';
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

genReport.addEventListener('click', generateCSVReport);

// Expose for console debugging
window.bb = { transactions, refreshAll, saveTransactions };

// Small debug toggle panel (click the Debug button to inspect localStorage and transaction scoping)
(function(){
  try{
    const dbgBtn = document.createElement('button');
    dbgBtn.textContent = 'Debug';
    dbgBtn.title = 'Toggle BudgetBuddy debug panel';
    dbgBtn.style.position = 'fixed'; dbgBtn.style.right = '12px'; dbgBtn.style.bottom = '12px'; dbgBtn.style.zIndex = 9999;
    dbgBtn.style.padding = '8px 10px'; dbgBtn.style.background = '#111827'; dbgBtn.style.color = '#fff'; dbgBtn.style.border = 'none'; dbgBtn.style.borderRadius = '8px'; dbgBtn.style.cursor = 'pointer';
    document.body.appendChild(dbgBtn);

    const panel = document.createElement('div');
    panel.id = 'bb-debug-panel';
    panel.style.position = 'fixed'; panel.style.right = '12px'; panel.style.bottom = '56px'; panel.style.zIndex = 9999;
    panel.style.width = '420px'; panel.style.maxHeight = '60vh'; panel.style.overflow = 'auto'; panel.style.background = 'rgba(255,255,255,0.98)'; panel.style.border = '1px solid rgba(0,0,0,0.06)'; panel.style.boxShadow = '0 10px 30px rgba(2,6,23,0.08)'; panel.style.padding = '12px'; panel.style.borderRadius = '8px'; panel.style.fontSize = '12px'; panel.style.fontFamily = 'monospace'; panel.hidden = true;
    document.body.appendChild(panel);

    function normEmail(v){ return v ? String(v).trim().toLowerCase() : null; }

    function renderDebug(){
      try{
        const cur = currentUser();
        const nemail = normEmail(cur && cur.email);
        const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]');
        const totalAll = raw.reduce((s,t)=>s+Number(t.amount||0),0);
        const ownerless = raw.filter(t=>!t.owner || !String(t.owner).trim());
        const ownerlessSum = ownerless.reduce((s,t)=>s+Number(t.amount||0),0);
        const scoped = filterTransactionsForCurrent(raw);
        const scopedTotal = scoped.reduce((s,t)=>s+Number(t.amount||0),0);
        const owners = Array.from(new Set(raw.map(t=> (t && t.owner) ? String(t.owner).trim().toLowerCase() : '(none)'))).slice(0,10);
        panel.innerHTML = `
<div style="margin-bottom:8px"><strong>bb_current</strong>: ${JSON.stringify(cur)}<br/><strong>normalized email</strong>: ${String(nemail)} </div>
<div style="margin-bottom:6px"><strong>All transactions</strong>: ${raw.length} — total: ${formatRupee(totalAll)}</div>
<div style="margin-bottom:6px"><strong>Ownerless</strong>: ${ownerless.length} — sum: ${formatRupee(ownerlessSum)} <button id="bb-clean-demo" style="margin-left:8px;padding:4px 8px;border-radius:6px;border:none;background:#ef4444;color:#fff;cursor:pointer">Clean demo</button></div>
<div style="margin-bottom:6px"><strong>Scoped (for current user)</strong>: ${scoped.length} — total: ${formatRupee(scopedTotal)}</div>
<div style="margin-bottom:8px"><strong>Owners (sample)</strong>: ${owners.join(', ')}</div>
<details style="white-space:pre-wrap"><summary>First 12 transactions (raw)</summary>${raw.slice(0,12).map(t=>JSON.stringify(t)).join('\n\n')}</details>
        `;
        // attach clean handler
        const cleanBtn = panel.querySelector('#bb-clean-demo');
        if(cleanBtn){
          cleanBtn.addEventListener('click', ()=>{
            try{
              const preserved = raw.filter(t => t.owner && String(t.owner).trim());
              localStorage.setItem('bb_transactions', JSON.stringify(preserved));
              // notify other tabs/pages
              try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
              location.reload();
            }catch(e){ alert('Failed to clean demo transactions: '+String(e)); }
          });
        }
      }catch(e){ panel.textContent = 'Debug render error: '+String(e); }
    }

    dbgBtn.addEventListener('click', ()=>{ panel.hidden = !panel.hidden; if(!panel.hidden) renderDebug(); });
    // refresh panel when transactions_update_ts changes (cross-tab updates)
    window.addEventListener('storage', (ev)=>{ if(ev.key === 'bb_transactions_update_ts'){ if(!panel.hidden) renderDebug(); } });
  }catch(e){ /* ignore debug UI failures */ }
})();

// If no expense categories exist display placeholder chart
if (transactions.filter(t => t.type === 'Expense').length === 0) {
  // show placeholder pie
}

// --- Insights preview integration: update small preview area on the dashboard ---
function updateInsightsPreview(){
  try{
    // If the dashboard preview elements were removed from the HTML (we earlier removed the small preview block),
    // avoid running the preview logic to prevent DOM null-reference errors.
    const expenseEl = document.getElementById('preview-expense');
    const incomeEl = document.getElementById('preview-income');
    const advEl = document.getElementById('preview-advice');
    if(!expenseEl && !incomeEl && !advEl) return; // nothing to update

    const now = new Date();
    const last30 = transactions.filter(t => {
      const d = new Date(t.date); if(isNaN(d)) return false;
      return (now - d) <= (1000*60*60*24*30);
    });
    const totalExpense30 = last30.filter(t=>t.type!=='Income').reduce((s,t)=>s+Number(t.amount||0),0);
    const totalIncome30 = last30.filter(t=>t.type==='Income').reduce((s,t)=>s+Number(t.amount||0),0);
    if(expenseEl) expenseEl.textContent = formatRupee(totalExpense30);
    if(incomeEl) incomeEl.textContent = formatRupee(totalIncome30);

    // compute a simple advice sentence using top expense category
    const catMap = new Map();
    for(const t of last30){ if(t.type!=='Income'){ const c = t.category||'Other'; catMap.set(c,(catMap.get(c)||0)+Number(t.amount||0)); } }
    const cats = Array.from(catMap.entries()).sort((a,b)=>b[1]-a[1]);
    let adviceText = 'No recent expense data to generate advice.';
    if(cats.length>0){
      const top = cats[0][0];
      // naive percentage change: compare this month to previous month for the top category
      function monthKey(d){ return `${d.getFullYear()}-${d.getMonth()+1}` }
      const cur = new Date(now.getFullYear(), now.getMonth(), 1);
      const prev = new Date(now.getFullYear(), now.getMonth()-1, 1);
      const curKey = monthKey(cur), prevKey = monthKey(prev);
      let curSum=0, prevSum=0;
      for(const t of transactions){ if(t.type==='Income') continue; const d = new Date(t.date); if(isNaN(d)) continue; const k = monthKey(d); if(k===curKey && (t.category||'Other')===top) curSum += Number(t.amount||0); if(k===prevKey && (t.category||'Other')===top) prevSum += Number(t.amount||0); }
      const pct = prevSum===0? (curSum>0?100:0) : Math.round((curSum - prevSum)/prevSum*100);
      // If there was no spending last month but some this month, keep advice concise for the small preview.
      if(prevSum===0 && curSum>0) adviceText = '';
      else if(pct>20) adviceText = `You spent ${Math.abs(pct)}% more on ${top} this month. Try meal prepping twice a week.`;
      else adviceText = `Spending on ${top} is stable.`;
    }
    if(advEl) advEl.textContent = adviceText;
  }catch(e){ console.error('updateInsightsPreview failed', e); }
}

// call preview updater whenever state changes
const origRefresh = refreshAll;
refreshAll = function(){ origRefresh(); updateInsightsPreview(); };

// initial preview update
updateInsightsPreview();
