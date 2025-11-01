// signup.js — minimal client-side signup storing in localStorage (demo only)
const API_BASE = 'http://127.0.0.1:5000';
function getUsers(){ try { return JSON.parse(localStorage.getItem('bb_users')||'[]') } catch(e){ return [] } }
function saveUsers(u){ localStorage.setItem('bb_users', JSON.stringify(u)); }
function setCurrent(user){ if(user) localStorage.setItem('bb_current', JSON.stringify(user)); else localStorage.removeItem('bb_current'); }

document.getElementById('signup-form').addEventListener('submit', function(e){
  e.preventDefault();
  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const confirm = document.getElementById('confirm') ? document.getElementById('confirm').value : '';
  const msg = document.getElementById('msg'); msg.textContent = '';
  if(!name || !email || !password){ msg.textContent = 'Please fill all fields.'; return; }
  if(password !== confirm){ msg.textContent = 'Passwords do not match.'; return; }
  // Try server-side signup first (if backend is available), otherwise fall back to demo localStorage
  const payload = { name, email, password };
  fetch(API_BASE + '/api/auth/signup', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(payload) })
    .then(async res => {
      if(res.ok) {
        // server created user
        window.location.href = 'login.html';
        return;
      }

      // non-OK response — attempt to parse JSON; if response is HTML/404 (static server), retry against backend on port 5000
      const contentType = (res.headers.get && res.headers.get('content-type')) || '';
      let body = {};
      try{
        body = await res.json();
      }catch(e){
        try{ const txt = await res.text(); body = { message: txt || '' }; }catch(e2){ body = { message: '' }; }
      }

      // If the static server served an HTML 404 (content-type not JSON) or body message is empty, try backend host at port 5000
      if(!contentType.includes('application/json') || !body.message){
        try{
          const alt = await fetch('http://127.0.0.1:5000/api/auth/signup', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
          if(alt.ok){ window.location.href = 'login.html'; return; }
          let altBody = {};
          try{ altBody = await alt.json(); }catch(e){ altBody = { message: await alt.text().catch(()=>'Signup failed (server)') }; }
          console.error('Signup alt-server response', alt.status, altBody);
          msg.textContent = altBody.message || 'Signup failed (server)';
          return;
        }catch(altErr){
          console.error('Alt signup attempt failed', altErr);
          // both server attempts failed -> fallback to local demo signup
          try{
            const users = getUsers();
            const nEmail = String(email).trim().toLowerCase();
            if(users.find(u=>u.email && String(u.email).trim().toLowerCase()===nEmail)){ msg.textContent = 'User already exists. Please login.'; return; }
            const user = {name,email: String(email).trim(),password};
            users.push(user); saveUsers(users); setCurrent({name,email: String(email).trim()});
            try{ const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]'); const filtered=(raw||[]).filter(t=> t && t.owner && String(t.owner).trim()); localStorage.setItem('bb_transactions', JSON.stringify(filtered)); try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){} }catch(e){}
            window.location.href = 'login.html';
            return;
          }catch(e){ /* ignore and fall through to error message */ }
        }
      }

      console.error('Signup server response', res.status, body);
      msg.textContent = body.message || 'Signup failed (server)';
    }).catch(err => {
      console.error('Signup fetch error, falling back to local demo', err);
      // network/backend not available -> fallback to local demo signup
        const users = getUsers();
        const nEmail = String(email).trim().toLowerCase();
        if(users.find(u=>u.email && String(u.email).trim().toLowerCase()===nEmail)){ msg.textContent = 'User already exists. Please login.'; return; }
    const user = {name,email: String(email).trim(),password};
    users.push(user); saveUsers(users); setCurrent({name,email: String(email).trim()});
    try{ const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]'); const filtered=(raw||[]).filter(t=> t && t.owner && String(t.owner).trim()); localStorage.setItem('bb_transactions', JSON.stringify(filtered)); try{ localStorage.setItem('bb_transactions_update_ts', String(Date.now())); }catch(e){} }catch(e){}
    window.location.href = 'login.html';
    });
});
