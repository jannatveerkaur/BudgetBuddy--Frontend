// reports.js — basic PDF generation using jsPDF (client-side)
const { jsPDF } = window.jspdf || {};

// parse and normalize transactions from storage into a safe shape
function parseAmount(v){
  if(v==null) return 0;
  // If it's already a number, return it
  if(typeof v === 'number' && !isNaN(v)) return v;
  // Remove currency symbols, commas, and whitespace
  const cleaned = String(v).replace(/[^0-9.\-]/g,'');
  const n = Number(cleaned);
  return isNaN(n)?0:n;
}

function parseDateVal(v){
  if(!v) return null;
  // If it's a numeric timestamp
  if(typeof v === 'number') return new Date(v);
  // If it's a plain YYYY-MM-DD, ensure it is parsed as local midnight
  if(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00');
  // Fallback to Date parsing for ISO strings
  const d = new Date(v);
  return isNaN(d)?null:d;
}

function loadTransactions(){
  try{
    const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]');
    if(!Array.isArray(raw)) return [];
    // scope to current user (or ownerless demo items when no user)
    const cur = JSON.parse(localStorage.getItem('bb_current')||'null');
    let scoped = raw;
    const email = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
    if(!email) scoped = raw.filter(t => !t.owner);
    else {
      scoped = raw.filter(t => {
        const o = t && t.owner ? String(t.owner).trim().toLowerCase() : null;
        return o === email;
      });
    }
    // return sanitized copy (do not persist here)
    return scoped.map(t=>({
      id: t.id || t._id || Date.now(),
      type: t.type || 'Expense',
      category: t.category || (t.cat || 'Other'),
      amount: parseAmount(t.amount),
      // keep original string for display but provide parsedDate for filtering
      date: t.date || t.createdAt || '',
      parsedDate: parseDateVal(t.date || t.createdAt || ''),
      description: t.description || ''
    }));
  }catch(e){ return []; }
}

function monthKeyFromInput(val){ if(!val) return null; const [y,m]=val.split('-'); return { year:+y, month:+m }; }

function filterByMonth(arr, {year,month}){
  return arr.filter(t=>{
    const d = t.parsedDate || parseDateVal(t.date);
    if(!d) return false;
    return d.getFullYear()===year && (d.getMonth()+1)===month;
  });
}

function buildSummary(arr){
  const income = arr.filter(t=>t.type==='Income').reduce((s,t)=>s+parseAmount(t.amount),0);
  const expense = arr.filter(t=>t.type!=='Income').reduce((s,t)=>s+parseAmount(t.amount),0);
  return { income, expense, net: income-expense };
}

function previewReport(arr, container){
  if(!arr || arr.length===0){ container.textContent = 'No transactions for this month.'; return; }
  const s = buildSummary(arr);
  container.innerHTML = `<div class="muted">Transactions: ${arr.length}</div><div style="margin-top:0.5rem"><strong>Income:</strong> ${s.income.toFixed(2)} — <strong>Expense:</strong> ${s.expense.toFixed(2)} — <strong>Net:</strong> ${s.net.toFixed(2)}</div>`
}

document.getElementById('month').value = new Date().toISOString().slice(0,7);
const preview = document.getElementById('report-preview');

function refreshPreview(){ const mk = monthKeyFromInput(document.getElementById('month').value); const arr = loadTransactions(); if(!mk) { preview.textContent='Select a month'; return; } const filtered = filterByMonth(arr,mk); previewReport(filtered, preview); }

document.getElementById('month').addEventListener('change', refreshPreview);
refreshPreview();

document.getElementById('gen-pdf').addEventListener('click', async ()=>{
  const mk = monthKeyFromInput(document.getElementById('month').value);
  if(!mk){ alert('Select a month'); return; }
  const arr = filterByMonth(loadTransactions(), mk);
  const s = buildSummary(arr);
  // build a simple PDF
  const doc = new jsPDF();
  doc.setFontSize(16); doc.text('BudgetBuddy — Monthly Report', 14, 20);
  doc.setFontSize(12); doc.text(`Month: ${mk.year}-${String(mk.month).padStart(2,'0')}`, 14, 30);
  doc.text(`Income: ${s.income.toFixed(2)}`, 14, 40);
  doc.text(`Expense: ${s.expense.toFixed(2)}`, 14, 48);
  doc.text(`Net: ${s.net.toFixed(2)}`, 14, 56);

  if(arr.length>0){
    doc.text('Transactions:', 14, 70);
    let y = 78;
    doc.setFontSize(10);
    doc.text('Date | Type | Category | Amount | Description', 14, y);
    y += 6;
    for(const t of arr){
      const d = t.parsedDate || parseDateVal(t.date);
      const dateStr = d ? d.toISOString().slice(0,10) : (t.date || '');
      const amtStr = (typeof t.amount === 'number') ? t.amount.toFixed(2) : parseAmount(t.amount).toFixed(2);
      const line = `${dateStr} | ${t.type} | ${t.category} | ${amtStr} | ${t.description || ''}`;
      if(y>270){ doc.addPage(); y = 20; }
      doc.text(line, 14, y); y += 6;
    }
  }

  if(arr.length===0){
    doc.setFontSize(11);
    doc.text('No transactions found for the selected month.', 14, 70);
  }

  doc.save(`budgetbuddy-report-${mk.year}-${String(mk.month).padStart(2,'0')}.pdf`);
});
