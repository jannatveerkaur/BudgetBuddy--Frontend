// profile.js — minimal profile management using localStorage (demo)
function getUsers(){ try{return JSON.parse(localStorage.getItem('bb_users')||'[]')}catch(e){return[]} }
function saveUsers(u){ localStorage.setItem('bb_users', JSON.stringify(u)); }
function currentUser(){ try{return JSON.parse(localStorage.getItem('bb_current')||'null')}catch(e){return null} }
function setCurrent(u){ if(u) localStorage.setItem('bb_current', JSON.stringify(u)); else localStorage.removeItem('bb_current'); }

const form = document.getElementById('profile-form');
const msg = document.getElementById('msg');

function populate(){ const u = currentUser(); if(!u){ window.location.href='login.html'; return; } document.getElementById('name').value = u.name || ''; document.getElementById('email').value = u.email || ''; }

populate();

form.addEventListener('submit', function(e){ e.preventDefault(); msg.textContent=''; const name = document.getElementById('name').value.trim(); const email = document.getElementById('email').value.trim(); const newpass = document.getElementById('newpass').value; const confirm = document.getElementById('confirm').value; if(!name||!email){ msg.textContent='Name and email required.'; return; } if(newpass && newpass !== confirm){ msg.textContent='Passwords do not match.'; return; }
  const users = getUsers(); const cur = currentUser(); if(!cur){ msg.textContent='No current user (demo).'; return; }
  // find user in stored users and update
  const idx = users.findIndex(u=>u.email && cur.email && String(u.email).trim().toLowerCase()===String(cur.email).trim().toLowerCase());
  if(idx===-1){
    // No local demo record exists for this current user — create one so profile updates work in demo mode.
    const newUser = { name, email: String(email).trim(), password: newpass || '' };
    users.push(newUser);
  } else {
    users[idx].name = name; users[idx].email = String(email).trim(); if(newpass) users[idx].password = newpass;
  }
  saveUsers(users);
  // update session
  setCurrent({name,email: String(email).trim()});
  msg.style.color = 'green'; msg.textContent = 'Profile updated.'; setTimeout(()=>{ msg.textContent=''; msg.style.color='#b91c1c' }, 2000);
});

document.getElementById('delete-account').addEventListener('click', function(){
  if(!confirm('Delete your account and all local demo data? This cannot be undone.')) return;
  const cur = currentUser(); if(!cur) return;
  let users = getUsers();
  const curEmail = String(cur.email||'').trim().toLowerCase();
  users = users.filter(u=> !(u.email && String(u.email).trim().toLowerCase() === curEmail));
  saveUsers(users);
  setCurrent(null);
  // remove only this user's transactions from localStorage (do not wipe other users')
  try{
    const raw = JSON.parse(localStorage.getItem('bb_transactions')||'[]');
    if(Array.isArray(raw)){
      const email = String(cur.email||'').trim().toLowerCase();
      const filtered = raw.filter(t => {
        const o = t && t.owner ? String(t.owner).trim().toLowerCase() : null;
        return !(o === email);
      });
      localStorage.setItem('bb_transactions', JSON.stringify(filtered));
    }
  }catch(e){
    // if something goes wrong, fallback to remove key (best-effort)
    try{ localStorage.removeItem('bb_transactions') }catch(_){}
  }
  window.location.href = 'index.html';
});
