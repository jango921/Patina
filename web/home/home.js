// The front page: log in, create an account in two steps, change the password, log out.
import { checkEmail, checkName, checkPasswordRules, checkUsername } from './rules.js';

const $ = (s, from = document) => from.querySelector(s), all = (s, from = document) => [...from.querySelectorAll(s)];
let me = null, view = null; const toPlay = new URLSearchParams(location.search).has('login');

// ---- which page is shown ----
const ABOUT = 'A lively online world went dark in 2014. Patina is a fan-made emulation project that brings it back to your browser, free for everybody.';
//            headline, line below it, button at the top right, link beside it: [text, what it does]
const VIEWS = {
  home: ['Old worlds keep their shine', ABOUT, ['Create account', () => show('name')], null],
  welcome: ['Old worlds keep their shine', ABOUT, null, null],
  name: ['Who will you be?', 'Step 1 of 2: your character.', null, ['Back', () => show('home')]],
  account: ['Almost there', 'Step 2 of 2: the account your character belongs to.', null, ['Back', () => show('name')]],
  password: ['Your account', 'Choose a password you use nowhere else.', null, ['Back', () => show('welcome')]],
};
function show(name) {
  view = name; const [title, lead, next, back] = VIEWS[name];
  for (const v of all('.view')) v.hidden = v.dataset.view !== name;
  $('#plate').textContent = title; $('#lead').textContent = lead; $('#corner').hidden = !next; if (next) $('#corner').textContent = next[0]; $('#slot').hidden = !back; if (back) $('#slot').textContent = back[0];
  all('.note').forEach((n) => { n.textContent = ''; });
  tag();
  if (matchMedia('(hover: hover)').matches) $(`[data-view=${name}] input:not([hidden])`)?.focus();
}
// the name of the character being made, beside the form
function tag() { const t = $('#tag'); t.textContent = $('#name').elements.name.value.trim(); t.hidden = !t.textContent || !['name', 'account'].includes(view); }
$('#corner').onclick = () => VIEWS[view][2]?.[1]();
$('#slot').onclick = () => VIEWS[view][3]?.[1]();
for (const b of all('[data-go]')) b.onclick = () => show(b.dataset.go);
for (const b of all('[data-text]')) b.onclick = (e) => { e.preventDefault(); for (const a of all('article')) a.hidden = a.dataset.is !== b.dataset.text; $('#text').showModal(); };

function enter(user) {
  me = user; if (user) { $('#who').textContent = user.name; $('#password').username.value = user.username; }
  for (const f of document.forms) if (f.method !== 'dialog') { f.reset(); all('.tick', f).forEach((t) => t.classList.remove('on')); }
  if ($('#password').username) $('#password').username.value = user?.username ?? '';
  $('#rPass').type = 'password'; show(user ? 'welcome' : 'home');
}

// ---- talking to the server ----
async function ask(name, data) {
  let r; try { r = await fetch(`/api/auth/${name}`, data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); } catch { return { error: 'The server cannot be reached.' }; }
  const wait = +r.headers.get('retry-after'), answer = await r.json().catch(() => ({ error: 'Something went wrong. Please try again later.' }));
  if (wait) answer.error = `Too many tries. Please try again in ${wait > 90 ? Math.ceil(wait / 60) + ' minutes' : wait + ' seconds'}.`;
  return answer;
}
function form(id, send) {
  const f = $(id), note = $('.note', f), button = $('.green', f);
  f.onsubmit = async (e) => {
    e.preventDefault(); if (button.disabled) return;
    note.textContent = ''; button.disabled = $('#corner').disabled = true;
    try { const wrong = await send(f); if (wrong?.error) { note.textContent = wrong.error; (f.elements[wrong.field] ?? $('input:not([hidden])', f)).focus(); } }
    finally { button.disabled = $('#corner').disabled = false; }
  };
}
const CHECKS = { name: checkName, username: checkUsername, email: checkEmail, password: (s) => checkPasswordRules(s, $('#account').username.value || me?.username, me?.name ?? $('#name').name.value) };
const field = (f, k) => f.elements[k];
const typed = (input) => (/password|old/.test(input.name) ? input.value : input.value.trim());       // spaces count in a password
const firstWrong = (f, names) => { for (const k of names) { const error = CHECKS[k](typed(field(f, k))); if (error) return { error, field: k }; } };

form('#login', async (f) => {
  const username = field(f, 'username').value.trim(), password = field(f, 'password').value;
  if (!username || !password) return { error: 'Please enter your username and password.', field: username ? 'password' : 'username' };
  const r = await ask('login', { username, password }); if (r.error) { field(f, 'password').value = ''; return { ...r, field: 'password' }; }
  if (toPlay) return location.assign('/play'); enter(r.user);
});
form('#name', async (f) => { const wrong = firstWrong(f, ['name']); if (wrong) return wrong; show('account'); });
form('#account', async (f) => {
  const wrong = firstWrong(f, ['username', 'password', 'email']); if (wrong) return wrong;
  if (!f.elements.terms.checked) return { error: 'Please read and accept the terms first.', field: 'terms' };
  const r = await ask('register', { name: field($('#name'), 'name').value.trim(), gender: $('#name').elements.gender.value, username: field(f, 'username').value.trim(), password: field(f, 'password').value, email: field(f, 'email').value.trim(), terms: true });
  if (r.field === 'name') { show('name'); $('#name .note').textContent = r.error; $('#name .tick').classList.remove('on'); return; }
  if (r.error) return r; enter(r.user);
});
form('#password', async (f) => {
  const wrong = firstWrong(f, ['password']); if (wrong) return wrong;
  const r = await ask('password', { old: field(f, 'old').value, password: field(f, 'password').value }); if (r.error) return r;
  enter(r.user); $('#who').textContent = 'Password changed!';
});
$('#logout').onclick = async () => { const r = await ask('logout', {}); if (!r.error) enter(null); };

// the ticks in the fields
for (const input of all('.row input:has(+ .tick)')) input.addEventListener('input', () => {
  const k = input.name, tick = input.nextElementSibling, f = input.form;
  tick.classList.toggle('on', k === 'old' ? !!input.value : !CHECKS[k](typed(input)));
  if (k === 'username' && f.elements.password) f.elements.password.nextElementSibling.classList.toggle('on', !CHECKS.password(f.elements.password.value));
  if (k === 'name') tag();
});
$('#account').show.onchange = (e) => { $('#rPass').type = e.target.checked ? 'text' : 'password'; };

enter((await ask('me')).user ?? null);
if (!me && toPlay) $('#login .note').textContent = 'Please log in to play.';
