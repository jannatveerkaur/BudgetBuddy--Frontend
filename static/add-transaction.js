// add-transaction.js — simple page to add a transaction and persist to localStorage
function loadTransactions(){ try { return JSON.parse(localStorage.getItem('bb_transactions')||'[]') } catch(e){ return [] } }
function saveTransactions(arr){ localStorage.setItem('bb_transactions', JSON.stringify(arr||[])); }

// small toast helper
function showToast(msg, timeout=900){
  try{
    let el = document.getElementById('bb-toast');
    if(!el){ el = document.createElement('div'); el.id = 'bb-toast'; document.body.appendChild(el); el.style.position='fixed'; el.style.left='50%'; el.style.transform='translateX(-50%)'; el.style.bottom='24px'; el.style.padding='10px 14px'; el.style.borderRadius='8px'; el.style.background='rgba(17,24,39,0.95)'; el.style.color='#fff'; el.style.zIndex=99999; el.style.boxShadow='0 6px 20px rgba(2,6,23,0.2)'; }
    el.textContent = msg; el.style.opacity = '1';
    setTimeout(()=>{ try{ el.style.transition='opacity 300ms'; el.style.opacity='0'; }catch(e){} }, timeout);
  }catch(e){ /* ignore toast failures */ }
}

const form = document.getElementById('add-tx-form');
form.addEventListener('submit', function(e){
  e.preventDefault();
  const type = document.getElementById('type').value;
  const category = document.getElementById('category').value;
  const amount = Number(document.getElementById('amount').value);
  const date = document.getElementById('date').value;
  const description = document.getElementById('description').value;
  const msg = document.getElementById('msg'); msg.textContent = '';
  if(!amount || !date){ msg.textContent = 'Please provide amount and date.'; return; }
  // attach owner email when saving locally so transactions are scoped per-user
  const cur = JSON.parse(localStorage.getItem('bb_current')||'null');
  const owner = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
  const tx = { id: Date.now(), type, category, amount, date, description, owner };
  const API_BASE = 'http://127.0.0.1:5000';
  const token = localStorage.getItem('bb_token');
  if(token){
    // send to server (try same-origin first; if the static dev server intercepts /api, retry backend on port 5000)
  fetch(API_BASE + '/api/transactions', { method:'POST', headers: { 'Content-Type':'application/json', 'Authorization':'Bearer '+token }, body: JSON.stringify({ type, category, amount, date, description }) })
      .then(async res => {
        if(res.ok){
          try{ const bc = new BroadcastChannel('bb_channel'); bc.postMessage({type:'transactions-updated'}); bc.close(); }catch(e){}
          try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
          showToast('Saved to server');
          setTimeout(()=> window.location.href = 'dashboard.html', 700);
          return;
        }

        // same-origin failed (could be static server 405 or backend 4xx). Try backend directly then fallback to local save.
        try{
          const alt = await fetch('http://127.0.0.1:5000/api/transactions', { method:'POST', headers: { 'Content-Type':'application/json', 'Authorization':'Bearer '+token }, body: JSON.stringify({ type, category, amount, date, description }) });
          if(alt.ok){ try{ const bc = new BroadcastChannel('bb_channel'); bc.postMessage({type:'transactions-updated'}); bc.close(); }catch(e){}
            try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
            showToast('Saved to server'); setTimeout(()=> window.location.href = 'dashboard.html',700);
            return;
          }
          // alt returned non-ok -> fallthrough to local save
          let altBody = {};
          try{ altBody = await alt.json(); }catch(e){ altBody = { message: await alt.text().catch(()=>'' ) }; }
          console.warn('Alt backend rejected transaction, falling back to local save', alt.status, altBody);
        }catch(altErr){
          console.warn('Alt backend request failed, falling back to local save', altErr);
        }

        // fallback: save locally to avoid data loss
        const arr = loadTransactions(); arr.push(tx); saveTransactions(arr);
        try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
        showToast('Saved locally (fallback)'); setTimeout(()=> window.location.href = 'dashboard.html',700);
      }).catch(err => {
        // network error -> fallback to localStorage
        console.warn('Transaction POST failed (network), saving locally', err);
        const arr = loadTransactions(); arr.push(tx); saveTransactions(arr);
        try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
        showToast('Saved locally (offline)'); setTimeout(()=> window.location.href = 'dashboard.html',700);
      });
  } else {
    const arr = loadTransactions(); arr.push(tx); saveTransactions(arr);
    // notify other pages
    try{ const bc = new BroadcastChannel('bb_channel'); bc.postMessage({type:'transactions-updated'}); bc.close(); }catch(e){}
    try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
    // redirect back to dashboard
    showToast('Saved locally'); setTimeout(()=> window.location.href = 'dashboard.html',700);
  }
});

// set default date to today
document.getElementById('date').value = new Date().toISOString().slice(0,10);
