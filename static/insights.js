// insights.js — compute spending summary and emit simple AI-like advice from local transactions

// Load transactions but scope to the logged-in user (or ownerless demo items when no user)
function loadTransactions(){
  try{
    const arr = JSON.parse(localStorage.getItem('bb_transactions')||'[]');
    if(!Array.isArray(arr)) return [];
    const cur = JSON.parse(localStorage.getItem('bb_current')||'null');
    const email = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
    if(!email) return arr.filter(t => !t.owner);
    return arr.filter(t => {
      const o = t && t.owner ? String(t.owner).trim().toLowerCase() : null;
      return o === email;
    });
  }catch(e){ return []; }
}

function formatRupee(n){ return '₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}) }

let lastSerialized = '';

function daysAgo(now, dateStr){ const d = new Date(dateStr); if(isNaN(d)) return Infinity; return Math.floor((now - d)/(1000*60*60*24)); }

function pctChange(prev, now){ if(prev===0) return now===0?0:100; return (now - prev)/prev*100 }

async function renderInsights(){
  const API_BASE = 'http://127.0.0.1:5000';
  const token = localStorage.getItem('bb_token');
  if(token){
    // try server-side insights
    try{
      const res = await fetch(API_BASE + '/api/insights', { headers: { 'Authorization':'Bearer '+token } });
      if(res.ok){
        const body = await res.json();
        // render server response
        const summaryEl = document.getElementById('summary');
        if(summaryEl){
          // try to compute simple totals locally for display
          const transactions = loadTransactions();
          const now = new Date();
          const last30 = transactions.filter(t => daysAgo(now, t.date) <= 30);
          const totalExpense30 = last30.filter(t=>t.type!=='Income').reduce((s,t)=>s+Number(t.amount||0),0);
          const totalIncome30 = last30.filter(t=>t.type==='Income').reduce((s,t)=>s+Number(t.amount||0),0);
          summaryEl.innerHTML = `\n      <div style="display:flex;gap:1rem;flex-wrap:wrap">\n        <div class="card" style="flex:1;min-width:180px">\n          <div class="muted">Expenses (30d)</div>\n          <div class="stat value">${formatRupee(totalExpense30)}</div>\n        </div>\n        <div class="card" style="flex:1;min-width:180px">\n          <div class="muted">Income (30d)</div>\n          <div class="stat value">${formatRupee(totalIncome30)}</div>\n        </div>\n        <div class="card" style="flex:1;min-width:180px">\n          <div class="muted">Net (30d)</div>\n          <div class="stat value">${formatRupee(totalIncome30 - totalExpense30)}</div>\n        </div>\n      </div>\n    `;
        }
        const adviceEl = document.getElementById('advice'); if(adviceEl) adviceEl.innerHTML = body.advice || '';
        const topCatsEl = document.getElementById('top-cats');
        if(topCatsEl){
          if(!body.categories || body.categories.length===0) topCatsEl.innerHTML = '<li class="muted">No expense data in the last 30 days.</li>';
          else topCatsEl.innerHTML = body.categories.slice(0,6).map(([cat,amt])=>`<li style="padding:0.5rem 0;border-bottom:1px solid rgba(15,23,42,0.03)"><strong>${cat}</strong> — ${formatRupee(amt)}</li>`).join('');
        }
        return;
      }
    }catch(e){ console.warn('Server insights failed, falling back to local', e); }
  }

  // fallback to client-side generation
  const transactions = loadTransactions();
  const serialized = JSON.stringify(transactions);
  if(serialized === lastSerialized) return; // no change
  lastSerialized = serialized;

  const now = new Date();
  const last30 = transactions.filter(t => daysAgo(now, t.date) <= 30);
  const totalExpense30 = last30.filter(t=>t.type!=='Income').reduce((s,t)=>s+Number(t.amount||0),0);
  const totalIncome30 = last30.filter(t=>t.type==='Income').reduce((s,t)=>s+Number(t.amount||0),0);

  // Top categories in last 30 days
  const catMap = new Map();
  for(const t of last30){ const cat = t.category || 'Other'; const amt = Number(t.amount||0); if(t.type!=='Income'){ catMap.set(cat,(catMap.get(cat)||0)+amt) } }
  const cats = Array.from(catMap.entries()).sort((a,b)=>b[1]-a[1]);

  // Update summary DOM
  const summaryEl = document.getElementById('summary');
  if(summaryEl){
    summaryEl.innerHTML = `
      <div style="display:flex;gap:1rem;flex-wrap:wrap">
        <div class="card" style="flex:1;min-width:180px">
          <div class="muted">Expenses (30d)</div>
          <div class="stat value">${formatRupee(totalExpense30)}</div>
        </div>
        <div class="card" style="flex:1;min-width:180px">
          <div class="muted">Income (30d)</div>
          <div class="stat value">${formatRupee(totalIncome30)}</div>
        </div>
        <div class="card" style="flex:1;min-width:180px">
          <div class="muted">Net (30d)</div>
          <div class="stat value">${formatRupee(totalIncome30 - totalExpense30)}</div>
        </div>
      </div>
    `;
  }

  // Update top categories list
  const topCatsEl = document.getElementById('top-cats');
  if(topCatsEl){
    if(cats.length===0) topCatsEl.innerHTML = '<li class="muted">No expense data in the last 30 days.</li>';
    else topCatsEl.innerHTML = cats.slice(0,6).map(([cat,amt])=>`<li style="padding:0.5rem 0;border-bottom:1px solid rgba(15,23,42,0.03)"><strong>${cat}</strong> — ${formatRupee(amt)}</li>`).join('');
  }

  // Advice generation
  const adviceEl = document.getElementById('advice');
  let advHtml = '';
  if(cats.length===0){
    advHtml = '<div class="muted">No recent expense data available to generate insights. Add transactions and check back for personalized tips.</div>';
  } else {
    const topCat = cats[0][0];

    // compute month-over-month change for topCat
    function monthKey(d){ return `${d.getFullYear()}-${d.getMonth()+1}` }
    const cur = new Date(now.getFullYear(), now.getMonth(), 1);
    const prev = new Date(now.getFullYear(), now.getMonth()-1, 1);
    const curKey = monthKey(cur), prevKey = monthKey(prev);
    let curSum=0, prevSum=0;
    for(const t of transactions){
      if(t.type==='Income') continue;
      const d = new Date(t.date);
      if(isNaN(d)) continue;
      const k = monthKey(d);
      if(k===curKey && (t.category||'Other')===topCat) curSum += Number(t.amount||0);
      if(k===prevKey && (t.category||'Other')===topCat) prevSum += Number(t.amount||0);
    }
    const change = pctChange(prevSum, curSum);
    const absChange = Math.round(change);

    if(prevSum===0 && curSum>0){
      advHtml += `<p>You started spending ${formatRupee(curSum)} on <strong>${topCat}</strong> this month. Consider reviewing these purchases to find savings.</p>`;
    } else if(change>20){
      advHtml += `<p>You spent <strong>${Math.abs(absChange)}% more</strong> on <strong>${topCat}</strong> this month compared to last month. Try reducing frequency or switching to cheaper options.</p>`;
    } else if(change < -10){
      advHtml += `<p>Great job — your spending on <strong>${topCat}</strong> decreased by ${Math.abs(Math.round(change))}% compared to last month.</p>`;
    } else {
      advHtml += `<p>Your spending is relatively stable across major categories. Keep tracking to spot opportunities.</p>`;
    }

    // category-specific tips
    const lowerTop = topCat.toLowerCase();
    if(lowerTop.includes('food') || lowerTop.includes('grocer') || lowerTop.includes('restaurant')){
      if(change > 20) advHtml += `<p><em>Tip:</em> You spent ${Math.abs(absChange)}% more on food this month. Try meal prepping twice a week or setting a grocery budget.</p>`;
      else advHtml += `<p><em>Tip:</em> Consider meal prepping or planning to reduce unplanned restaurant expenses.</p>`;
    } else if(lowerTop.includes('transport') || lowerTop.includes('fuel')){
      advHtml += `<p><em>Tip:</em> Compare fuel prices, consolidate trips, or explore carpooling to save on transport.</p>`;
    } else if(lowerTop.includes('entertain') || lowerTop.includes('subscription')){
      advHtml += `<p><em>Tip:</em> Review subscriptions and cancel rarely used services to save money.</p>`;
    }

    advHtml += `<p style="margin-top:0.6rem;color:var(--muted)">If you'd like more personalized suggestions, connect your account to a secure backend and enable advanced AI insights (server-side) for richer analysis.</p>`;
  }

  if(adviceEl) adviceEl.innerHTML = advHtml;

  // expose for debugging
  window.bbInsights = { transactions, last30: last30 || [], cats: cats };
}
    // insights.js — replaced with Smart Budget Planner logic

    function formatRupee(n){ return '₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}) }

    const incomeInp = document.getElementById('income');
    const savingsInp = document.getElementById('savings');
    const genBtn = document.getElementById('generate-plan');
    const clearBtn = document.getElementById('clear-plan');
    const resultsEl = document.getElementById('plan-results');
    const tipEl = document.getElementById('plan-tip');

    function clamp(n, lo, hi){ return Math.max(lo, Math.min(hi, n)); }

    function generatePlan(incomeVal, savingsVal){
      const income = Number(incomeVal) || 0;
      const savings = Number(savingsVal) || 0;
      if(income <= 0) return { error: 'Please enter a valid monthly income greater than 0.' };
      if(savings < 0) return { error: 'Savings goal cannot be negative.' };
      if(savings > income) return { error: 'Savings goal exceeds monthly income — reduce the goal or increase income.' };

      const savingsPercent = (savings / income) * 100;
      const remainingPercent = clamp(100 - savingsPercent, 0, 100);

      // base category weights (relative). These will be scaled to remainingPercent.
      const weights = [
        ['Rent', 35],
        ['Food', 20],
        ['Utilities', 8],
        ['Transport', 7],
        ['Entertainment', 5],
        ['Misc', 5],
        ['Insurance', 5],
        ['Healthcare', 5]
      ];
      const totalWeight = weights.reduce((s,w)=>s+w[1],0);

      const categories = weights.map(([label, w])=>{
        const pct = (remainingPercent * (w / totalWeight));
        const amt = (income * pct) / 100;
        return { label, pct: Number(pct.toFixed(2)), amt: Number(amt.toFixed(2)) };
      });

      // adjust rounding errors to ensure percentages sum to remainingPercent
      let sumPct = categories.reduce((s,c)=>s+c.pct,0);
      const pctDiff = Number((remainingPercent - sumPct).toFixed(2));
      if(Math.abs(pctDiff) >= 0.01){ categories[0].pct = Number((categories[0].pct + pctDiff).toFixed(2)); categories[0].amt = Number(((income * categories[0].pct)/100).toFixed(2)); }

      return {
        income: Number(income.toFixed(2)),
        savings: Number(savings.toFixed(2)),
        savingsPercent: Number(savingsPercent.toFixed(2)),
        categories,
        remainingPercent: Number(remainingPercent.toFixed(2))
      };
    }

    function renderPlan(plan){
      if(plan.error){ resultsEl.innerHTML = `<div class="muted">${plan.error}</div>`; tipEl.textContent = ''; return; }
      const rows = [];
      rows.push(`<div style="margin-bottom:0.5rem"><strong>Monthly Income:</strong> ${formatRupee(plan.income)} — <strong>Savings goal:</strong> ${formatRupee(plan.savings)} (${plan.savingsPercent}%)</div>`);
      rows.push('<table style="width:100%;border-collapse:collapse">');
      rows.push('<thead><tr><th style="text-align:left;padding:6px">Category</th><th style="text-align:right;padding:6px">%</th><th style="text-align:right;padding:6px">Amount</th></tr></thead>');
      rows.push('<tbody>');
      for(const c of plan.categories){
        rows.push(`<tr><td style="padding:6px;border-top:1px solid rgba(0,0,0,0.06)">${c.label}</td><td style="padding:6px;border-top:1px solid rgba(0,0,0,0.06);text-align:right">${c.pct}%</td><td style="padding:6px;border-top:1px solid rgba(0,0,0,0.06);text-align:right">${formatRupee(c.amt)}</td></tr>`);
      }
      rows.push('</tbody></table>');

      const totalCatAmt = plan.categories.reduce((s,c)=>s+c.amt,0);
      rows.push(`<div style="margin-top:0.6rem"><strong>Allocated (excl. savings):</strong> ${formatRupee(totalCatAmt)} — <strong>Remaining for savings:</strong> ${formatRupee(plan.savings)}</div>`);

      resultsEl.innerHTML = rows.join('');

      // simple tip generation: suggest cutting entertainment or misc to boost savings
      const entertainment = plan.categories.find(c=>c.label==='Entertainment');
      const misc = plan.categories.find(c=>c.label==='Misc');
      const potentialSavings = Math.round(((entertainment?.amt || 0) * 0.5) + ((misc?.amt || 0) * 0.5));
      if(potentialSavings > 0){
        tipEl.innerHTML = `Save ${formatRupee(potentialSavings)} more monthly by cutting discretionary spending (e.g., reduce Entertainment and Misc by 50%).`;
      } else {
        tipEl.innerHTML = 'Good job — discretionary spending is low. Consider increasing savings or investing the surplus.';
      }
    }

    genBtn && genBtn.addEventListener('click', ()=>{
      const incomeVal = incomeInp.value;
      const savingsVal = savingsInp.value;
      const plan = generatePlan(incomeVal, savingsVal);
      renderPlan(plan);
    });

    clearBtn && clearBtn.addEventListener('click', ()=>{
      if(incomeInp) incomeInp.value = '';
      if(savingsInp) savingsInp.value = '';
      resultsEl.innerHTML = 'Enter values and click "Generate My Budget Plan" to see a suggested distribution.';
      tipEl.textContent = 'Practical tips will appear here after generating a plan.';
    });

    // allow Enter to submit when focused inside inputs
    [incomeInp, savingsInp].forEach(el=>{
      if(!el) return;
      el.addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); genBtn.click(); } });
    });

    // small accessibility: pre-fill income with recent average if available
    try{
      const txRaw = JSON.parse(localStorage.getItem('bb_transactions')||'[]');
      if(Array.isArray(txRaw) && txRaw.length>0){
        // estimate monthly income from Income transactions in last 90 days
        const incomes = txRaw.filter(t=>t.type==='Income' && t.amount).map(t=>Number(t.amount||0));
        if(incomes.length>0 && incomeInp && !incomeInp.value) incomeInp.value = Math.round(incomes.reduce((s,a)=>s+a,0)/incomes.length);
      }
    }catch(e){}
