// Sign-in for the staff panel. The staff tools are loaded only after this.
import {$, api, esc, slowHash} from './ui.js';
const el = $('panel');
async function enter() {
  try { await api('GET', 'staff/me'); } catch (e) {
    if (e.status !== 401) { el.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
    const st = await api('GET', 'staff/state').catch(() => ({setup:false}));
    el.innerHTML = `<div class="card" style="max-width:460px;margin:auto"><h2>${st.setup ? 'Create the owner account' : 'Staff sign-in'}</h2><form id="login" data-setup="${st.setup ? 1 : ''}">${st.setup ? '<label for="lKey">Setup key</label><input id="lKey" type="password" autocomplete="off" required>' : ''}<label for="lName">Gamertag</label><input id="lName" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="Your Minecraft name, not an email" required><label for="lPass">Password${st.setup ? ' (at least 12 characters)' : ''}</label><input id="lPass" type="password" autocomplete="${st.setup ? 'new' : 'current'}-password" minlength="12" required><p class="err" id="lErr"></p><button class="main" style="width:100%;margin-top:16px">${st.setup ? 'Create account' : 'Sign in'}</button></form></div>`;
    $('login').addEventListener('submit', async x => {
      x.preventDefault(); const b = x.submitter, n = $('lName').value; if (b) b.disabled = true;
      try { await api('POST', x.target.dataset.setup ? 'staff/setup' : 'staff/login', {name:n, pass:await slowHash(n, $('lPass').value), key:$('lKey')?.value}); enter(); } catch (y) { $('lErr').textContent = y.message; if (b) b.disabled = false; }
    }); return;
  }
  const m = await import('/api/staff.js'); await m.start();
}
enter().catch(() => { el.innerHTML = '<div class="card">The panel could not open. Check your internet and reload the page.</div>'; });
