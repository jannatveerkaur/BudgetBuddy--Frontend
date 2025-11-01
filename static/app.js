// Simple client-side app (no bundler)
const buildTimeEl = document.getElementById('build-time');
const incomeEl = document.getElementById('total-income');
const expenseEl = document.getElementById('total-expense');
const netEl = document.getElementById('net-balance');
const txList = document.getElementById('tx-list');
const loginLink = document.getElementById('login-link');
const signupLink = document.getElementById('signup-link');
const logoutLink = document.getElementById('logout-link');
const userDisplay = document.getElementById('user-display');

function formatRupee(n){return '₹'+Number(n).toLocaleString('en-IN')}

const state = {income:0,expense:0,transactions:[]}

// persist transactions in localStorage so dashboard and index share data
// Read global transactions but return only those belonging to the current user (or ownerless demo items when no user)
function loadTransactions(){
  try{
    const arr = JSON.parse(localStorage.getItem('bb_transactions')||'[]');
    if(!Array.isArray(arr)) return [];
    const cur = JSON.parse(localStorage.getItem('bb_current')||'null');
    const email = cur && cur.email ? String(cur.email).trim().toLowerCase() : null;
    if(!email) {
      // no logged-in user -> show only global (ownerless) demo transactions
      return arr.filter(t => !t.owner);
    }
    return arr.filter(t => {
      const o = t && t.owner ? String(t.owner).trim().toLowerCase() : null;
      return o === email;
    });
  }catch(e){ return []; }
}

// Save writes the full array (callers that modify transactions should load the full array, modify and call this)
function saveTransactions(arr){ localStorage.setItem('bb_transactions', JSON.stringify(arr||[])); }

// initialize state from storage
state.transactions = loadTransactions();
state.income = state.transactions.filter(t=>t.type==='Income').reduce((s,t)=>s+t.amount,0);
state.expense = state.transactions.filter(t=>t.type==='Expense').reduce((s,t)=>s+t.amount,0);

function render(){
  incomeEl.textContent = formatRupee(state.income);
  expenseEl.textContent = formatRupee(state.expense);
  netEl.textContent = formatRupee(state.income - state.expense);
  txList.innerHTML = '';
  if(state.transactions.length===0){
    const li = document.createElement('li'); li.className='muted'; li.textContent='No transactions yet.'; txList.appendChild(li); return;
  }
  state.transactions.slice().reverse().forEach(t=>{
    const li = document.createElement('li');
    li.textContent = `${t.date} • ${t.category} • ${t.type} • ${formatRupee(t.amount)} — ${t.description || ''}`;
    txList.appendChild(li);
  })
}

// Redirect Add Transaction button to dashboard page where a modal/form exists
function goToDashboard(){ window.location.href = 'dashboard.html'; }
const addBtn = document.getElementById('add-transaction');
if(addBtn){ addBtn.addEventListener('click', (e)=>{ e.preventDefault(); goToDashboard(); }); }

// show build time (module load time) so manual reload is visible
buildTimeEl.textContent = new Date().toLocaleTimeString();
render();

// --- simple client-side auth (localStorage-based demo) ---
function getUsers(){
  try{ return JSON.parse(localStorage.getItem('bb_users')||'[]') }catch(e){return []}
}
function saveUsers(u){ localStorage.setItem('bb_users', JSON.stringify(u)) }

function currentUser(){
  return JSON.parse(localStorage.getItem('bb_current')||'null')
}

function setCurrentUser(user){
  if(user) localStorage.setItem('bb_current', JSON.stringify(user)); else localStorage.removeItem('bb_current');
  updateUserDisplay();
}

function updateUserDisplay(){
  const u = currentUser();
  const token = localStorage.getItem('bb_token');
  if(u && token){
    userDisplay.textContent = `Hello, ${u.name || u.email}`;
    logoutLink.style.display = 'inline';
    loginLink.style.display = 'none';
    signupLink.style.display = 'none';
  } else if(u){
    // user present but no token (legacy demo)
    userDisplay.textContent = `Hello, ${u.name || u.email}`;
    logoutLink.style.display = 'inline';
    loginLink.style.display = 'none';
    signupLink.style.display = 'none';
  } else {
    userDisplay.textContent = '';
    logoutLink.style.display = 'none';
    loginLink.style.display = 'inline';
    signupLink.style.display = 'inline';
  }
}

// Login/signup handled on separate pages (login.html / signup.html).
// Keep logout here: clear session and redirect to home.
function logoutFlow(){
  setCurrentUser(null);
  try{ localStorage.removeItem('bb_token'); }catch(e){}
  // redirect to home (no alert)
  window.location.href = 'index.html';
}

// No click handlers for login/signup here because those are page links.
logoutLink && logoutLink.addEventListener('click', (e)=>{ e.preventDefault(); logoutFlow(); });

updateUserDisplay();
