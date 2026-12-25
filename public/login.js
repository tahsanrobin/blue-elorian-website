// Sign-in for the staff panel. The staff tools are loaded only after this.
import {$, api, esc, keep, slowHash} from './ui.js';
const el = $('panel'), box = (t, h) => { el.innerHTML = `<div class="card" style="max-width:460px;margin:auto"><h2>${t}</h2>${h}</div>`; };
const pass = (id, l, kind) => `<label for="${id}">${l}</label><input id="${id}" type="password" autocomplete="${kind}-password" minlength="12" required>`;
const end = t => `<p class="err" id="lErr" role="alert"></p><button class="main" style="width:100%;margin-top:16px">${t}</button>`;
const back = '<button type="button" id="back" style="width:100%;margin-top:12px">Back to sign-in</button>';
const form = f => { if ($('back')) $('back').onclick = signIn; const x = el.querySelector('form'); x.onsubmit = async e => { e.preventDefault(); const b = x.querySelector('.main'); b.disabled = true; $('lErr').textContent = ''; try { await f(); } catch (y) { if ($('lErr')) $('lErr').textContent = y.message; b.disabled = false; } }; x.querySelector('input').focus(); };
let mail = false, gmail = '';
function signIn() {
  box('Staff sign-in', `<form id="login"><label for="lName">Gmail</label><input id="lName" inputmode="email" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="100" placeholder="name@gmail.com" value="${esc(gmail)}" required>${pass('lPass', 'Password', 'current')}${end('Sign in')}</form>${mail ? '<button id="first" style="width:100%;margin-top:12px">First time here, or forgot password</button>' : ''}<p class="note">No Gmail on your account yet? Write your gamertag instead.</p>`);
  form(async () => { const n = $('lName').value.trim(); await api('POST', 'staff/login', {name:n, pass:await slowHash(n, $('lPass').value)}); await enter(); }); if ($('first')) $('first').onclick = () => { const v = $('lName').value.trim(); if (v.includes('@')) gmail = v; askCode(); };
}
function askCode() {
  box('Get a code', `<p class="soft" style="margin-top:8px">Write the Gmail that the owner added for you.</p><form><label for="cMail">Gmail</label><input id="cMail" type="email" autocomplete="email" maxlength="100" placeholder="name@gmail.com" value="${esc(gmail)}" required>${end('Send code')}</form>${back}`);
  form(async () => { gmail = $('cMail').value.trim(); await api('POST', 'staff/code', {email:gmail}); writeCode(); });
}
function writeCode() {
  box('Write the code', `<p class="soft" style="margin-top:8px">If <b>${esc(gmail)}</b> is on the staff list, a 6-digit code is on its way. Look in Spam too. It works for 10 minutes.</p><form><label for="cCode">Code</label><input id="cCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required>${end('Check code')}</form><button type="button" id="again" style="width:100%;margin-top:12px">Send a new code</button>${back}`);
  $('again').onclick = askCode; form(async () => newPass((await api('POST', 'staff/code/verify', {email:gmail, code:$('cCode').value})).ticket));
}
function newPass(ticket) {
  box('Make your password', `<p class="soft" style="margin-top:8px">Use at least 12 characters. Do not use your Gmail password.</p><form><input type="hidden" autocomplete="username" value="${esc(gmail)}">${pass('p1', 'New password', 'new')}${pass('p2', 'New password again', 'new')}${end('Save and open the panel')}</form>`);
  form(async () => { if ($('p1').value !== $('p2').value) throw new Error('The two passwords are not the same.'); await api('POST', 'staff/code/password', {ticket, pass:await slowHash(gmail, $('p1').value)}); await enter(); }); $('p1').focus();
}
function setup() {
  box('Create the owner account', `<form id="login"><label for="lKey">Setup key</label><input id="lKey" type="password" autocomplete="off" required><label for="lName">Gamertag</label><input id="lName" autocomplete="username" maxlength="20" required>${pass('lPass', 'Password (at least 12 characters)', 'new')}${end('Create account')}</form>`);
  form(async () => { const n = $('lName').value; await api('POST', 'staff/setup', {name:n, pass:await slowHash(n, $('lPass').value), key:$('lKey').value}); await enter(); });
}
async function enter() {
  try { await api('GET', 'staff/me'); } catch (e) {
    keep.set('staff', false); if (e.status !== 401) { el.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
    const st = await api('GET', 'staff/state').catch(() => ({setup:false})); mail = !!st.mail; if (st.setup) setup(); else signIn(); return;
  }
  keep.set('staff', true); const m = await import('/api/staff.js'); await m.start();
}
enter().catch(() => { el.innerHTML = '<div class="card">The panel could not open. Check your internet and reload the page.</div>'; });
