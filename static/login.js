// login.js — minimal client-side auth (localStorage demo)
const API_BASE = 'http://127.0.0.1:5000';
function getUsers(){ try { return JSON.parse(localStorage.getItem('bb_users')||'[]') } catch(e){ return [] } }
function setCurrent(user){ if(user) localStorage.setItem('bb_current', JSON.stringify(user)); else localStorage.removeItem('bb_current'); }

document.getElementById('login-form').addEventListener('submit', function(e){
  e.preventDefault();
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const msg = document.getElementById('msg');
  msg.textContent = '';
  console.log('[bb] login attempt for', email);
  if(!email || !password){ msg.textContent = 'Please fill both fields.'; return; }
  // Try server login first (use API_BASE to avoid static server interception)
  fetch(API_BASE + '/api/auth/login', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ email, password }) })
    .then(async res => {
      if(res.ok){
        const body = await res.json();
        // store token and user
        try{
          // normalize stored user email
          const u = body.user || {};
          if(u.email) u.email = String(u.email).trim();
          localStorage.setItem('bb_token', body.token);
          localStorage.setItem('bb_current', JSON.stringify(u));
          // remove ownerless demo transactions so a newly-logged-in user doesn't see demo data
          try{
            const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]');
            const filtered = (raw||[]).filter(t=> t && t.owner && String(t.owner).trim());
            localStorage.setItem('bb_transactions', JSON.stringify(filtered));
            try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){}
          }catch(e){}
        }catch(e){}
        window.location.href = 'dashboard.html';
        return;
      }

      // non-ok: try parse json; if static server served HTML/404, retry backend at port 5000
      const contentType = (res.headers.get && res.headers.get('content-type')) || '';
      let body = {};
      try{ body = await res.json(); }catch(e){ body = {}; }

      if(!contentType.includes('application/json') || !body.message){
        try{
          const alt = await fetch('http://127.0.0.1:5000/api/auth/login', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ email, password }) });
          if(alt.ok){ const b = await alt.json(); try{ const u = b.user || {}; if(u.email) u.email = String(u.email).trim(); localStorage.setItem('bb_token', b.token); localStorage.setItem('bb_current', JSON.stringify(u));
                try{ const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]'); const filtered = (raw||[]).filter(t=> t && t.owner && String(t.owner).trim()); localStorage.setItem('bb_transactions', JSON.stringify(filtered)); try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){} }catch(e){}
            }catch(e){} window.location.href = 'dashboard.html'; return; }
          const altBody = await alt.json().catch(()=>({}));
          // alt returned a non-OK (likely 400). Before surfacing the server error, try demo/local fallback
          try{
            const users = getUsers();
            const nEmail = String(email).trim().toLowerCase();
            const user = users.find(u => u.email && String(u.email).trim().toLowerCase() === nEmail && u.password === password);
            if(user){
              console.log('[bb] demo fallback succeeded after alt 400 for', nEmail);
              setCurrent({name:user.name,email:String(user.email).trim()});
              try{ const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]'); const filtered=(raw||[]).filter(t=> t && t.owner && String(t.owner).trim()); localStorage.setItem('bb_transactions', JSON.stringify(filtered)); try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){} }catch(e){}
              window.location.href = 'dashboard.html';
              return;
            }
          }catch(e){ console.error('[bb] demo fallback after alt 400 error', e); }
          msg.textContent = altBody.message || 'Invalid credentials (server).';
          return;
        }catch(e){
          console.warn('Alt login attempt failed', e);
          // both server attempts failed -> fallback to demo localStorage auth
          const users = getUsers();
          const nEmail = String(email).trim().toLowerCase();
          const user = users.find(u => u.email && String(u.email).trim().toLowerCase() === nEmail && u.password === password);
          if(user){ 
            setCurrent({name:user.name,email:String(user.email).trim()});
            try{ const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]'); const filtered=(raw||[]).filter(t=> t && t.owner && String(t.owner).trim()); localStorage.setItem('bb_transactions', JSON.stringify(filtered)); try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){} }catch(e){}
            window.location.href = 'dashboard.html'; return; }
        }
      }

      // If server rejected credentials, allow fallback to local/demo users so previous demo accounts still work.
      try{
        console.log('[bb] server rejected login, attempting demo fallback');
        const users = getUsers();
        const nEmail = String(email).trim().toLowerCase();
        const user = users.find(u => u.email && String(u.email).trim().toLowerCase() === nEmail && u.password === password);
        if(user){
          console.log('[bb] demo fallback succeeded for', nEmail);
          setCurrent({name:user.name,email:String(user.email).trim()});
          try{ const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]'); const filtered=(raw||[]).filter(t=> t && t.owner && String(t.owner).trim()); localStorage.setItem('bb_transactions', JSON.stringify(filtered)); try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){} }catch(e){}
          window.location.href = 'dashboard.html';
          return;
        } else {
          console.log('[bb] demo fallback did not find a matching local user for', nEmail);
        }
      }catch(e){ console.error('[bb] demo fallback error', e); }

      // expose a quick console helper so you can try demo login manually from DevTools:
      // window.bb_attemptDemoLogin(email,password)
      window.bb_attemptDemoLogin = function(em, pw){ try{ const users = getUsers(); const nEmail = String(em||email).trim().toLowerCase(); const user = users.find(u => u.email && String(u.email).trim().toLowerCase() === nEmail && u.password === (pw||password)); if(!user) return false; setCurrent({name:user.name,email:String(user.email).trim()}); try{ const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]'); const filtered=(raw||[]).filter(t=> t && t.owner && String(t.owner).trim()); localStorage.setItem('bb_transactions', JSON.stringify(filtered)); try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){} }catch(e){} return true;}catch(e){console.error(e); return false;} };

      msg.textContent = body.message || 'Invalid credentials (server).';
    }).catch(()=>{
      // fallback to demo localStorage auth
  const users = getUsers();
  const nEmail = String(email).trim().toLowerCase();
  const user = users.find(u => u.email && String(u.email).trim().toLowerCase() === nEmail && u.password === password);
  if(!user){ msg.textContent = 'Invalid credentials (demo).'; return; }
  setCurrent({name:user.name,email:String(user.email).trim()});
  try{ const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]'); const filtered=(raw||[]).filter(t=> t && t.owner && String(t.owner).trim()); localStorage.setItem('bb_transactions', JSON.stringify(filtered)); try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){} }catch(e){}
    window.location.href = 'dashboard.html';
    });
});
