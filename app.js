/* Actualización de registro de socios · Club de Tiro Vitacura
   Base de datos local cifrada (AES-256-GCM). Ver GUIA.md */
'use strict';
(() => {
const VERSION = '1.0.0';
const TERMS_V = '1.0';
const DESC = 5;               // % de descuento
const IDLE_KIOSK = 90;        // s sin actividad en kiosko
const IDLE_STAFF = 180;       // s sin actividad en panel
const MAX_FAILS = 5, LOCK_MIN = 15;
const PBKDF2_IT = 310000;
const TIPOS = ['Socio activo', 'Socio familiar', 'Socio juvenil', 'Socio honorario', 'Otro'];
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

const TERMS = [
 ['Quién es responsable de tus datos', 'Club de Tiro Vitacura, RUT 65.221.907-1, con domicilio en Vitacura, Santiago. Contacto para temas de datos personales: clubdetirovitacura@gmail.com.'],
 ['Qué datos guardamos', 'Nombre, apellidos, RUT, teléfono y correo electrónico que tú ingresas, más tu número de socio, tipo de membresía y fecha de vencimiento, que el club registra desde sus propios libros. También guardamos la fecha en que aceptaste estos términos.'],
 ['Para qué los usamos', 'Para identificarte como socio, mantener al día tu membresía, avisarte de su vencimiento y enviarte tu código de descuento. Solo si marcas la casilla de ofertas, también para enviarte promociones del club y de Armería del Pozo.'],
 ['Con qué base legal', 'Tu consentimiento libre, informado y expreso, que das al marcar la casilla en esta pantalla, conforme a la Ley N° 19.628 sobre protección de la vida privada y a la Ley N° 21.719, que la modifica y entra en vigencia el 15 de octubre de 2027.'],
 ['Quién puede verlos', 'Solo personal autorizado del Club de Tiro Vitacura y de Armería del Pozo, cada uno con su clave personal. No vendemos ni cedemos tus datos a terceros. Para enviar correos usamos el servicio de Google (Gmail) del club.'],
 ['Dónde y cuánto tiempo', 'Se guardan cifrados en un dispositivo del club, con respaldo cifrado. Los conservamos mientras sean necesarios para los fines indicados y hasta que solicites expresamente su eliminación, la que haremos en un máximo de 30 días corridos.'],
 ['Tus derechos', 'Puedes pedir acceso a tus datos, corregirlos, eliminarlos, oponerte a su uso, pedir una copia para llevarlos a otro lugar (portabilidad) o que se bloqueen mientras se revisa tu solicitud. También puedes retirar tu consentimiento cuando quieras, sin efecto retroactivo. Escríbenos a clubdetirovitacura@gmail.com o pídelo en el mesón; respondemos en un máximo de 30 días corridos.'],
 ['Ofertas', 'Recibir ofertas es opcional y no afecta tu descuento. Puedes darte de baja en cualquier momento respondiendo cualquier correo o pidiéndolo en el mesón.'],
 ['Descuento', `Por actualizar tus datos y confirmar tu correo recibes un código de ${DESC}% de descuento, válido en el Club de Tiro Vitacura y en Armería del Pozo, máximo uno cada 12 meses por socio.`],
 ['Reclamos', 'Si crees que no respetamos tus derechos, puedes reclamar ante nosotros y, una vez vigente la Ley N° 21.719, ante la Agencia de Protección de Datos Personales.'],
];

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const te = new TextEncoder(), td = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rndStr = n => Array.from(rnd(n), b => ALPH[b % ALPH.length]).join('');
const rndDigits = n => Array.from(rnd(n), b => b % 10).join('');
const uid = () => b64(rnd(12)).replace(/[+/=]/g, '');
const todayD = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseISO = s => { if (!s) return null; const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const fmt = d => d ? d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const fmtS = s => fmt(parseISO(s));
const nowTxt = () => new Date().toLocaleString('es-CL');
const days = s => s ? Math.round((parseISO(s) - todayD()) / 864e5) : null;

const cleanRut = r => String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();
function rutOk(r) { r = cleanRut(r); if (r.length < 2) return false; const b = r.slice(0, -1), dv = r.slice(-1); let s = 0, m = 2; for (let i = b.length - 1; i >= 0; i--) { s += +b[i] * m; m = m == 7 ? 2 : m + 1; } const e = 11 - s % 11; return dv == (e == 11 ? '0' : e == 10 ? 'K' : String(e)); }
function fmtRut(r) { r = cleanRut(r); if (r.length < 2) return r; return r.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + r.slice(-1); }
const maskMail = m => String(m || '').replace(/^(.)(.*)(@.*)$/, (a, x, y, z) => x + '•'.repeat(Math.min(6, y.length)) + z);
const cleanTel = t => String(t || '').replace(/\D/g, '');
const mailOk = m => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m || '');

let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }

/* ---------- IndexedDB ---------- */
let dbh;
function idb() {
 if (dbh) return Promise.resolve(dbh);
 return new Promise((ok, ko) => {
  const r = indexedDB.open('socios-ctv', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('meta'); d.createObjectStore('users', { keyPath: 'u' }); d.createObjectStore('socios', { keyPath: 'id' }); d.createObjectStore('pend', { keyPath: 'id' }); d.createObjectStore('log', { keyPath: 'id' }); };
  r.onsuccess = () => { dbh = r.result; ok(dbh); }; r.onerror = () => ko(r.error);
 });
}
async function tx(store, mode, fn) {
 const d = await idb();
 return new Promise((ok, ko) => { const t = d.transaction(store, mode); const s = t.objectStore(store); let res; const r = fn(s); if (r) r.onsuccess = () => res = r.result; t.oncomplete = () => ok(res); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error); });
}
const dbGet = (st, k) => tx(st, 'readonly', s => s.get(k));
const dbAll = st => tx(st, 'readonly', s => s.getAll());
const dbPut = (st, v, k) => tx(st, 'readwrite', s => k === undefined ? s.put(v) : s.put(v, k));
const dbDel = (st, k) => tx(st, 'readwrite', s => s.delete(k));
const dbClear = st => tx(st, 'readwrite', s => s.clear());

/* ---------- Cifrado ---------- */
async function kekFrom(pass, salt) {
 const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
 return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: PBKDF2_IT, hash: 'SHA-256' }, base, { name: 'AES-KW', length: 256 }, false, ['wrapKey', 'unwrapKey']);
}
async function wrapFor(dek, pass) { const salt = rnd(16); const k = await kekFrom(pass, salt); return { salt: b64(salt), w: b64(await crypto.subtle.wrapKey('raw', dek, k, 'AES-KW')) }; }
async function unwrapWith(rec, pass) { const k = await kekFrom(pass, unb64(rec.salt)); return crypto.subtle.unwrapKey('raw', unb64(rec.w), k, 'AES-KW', { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']); }
async function encObj(o) { const iv = rnd(12); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, S.dek, te.encode(JSON.stringify(o))); return { iv: b64(iv), ct: b64(ct) }; }
async function decObj(e) { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, S.dek, unb64(e.ct)); return JSON.parse(td.decode(pt)); }

/* ---------- Estado ---------- */
const S = { dek: null, user: null, socios: new Map(), pend: [], cfg: {}, users: [] };
let view = 'boot', step = 'home', draft = {}, tab = 'socios', filt = 'todos', q = '', valRes = null, modal = null;

async function loadAll() {
 S.socios.clear();
 for (const e of await dbAll('socios')) { const r = await decObj(e.enc); r.id = e.id; S.socios.set(cleanRut(r.rut), r); }
 S.pend = [];
 for (const e of await dbAll('pend')) { const p = await decObj(e.enc); p.id = e.id; S.pend.push(p); }
 const c = await dbGet('meta', 'cfg'); S.cfg = c ? await decObj(c) : {};
 S.users = (await dbAll('users')).filter(u => u.u !== '__recovery');
}
async function saveSocio(r) { if (!r.id) r.id = uid(); const { id, ...rest } = r; await dbPut('socios', { id, enc: await encObj(rest) }); S.socios.set(cleanRut(r.rut), r); }
async function delSocio(r) { await dbDel('socios', r.id); S.socios.delete(cleanRut(r.rut)); }
async function savePend(p) { if (!p.id) p.id = uid(); const { id, ...rest } = p; await dbPut('pend', { id, enc: await encObj(rest) }); if (!S.pend.find(x => x.id === p.id)) S.pend.push(p); }
async function delPend(p) { await dbDel('pend', p.id); S.pend = S.pend.filter(x => x.id !== p.id); }
async function saveCfg() { await dbPut('meta', await encObj(S.cfg), 'cfg'); }
async function log(q) { try { const id = Date.now().toString(36) + uid().slice(0, 4); await dbPut('log', { id, enc: await encObj({ t: nowTxt(), who: S.user ? S.user.name : 'Kiosko', q }) }); } catch (e) { console.error(e); } }
async function readLog(n = 200) { const all = await dbAll('log'); all.sort((a, b) => a.id < b.id ? 1 : -1); const out = []; for (const e of all.slice(0, n)) out.push(await decObj(e.enc)); return out; }

/* ---------- Intentos fallidos ---------- */
const failsGet = () => { try { return JSON.parse(localStorage.getItem('ctv-fails') || '{"n":0,"until":0}'); } catch { return { n: 0, until: 0 }; } };
const failsSet = v => { try { localStorage.setItem('ctv-fails', JSON.stringify(v)); } catch { } };
function lockedFor() { const f = failsGet(); return f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 60000) : 0; }
function failOnce() { const f = failsGet(); f.n++; if (f.n >= MAX_FAILS) { f.n = 0; f.until = Date.now() + LOCK_MIN * 60000; } failsSet(f); }

/* ---------- Correo (Google Apps Script del club) ---------- */
async function sendMail(payload) {
 if (!S.cfg.mailUrl || !S.cfg.mailKey) throw new Error('Correo no configurado');
 const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20000);
 try {
  const r = await fetch(S.cfg.mailUrl, { method: 'POST', body: JSON.stringify({ key: S.cfg.mailKey, ...payload }), signal: ctl.signal, redirect: 'follow' });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Error de envío'); return j;
 } finally { clearTimeout(tm); }
}

/* ---------- Cupones ---------- */
const nextCup = r => { if (!r.cupAt) return null; const d = parseISO(r.cupAt); d.setFullYear(d.getFullYear() + 1); return d; };
const eligible = r => { const n = nextCup(r); return !(n && n > todayD()); };
function newCupCode() { let c; do { c = 'CTV-' + rndStr(6); } while ([...S.socios.values()].some(r => r.cup === c)); return c; }
async function deliverCoupon(r) {
 if (!eligible(r)) return 'ya';
 r.cup = newCupCode(); r.cupAt = iso(todayD()); r.cupSent = false; await saveSocio(r);
 try { await sendMail({ type: 'coupon', to: r.mail, name: r.nom, code: r.cup, pct: DESC }); r.cupSent = true; await saveSocio(r); await log(`Cupón enviado a ${maskMail(r.mail)}`); return 'ok'; }
 catch (e) { await log(`No se pudo enviar el cupón a ${maskMail(r.mail)} (${e.message})`); return 'pend'; }
}

/* ---------- Inactividad ---------- */
let idleLeft = 0, idleT = null;
function armIdle() {
 clearInterval(idleT);
 if (view === 'kiosk' && step !== 'home') idleLeft = step === 'done' ? 20 : IDLE_KIOSK;
 else if (view === 'staff' || view === 'changepw') idleLeft = IDLE_STAFF;
 else return;
 idleT = setInterval(() => { idleLeft--; const t = $('#timer'); if (t) t.textContent = view === 'kiosk' ? `Se borra solo en ${idleLeft} s si no hay actividad` : ''; if (idleLeft <= 0) { clearInterval(idleT); if (view === 'kiosk') kioskReset(); else { logout(); toast('Sesión cerrada por inactividad'); } } }, 1000);
}
['pointerdown', 'keydown', 'input'].forEach(ev => document.addEventListener(ev, () => { if (view === 'kiosk' && step !== 'home') idleLeft = step === 'done' ? Math.max(idleLeft, 10) : IDLE_KIOSK; else if (view === 'staff' || view === 'changepw') idleLeft = IDLE_STAFF; }, true));
document.addEventListener('visibilitychange', () => { if (document.hidden && view === 'staff') logout(); });

/* ---------- Plantillas ---------- */
const logo = `<svg width="30" height="30" viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="#e8452c" stroke-width="2.4"><circle cx="14" cy="14" r="10"/><circle cx="14" cy="14" r="5"/><path d="M14 1v6M14 21v6M1 14h6M21 14h6"/><circle cx="14" cy="14" r="1.6" fill="#e8452c"/></svg>`;
const bar = right => `<div class="bar"><span class="brand">${logo}Club de Tiro <em>Vitacura</em></span><span>${right || ''}</span></div>`;
const steps = n => `<div class="steps" aria-label="Paso ${n} de 4">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;
const timer = `<span class="note" id="timer"></span>`;
const foot = () => `<div class="foot"><span>v${VERSION}</span><button data-a="toLogin">Funcionarios</button></div>`;

/* ---------- Vistas: arranque y acceso ---------- */
const V = {};
V.setup = () => `${bar('Configuración inicial')}<div class="view" style="max-width:640px"><h2>Bienvenido</h2>
 <p class="mut">Esta tablet todavía no tiene una base de socios. Cree la cuenta del administrador. Su clave protege y cifra toda la base: sin ella nadie puede leer los datos.</p>
 <label>Nombre del administrador<input id="sName" autocomplete="off"></label>
 <label>Usuario<input id="sUser" autocomplete="off" autocapitalize="none" placeholder="ej: admin"></label>
 <label>Clave (mínimo 10 caracteres)<input id="sPass" type="password" autocomplete="new-password"></label>
 <label>Repetir clave<input id="sPass2" type="password" autocomplete="new-password"></label>
 <div class="err" id="e"></div>
 <div class="row"><button class="btn" data-a="doSetup">Crear base cifrada</button><label class="btn gh" style="display:inline-flex;align-items:center;font-weight:600">Restaurar respaldo<input type="file" id="restoreFile" accept=".json,application/json" hidden></label></div></div>`;
V.recovery = () => `${bar('Código de recuperación')}<div class="view" style="max-width:680px"><h2>Guarde este código</h2>
 <p>Si se pierde la clave del administrador, este código es la única forma de recuperar la base. Imprímalo o anótelo y guárdelo en la caja fuerte del club. No se volverá a mostrar.</p>
 <div class="recov">${esc(draft.recov)}</div>
 <label class="chk"><input type="checkbox" id="recOk"><span>Ya lo anoté y lo guardé en un lugar seguro.</span></label><div class="err" id="e"></div>
 <div class="row"><button class="btn" data-a="recDone">Continuar</button></div></div>`;
V.locked = () => `${bar('Bloqueada')}<div class="view" style="justify-content:center;align-items:center;text-align:center"><h2>Tablet bloqueada</h2><p class="mut">Un funcionario debe ingresar con su clave para abrir el autoservicio.</p><button class="btn" data-a="toLogin">Ingresar</button></div>`;
V.login = () => { const lk = lockedFor(); return `${bar(`<button data-a="loginBack">Volver</button>`)}<div class="view" style="max-width:520px;justify-content:center"><h2>Acceso de funcionarios</h2>
 ${lk ? `<p class="err">Demasiados intentos fallidos. Espere ${lk} min.</p>` : `<label>Usuario<input id="lUser" autocomplete="off" autocapitalize="none"></label><label>Clave<input id="lPass" type="password" autocomplete="current-password"></label><div class="err" id="e"></div><button class="btn" data-a="doLogin">Entrar</button>`}
 <button class="btn gh sm" data-a="toRecover" style="width:max-content">Olvidé la clave de administrador</button></div>`; };
V.recover = () => `${bar(`<button data-a="loginBack">Volver</button>`)}<div class="view" style="max-width:560px"><h2>Recuperar acceso de administrador</h2>
 <label>Código de recuperación<input id="rCode" autocomplete="off" autocapitalize="characters"></label>
 <label>Usuario administrador<input id="rUser" autocomplete="off" autocapitalize="none"></label>
 <label>Nueva clave (mínimo 10 caracteres)<input id="rPass" type="password" autocomplete="new-password"></label>
 <div class="err" id="e"></div><button class="btn" data-a="doRecover">Recuperar</button></div>`;
V.changepw = () => `${bar(esc(S.user.name))}<div class="view" style="max-width:520px"><h2>Cambie su clave</h2><p class="mut">${S.user.must ? 'Es su primer ingreso o le asignaron una clave temporal.' : ''}</p>
 <label>Nueva clave (mínimo ${S.user.role === 'admin' ? 10 : 8} caracteres)<input id="cPass" type="password" autocomplete="new-password"></label><label>Repetir<input id="cPass2" type="password" autocomplete="new-password"></label>
 <div class="err" id="e"></div><div class="row"><button class="btn" data-a="doChange">Guardar</button>${S.user.must ? '' : '<button class="btn gh" data-a="toStaff">Cancelar</button>'}</div></div>`;

/* ---------- Vistas: kiosko ---------- */
const K = {};
K.home = () => `${bar('Autoservicio')}<div class="hero"><div style="display:grid;gap:18px"><span class="eb">Club De Tiro Vitacura</span><h2>Actualiza tus datos y recibe ${DESC}% de descuento</h2><p>Toma un minuto: tu RUT, nombre, teléfono y correo. Válido en el club y en Armería del Pozo.</p><div class="row"><button class="btn" data-a="kStart">Empezar</button></div></div>
 <svg viewBox="0 0 200 200" style="width:100%;max-width:320px;justify-self:center" aria-hidden="true">${[90, 72, 54, 36, 18].map((r, i) => `<circle cx="100" cy="100" r="${r}" fill="none" stroke="${i % 2 ? '#e8452c' : '#ffffff55'}" stroke-width="2"/>`).join('')}<circle cx="100" cy="100" r="9" fill="#e8452c"/><path d="M100 2v28M100 170v28M2 100h28M170 100h28" stroke="#e8452c" stroke-width="3"/></svg></div>${foot()}`;
K.rut = () => `${bar('Paso 1 de 4')}<div class="view">${steps(1)}<h2>¿Cuál es tu RUT?</h2><p class="mut">Con tu RUT vemos si ya estás registrado. Por seguridad no mostramos datos guardados sin verificar que eres tú.</p>
 <label>RUT<input id="kRut" autocomplete="off" inputmode="text" placeholder="12.345.678-5" value="${esc(draft.rut || '')}"></label><div class="err" id="e"></div>
 <div class="row"><button class="btn" data-a="kRut">Continuar</button><button class="btn gh" data-a="kCancel">Cancelar</button></div>${timer}</div>`;
K.verify = () => `${bar('Paso 1 de 4')}<div class="view">${steps(1)}<h2>Te enviamos un código</h2><p class="mut">Lo mandamos a <b>${esc(maskMail(draft.old.mail))}</b>, el correo que tenemos registrado. Escríbelo para ver y corregir tus datos.</p>
 <label>Código de 6 dígitos<input id="kCod" class="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></label><div class="err" id="e"></div>
 <div class="row"><button class="btn" data-a="kVerify">Verificar</button><button class="btn gh" data-a="kNoMail">No tengo acceso a ese correo</button></div>${timer}</div>`;
K.datos = () => `${bar('Paso 2 de 4')}<div class="view">${steps(2)}<h2>${draft.verOld ? 'Revisa y corrige tus datos' : 'Tus datos'}</h2>
 <div class="grid">${[['nom', 'Nombres'], ['ape', 'Apellidos'], ['tel', 'Teléfono'], ['mail', 'Correo electrónico']].map(([k, l]) => `<label>${l}<input id="f_${k}" autocomplete="off" value="${esc(draft[k] || '')}" ${k === 'mail' ? 'type="email" inputmode="email" autocapitalize="none"' : k === 'tel' ? 'type="tel" inputmode="tel" placeholder="+56 9 1234 5678"' : 'autocapitalize="words"'}></label>`).join('')}</div>
 <div class="err" id="e"></div><div class="row"><button class="btn" data-a="kDatos">Siguiente</button><button class="btn gh" data-a="kCancel">Cancelar</button></div>${timer}</div>`;
K.cons = () => `${bar('Paso 3 de 4')}<div class="view">${steps(3)}<h2>Tu autorización</h2><p class="mut">Para guardar tus datos necesitamos tu autorización, según la ley chilena de protección de datos personales.</p>
 <label class="chk"><input type="checkbox" id="c1" ${draft.c1 ? 'checked' : ''}><span><b>He leído y acepto los Términos y Condiciones y la Política de Privacidad</b> y autorizo al Club de Tiro Vitacura a tratar mis datos personales para los fines ahí indicados. (Obligatorio)</span></label>
 <button class="btn gh sm" data-a="kTerms" style="width:max-content">Leer términos y condiciones</button>
 <label class="chk"><input type="checkbox" id="c2" ${draft.ofertas ? 'checked' : ''}><span><b>Quiero recibir ofertas y promociones</b> del club y de Armería del Pozo por correo o WhatsApp. Puedo darme de baja cuando quiera. (Opcional, no afecta tu descuento)</span></label>
 <div class="err" id="e"></div><div class="row"><button class="btn" data-a="kCons">Revisar mis datos</button><button class="btn gh" data-a="kBack" data-to="datos">Atrás</button></div>${timer}</div>`;
K.terms = () => `${bar('Términos y condiciones')}<div class="view"><h2>Términos y Política de Privacidad</h2><p class="note">Versión ${TERMS_V}</p>
 <div class="terms">${TERMS.map(([h, t]) => `<div><b>${esc(h)}</b><p>${esc(t)}</p></div>`).join('')}</div>
 <div class="row"><button class="btn" data-a="kAccept">Acepto</button><button class="btn gh" data-a="kBack" data-to="cons">Volver</button></div>${timer}</div>`;
K.rev = () => `${bar('Paso 4 de 4')}<div class="view">${steps(4)}<h2>¿Está todo bien?</h2><p class="mut">Revisa tus datos. Se guardan solo cuando confirmes.</p>
 <div class="tw"><table><tbody>${[['RUT', draft.rut, 'rut'], ['Nombres', draft.nom, 'datos'], ['Apellidos', draft.ape, 'datos'], ['Teléfono', draft.tel, 'datos'], ['Correo', draft.mail, 'datos'], ['Términos y privacidad', 'Aceptados', 'cons'], ['Recibir ofertas', draft.ofertas ? 'Sí' : 'No', 'cons']].map(([l, v, g]) => `<tr><th style="width:34%">${l}</th><td style="white-space:normal"><b>${esc(v)}</b></td><td style="text-align:right">${g === 'rut' ? '' : `<button class="btn gh sm" data-a="kBack" data-to="${g}">Editar</button>`}</td></tr>`).join('')}</tbody></table></div>
 <div class="err" id="e"></div><div class="row"><button class="btn" data-a="kConfirm">Confirmar y guardar</button><button class="btn gh" data-a="kCancel">Cancelar</button></div>${timer}</div>`;
K.mailv = () => `${bar('Último paso')}<div class="view"><h2>Confirma tu correo</h2><p class="mut">Te enviamos un código de 6 dígitos a <b>${esc(maskMail(draft.mail))}</b>. Ábrelo en tu celular y escríbelo aquí. Así sabemos que tu correo es real y te mandamos tu descuento.</p>
 <label>Código del correo<input id="kMc" class="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></label><div class="err" id="e"></div>
 <div class="row"><button class="btn" data-a="kMailOk">Confirmar</button><button class="btn gh" data-a="kResend">Reenviar código</button><button class="btn gh" data-a="kNoCode">No me llegó, terminar sin descuento</button></div>${timer}</div>`;
K.sending = () => `${bar('')}<div class="view" style="justify-content:center;align-items:center"><h2>Un momento…</h2><p class="mut">${esc(draft.wait || '')}</p></div>`;
K.done = () => {
 const r = draft.result || {};
 let body;
 if (r.kind === 'pend') body = `<p>Recibimos tus datos. Como ya existe un registro con ese RUT o con ese correo o teléfono, el personal lo revisará antes de guardarlo.${r.mailOk ? ' Si todo está bien, te llegará tu código de descuento por correo.' : ''}</p>`;
 else if (r.kind === 'nocode') body = `<p>Tus datos quedaron guardados. Como no confirmaste tu correo no podemos enviarte el descuento; puedes intentarlo en tu próxima visita o pedir ayuda en el mesón.</p>`;
 else if (r.cup === 'ok') body = `<div class="box" style="max-width:460px"><b>${DESC}% de descuento</b><span>Tu correo quedó confirmado. Te enviamos tu código de descuento a <strong>${esc(maskMail(draft.mail))}</strong>.</span><span class="note">Válido en el Club de Tiro Vitacura y en Armería del Pozo</span></div>`;
 else if (r.cup === 'pend') body = `<div class="box" style="max-width:460px"><b>${DESC}% de descuento</b><span>Tu correo quedó confirmado. Tu código te llegará por correo en un rato; si no, pídelo en el mesón.</span></div>`;
 else body = `<p>Tus datos quedaron actualizados.</p><div class="box" style="max-width:460px"><span>Ya recibiste tu descuento de este año.</span><span class="note">Podrás recibir uno nuevo desde el ${esc(fmt(r.next))} si vuelves a actualizar tus datos.</span></div>`;
 return `${bar('Listo')}<div class="view" style="justify-content:center;align-items:center;text-align:center"><h2>¡Gracias${draft.nom ? ', ' + esc(draft.nom.split(' ')[0]) : ''}!</h2>${body}<p>Ahora devuelve la tablet al mesón.</p><button class="btn" data-a="kCancel">Terminar</button>${timer}</div>`;
};

/* ---------- Vistas: panel ---------- */
function staffView() {
 const isA = S.user.role === 'admin';
 const T = [['socios', 'Socios'], ['pend', `Por revisar${S.pend.length ? ' (' + S.pend.length + ')' : ''}`], ['cupon', 'Validar cupón'], ...(isA ? [['datos', 'Importar / exportar'], ['users', 'Usuarios'], ['config', 'Configuración'], ['log', 'Bitácora']] : [])];
 return `${bar(`${esc(S.user.name)} · ${isA ? 'Administrador' : 'Funcionario'} · <button data-a="toChange">Cambiar clave</button> · <button data-a="logout">Salir</button>`)}
 <div class="view"><div class="row" style="justify-content:space-between"><h2>Panel de funcionarios</h2><div class="row"><button class="btn sm" data-a="toKiosk">Abrir autoservicio</button>${isA ? '<button class="btn gh sm" data-a="lockAll">Bloquear tablet</button>' : ''}</div></div>
 <div class="tabs">${T.map(([k, l]) => `<button data-a="tab" data-t="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
 <div id="tabc">${(P[tab] || P.socios)()}</div></div>${modal ? `<div class="modal" data-a="closeModalBg"><div>${modal()}</div></div>` : ''}`;
}
const P = {};
P.socios = () => {
 const all = [...S.socios.values()];
 const por = all.filter(s => { const d = days(s.vence); return d !== null && d >= 0 && d <= 30; }).length, ven = all.filter(s => { const d = days(s.vence); return d !== null && d < 0; }).length;
 const F = { todos: () => true, porv: s => { const d = days(s.vence); return d !== null && d >= 0 && d <= 30; }, venc: s => { const d = days(s.vence); return d !== null && d < 0; }, ofer: s => s.ofertas, sinv: s => !s.vence };
 const qq = q.toLowerCase(); const qr = cleanRut(q);
 const rows = all.filter(F[filt]).filter(s => !qq || `${s.nom} ${s.ape} ${s.mail} ${s.num}`.toLowerCase().includes(qq) || (qr.length > 3 && cleanRut(s.rut).includes(qr))).sort((a, b) => `${a.ape}${a.nom}`.localeCompare(`${b.ape}${b.nom}`));
 const shown = rows.slice(0, 200);
 return `<div style="display:grid;gap:16px;padding-top:16px"><div class="kpi"><div><b>${all.length}</b><span>socios en la base</span></div><div class="hot"><b>${por}</b><span>vencen en 30 días</span></div><div><b>${ven}</b><span>vencidos</span></div><div><b>${all.filter(s => s.ofertas).length}</b><span>aceptan ofertas</span></div><div><b>${all.filter(s => !s.vence).length}</b><span>sin vencimiento cargado</span></div></div>
 <div class="row" style="justify-content:space-between"><div class="flt">${[['todos', 'Todos'], ['porv', 'Vencen pronto'], ['venc', 'Vencidos'], ['ofer', 'Aceptan ofertas'], ['sinv', 'Sin vencimiento']].map(([k, l]) => `<button data-a="filt" data-f="${k}" aria-pressed="${filt === k}">${l}</button>`).join('')}</div>
 <input id="q" placeholder="Buscar nombre, RUT, correo o N°" value="${esc(q)}" style="max-width:300px"></div>
 ${all.length ? `<div class="tw"><table><thead><tr><th>Socio</th><th>RUT</th><th>N°</th><th>Vence</th><th>Contacto</th><th>Cupón</th></tr></thead><tbody>
 ${shown.map(s => { const d = days(s.vence); return `<tr class="click" data-a="openSocio" data-r="${esc(cleanRut(s.rut))}"><td><b>${esc(s.nom)} ${esc(s.ape)}</b><br><span class="note">${esc(TIPOS[s.tipo] || '')}</span></td><td>${esc(s.rut)}</td><td>${esc(s.num || '')}</td><td>${s.vence ? `<span class="tag ${d < 0 || d <= 30 ? 'r' : 'g'}">${esc(fmtS(s.vence))}${d < 0 ? ' · vencido' : d <= 30 ? ` · ${d} días` : ''}</span>` : '<span class="tag">Por cargar</span>'}</td><td>${esc(s.mail)}${s.mailOk ? '' : ' <span class="tag">sin confirmar</span>'}<br><span class="note">${esc(s.tel)}${s.ofertas ? ' · acepta ofertas' : ''}</span></td><td>${s.cup ? `${esc(s.cup)}${s.cupSent ? '' : ' <span class="tag r">no enviado</span>'}<br><span class="note">otro desde ${esc(fmt(nextCup(s)))}</span>` : '<span class="note">—</span>'}</td></tr>`; }).join('') || '<tr><td colspan="6">Sin resultados</td></tr>'}
 </tbody></table></div>${rows.length > 200 ? `<p class="note">Mostrando 200 de ${rows.length}. Use el buscador.</p>` : ''}
 <div class="row"><button class="btn sm" data-a="copyMails">Copiar correos de esta lista</button><span class="note">En "Aceptan ofertas" y "Todos" solo copia a quienes autorizaron ofertas. En vencimientos copia a todos (aviso de servicio).</span></div>`
 : '<div class="card"><h3>La base está vacía</h3><p>Los socios aparecen aquí cuando se registran en el autoservicio. El administrador también puede importar el libro del club desde Excel.</p></div>'}</div>`;
};
P.pend = () => `<div style="display:grid;gap:12px;padding-top:16px">${S.pend.length ? S.pend.map(p => { const o = p.old; return `<div class="card"><b>${esc(p.rec.rut)} · ${esc(p.why)}</b>
 <div class="tw"><table><thead><tr><th>Campo</th><th>Antes</th><th>Nuevo</th></tr></thead><tbody>${[['nom', 'Nombres'], ['ape', 'Apellidos'], ['tel', 'Teléfono'], ['mail', 'Correo']].map(([k, l]) => `<tr><td>${l}</td><td>${esc(o ? o[k] : '—')}</td><td${o && o[k] !== p.rec[k] ? ' style="color:#b4231a;font-weight:600"' : ''}>${esc(p.rec[k])}</td></tr>`).join('')}</tbody></table></div>
 <span class="note">Recibido ${esc(p.at)} · correo nuevo ${p.rec.mailOk ? 'confirmado' : 'sin confirmar'}</span>
 <div class="row"><button class="btn sm" data-a="pendOk" data-id="${esc(p.id)}">Aprobar y guardar</button><button class="btn gh sm" data-a="pendNo" data-id="${esc(p.id)}">Rechazar</button></div></div>`; }).join('') : '<p class="mut">No hay cambios por revisar.</p>'}</div>`;
P.cupon = () => `<div style="display:grid;gap:14px;padding-top:16px;max-width:620px"><p class="mut">Escriba el código que muestra el socio para saber si es real.</p>
 <div class="row"><input id="vc" placeholder="CTV-XXXXXX" autocomplete="off" autocapitalize="characters" style="max-width:260px;text-transform:uppercase" value="${esc(valRes ? valRes.code : '')}"><button class="btn" data-a="validate">Validar</button></div>
 ${valRes ? `<div class="res ${valRes.ok ? 'good' : ''}"><b class="${valRes.ok ? 'ok' : 'err'}" style="font-size:20px">${esc(valRes.title)}</b><p class="note">${esc(valRes.msg)}</p></div>` : ''}</div>`;
P.datos = () => `<div style="display:grid;gap:16px;padding-top:16px">
 <div class="card"><h3>Importar libro del club (Excel)</h3><p>El archivo debe tener una fila de títulos. Se reconocen las columnas: <b>RUT</b> (obligatoria), <b>N° socio</b>, <b>Tipo</b>, <b>Vencimiento</b>, y opcionalmente <b>Nombre</b>, <b>Apellido</b>, <b>Teléfono</b>, <b>Correo</b>. Si el socio ya existe solo se actualizan N°, tipo y vencimiento, y los datos de contacto que estén vacíos.</p>
 <label class="btn" style="width:max-content;display:inline-flex;align-items:center">Elegir archivo .xlsx o .csv<input type="file" id="impFile" accept=".xlsx,.xls,.csv" hidden></label><div id="impRes"></div></div>
 <div class="card"><h3>Exportar a Excel</h3><p>Descarga todos los socios en un Excel sin cifrar. Úselo solo cuando lo necesite y bórrelo después.</p><div class="row"><button class="btn sm" data-a="exportX" data-w="all">Todos los socios</button><button class="btn gh sm" data-a="exportX" data-w="ofer">Solo quienes aceptan ofertas</button></div></div>
 <div class="card"><h3>Respaldo cifrado</h3><p>Guarda una copia cifrada de toda la base (socios, usuarios y bitácora). Guárdela en un pendrive o en el computador del club al menos una vez por semana. Para restaurarla se necesita la clave de un administrador.</p><div class="row"><button class="btn sm" data-a="backup">Descargar respaldo</button></div>${S.cfg.lastBackup ? `<p class="note">Último respaldo: ${esc(S.cfg.lastBackup)}</p>` : '<p class="err">Todavía no se ha hecho ningún respaldo.</p>'}</div></div>`;
P.users = () => `<div style="display:grid;gap:16px;padding-top:16px"><div class="tw"><table><thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th></th></tr></thead><tbody>${S.users.map(u => `<tr><td>${esc(u.name)}${u.must ? ' <span class="tag">clave temporal</span>' : ''}</td><td>${esc(u.u)}</td><td>${u.role === 'admin' ? 'Administrador' : 'Funcionario'}</td><td style="text-align:right">${u.u === S.user.u ? '<span class="note">usted</span>' : `<button class="btn gh sm" data-a="userReset" data-u="${esc(u.u)}">Nueva clave</button> <button class="btn gh sm" data-a="userDel" data-u="${esc(u.u)}">Eliminar</button>`}</td></tr>`).join('')}</tbody></table></div>
 <div class="card"><h3>Agregar usuario</h3><div class="grid"><label>Nombre<input id="nuName" autocomplete="off"></label><label>Usuario<input id="nuUser" autocomplete="off" autocapitalize="none"></label><label>Rol<select id="nuRole"><option value="staff">Funcionario</option><option value="admin">Administrador</option></select></label></div>
 <p class="note">Se genera una clave temporal que el usuario debe cambiar al entrar.</p><div class="err" id="e"></div><button class="btn sm" data-a="userAdd" style="width:max-content">Crear usuario</button></div></div>`;
P.config = () => `<div style="display:grid;gap:16px;padding-top:16px;max-width:760px"><div class="card"><h3>Envío de correos (Gmail del club)</h3>
 <p>Pegue aquí la dirección y la llave que entrega el script instalado en clubdetirovitacura@gmail.com (ver guía).</p>
 <label>Dirección del script<input id="cfUrl" autocomplete="off" autocapitalize="none" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(S.cfg.mailUrl || '')}"></label>
 <label>Llave secreta<input id="cfKey" type="password" autocomplete="off" value="${esc(S.cfg.mailKey || '')}"></label>
 <div class="row"><button class="btn sm" data-a="cfgSave">Guardar</button><button class="btn gh sm" data-a="cfgTest">Enviar correo de prueba</button></div><div id="cfgRes"></div></div>
 <div class="card"><h3>Seguridad</h3><p class="note">Base cifrada con AES-256-GCM. Claves protegidas con PBKDF2 (${PBKDF2_IT.toLocaleString('es-CL')} iteraciones). ${MAX_FAILS} intentos fallidos bloquean el acceso ${LOCK_MIN} minutos. El panel se cierra tras ${IDLE_STAFF / 60} minutos sin uso.</p></div></div>`;
P.log = () => `<div style="display:grid;gap:12px;padding-top:16px"><p class="mut">Últimos 200 registros. La bitácora no se puede borrar desde la app.</p><div id="logList" class="tw"><p style="padding:12px">Cargando…</p></div></div>`;

const M = {};
M.socio = r => () => `<h3>${esc(r.nom)} ${esc(r.ape)}</h3><p class="note">${esc(r.rut)} · actualizado ${esc(fmtS(r.act))} · términos v${esc(r.cons?.v || '?')} aceptados ${esc(r.cons?.f || '')}</p>
 <div class="grid"><label>Nombres<input id="mNom" value="${esc(r.nom)}"></label><label>Apellidos<input id="mApe" value="${esc(r.ape)}"></label><label>Teléfono<input id="mTel" type="tel" value="${esc(r.tel)}"></label><label>Correo<input id="mMail" type="email" value="${esc(r.mail)}"></label>
 <label>N° de socio<input id="mNum" value="${esc(r.num || '')}"></label><label>Tipo<select id="mTipo">${TIPOS.map((t, i) => `<option value="${i}" ${+r.tipo === i ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Vencimiento<input id="mVen" type="date" value="${esc(r.vence || '')}"></label>
 <label>Acepta ofertas<select id="mOf"><option value="1" ${r.ofertas ? 'selected' : ''}>Sí</option><option value="0" ${r.ofertas ? '' : 'selected'}>No</option></select></label></div>
 <div class="err" id="me"></div><div class="row"><button class="btn sm" data-a="socioSave">Guardar cambios</button><button class="btn gh sm" data-a="closeModal">Cerrar</button>${r.cup && !r.cupSent ? '<button class="btn gh sm" data-a="cupResend">Reenviar cupón</button>' : ''}${S.user.role === 'admin' ? '<button class="btn gh sm" data-a="socioDel" style="margin-left:auto;color:#b4231a;border-color:#b4231a">Eliminar socio</button>' : ''}</div>`;
M.confirm = (title, text, act, data) => () => `<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="row"><button class="btn sm" data-a="${act}" data-x="${esc(data || '')}">Sí, continuar</button><button class="btn gh sm" data-a="closeModal">Cancelar</button></div>`;
M.temp = (name, user, pass) => () => `<h3>Clave temporal de ${esc(name)}</h3><p>Entréguesela en persona. Deberá cambiarla al entrar.</p><p>Usuario: <b>${esc(user)}</b></p><div class="recov">${esc(pass)}</div><button class="btn sm" data-a="closeModal">Listo</button>`;

/* ---------- Render ---------- */
let curSocio = null;
function render() {
 let h;
 if (view === 'kiosk') h = K[step](); else if (view === 'staff') h = staffView(); else h = V[view] ? V[view]() : '';
 app.innerHTML = h; armIdle();
 if (view === 'staff' && tab === 'log') fillLog();
 const f = app.querySelector('.view input:not([type=checkbox]):not([type=file])');
 if (f && !f.value && !(view === 'staff' && !modal) && !(view === 'kiosk' && step === 'home')) f.focus({ preventScroll: true });
}
async function fillLog() { const L = await readLog(); const el = $('#logList'); if (el) el.innerHTML = `<table><tbody>${L.map(l => `<tr><td>${esc(l.t)}</td><td>${esc(l.who)}</td><td style="white-space:normal">${esc(l.q)}</td></tr>`).join('') || '<tr><td>Sin registros</td></tr>'}</tbody></table>`; }
const err = m => { const e = $('#e') || $('#me'); if (e) e.textContent = m; };
const val = id => (document.getElementById(id)?.value || '').trim();
function go(v, s) { view = v; if (s) step = s; render(); }
function kioskReset() { draft = {}; step = 'home'; if (view === 'kiosk') render(); }
function collect() { for (const k of ['nom', 'ape', 'tel', 'mail']) { const el = document.getElementById('f_' + k); if (el) draft[k] = el.value.trim(); } const c1 = $('#c1'), c2 = $('#c2'); if (c1) draft.c1 = c1.checked; if (c2) draft.ofertas = c2.checked; }
function logout() { S.user = null; modal = null; valRes = null; q = ''; go(S.dek ? 'kiosk' : 'locked', 'home'); }
let busy = false;
async function withBusy(fn) { if (busy) return; busy = true; try { await fn(); } catch (e) { console.error(e); err('Ocurrió un error: ' + e.message); } finally { busy = false; } }

/* ---------- Acciones ---------- */
const A = {};
// Configuración inicial
A.doSetup = async () => {
 const name = val('sName'), u = val('sUser').toLowerCase(), p = $('#sPass').value, p2 = $('#sPass2').value;
 if (!name || !u) return err('Complete nombre y usuario.'); if (p.length < 10) return err('La clave debe tener al menos 10 caracteres.'); if (p !== p2) return err('Las claves no coinciden.');
 err('Creando base cifrada…');
 S.dek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
 const recov = Array.from({ length: 5 }, () => rndStr(5)).join('-');
 await dbPut('users', { u, name, role: 'admin', must: false, ...(await wrapFor(S.dek, p)) });
 await dbPut('users', { u: '__recovery', ...(await wrapFor(S.dek, recov.replace(/-/g, ''))) });
 S.cfg = { created: nowTxt() }; await saveCfg(); await dbPut('meta', { v: 1, created: nowTxt() }, 'init');
 await loadAll(); S.user = S.users.find(x => x.u === u); await log('Base creada');
 draft = { recov }; go('recovery');
};
A.recDone = () => { if (!$('#recOk').checked) return err('Marque la casilla para confirmar que guardó el código.'); draft = {}; tab = 'config'; go('staff'); toast('Configure ahora el envío de correos'); };
// Acceso
A.toLogin = () => go('login');
A.loginBack = () => go(S.dek ? 'kiosk' : 'locked', 'home');
A.doLogin = async () => {
 if (lockedFor()) return render();
 const u = val('lUser').toLowerCase(), p = $('#lPass').value; if (!u || !p) return err('Escriba usuario y clave.');
 err('Verificando…');
 const rec = await dbGet('users', u);
 let dek = null; if (rec && u !== '__recovery') { try { dek = await unwrapWith(rec, p); } catch { } }
 if (!dek) { failOnce(); await new Promise(r => setTimeout(r, 600)); if (S.dek) { S.user = null; await log(`Intento fallido de acceso (${u})`); } return lockedFor() ? render() : err('Usuario o clave incorrectos.'); }
 failsSet({ n: 0, until: 0 });
 if (!S.dek) { S.dek = dek; await loadAll(); }
 S.user = S.users.find(x => x.u === u); await log('Ingresó al panel');
 tab = 'socios'; go(S.user.must ? 'changepw' : 'staff');
};
A.toRecover = () => go('recover');
A.doRecover = async () => {
 if (lockedFor()) return err(`Bloqueado. Espere ${lockedFor()} min.`);
 const code = val('rCode').toUpperCase().replace(/[^A-Z0-9]/g, ''), u = val('rUser').toLowerCase(), p = $('#rPass').value;
 if (!code || !u) return err('Complete todos los campos.'); if (p.length < 10) return err('La clave debe tener al menos 10 caracteres.');
 err('Verificando…'); const rec = await dbGet('users', '__recovery'); let dek = null; try { dek = await unwrapWith(rec, code); } catch { }
 if (!dek) { failOnce(); return err('Código de recuperación incorrecto.'); }
 failsSet({ n: 0, until: 0 }); S.dek = dek; const ex = await dbGet('users', u);
 await dbPut('users', { u, name: ex ? ex.name : 'Administrador', role: 'admin', must: false, ...(await wrapFor(S.dek, p)) });
 await loadAll(); S.user = S.users.find(x => x.u === u); await log(`Acceso de administrador recuperado con código (${u})`); tab = 'socios'; go('staff'); toast('Clave de administrador restablecida');
};
A.toChange = () => go('changepw');
A.toStaff = () => go('staff');
A.doChange = async () => {
 const p = $('#cPass').value, p2 = $('#cPass2').value, min = S.user.role === 'admin' ? 10 : 8;
 if (p.length < min) return err(`Mínimo ${min} caracteres.`); if (p !== p2) return err('Las claves no coinciden.');
 const rec = await dbGet('users', S.user.u); Object.assign(rec, await wrapFor(S.dek, p), { must: false }); await dbPut('users', rec); S.user.must = false; await log('Cambió su clave'); toast('Clave actualizada'); go('staff');
};
A.logout = () => { log('Salió del panel'); logout(); };
A.lockAll = () => { modal = M.confirm('Bloquear tablet', 'Se cerrará el autoservicio hasta que un funcionario ingrese con su clave.', 'doLockAll'); render(); };
A.doLockAll = async () => { await log('Bloqueó la tablet'); S.dek = null; S.user = null; S.socios.clear(); S.pend = []; S.cfg = {}; modal = null; go('locked'); };
A.toKiosk = async () => { await log('Abrió el autoservicio'); S.user = null; modal = null; valRes = null; q = ''; draft = {}; go('kiosk', 'home'); };
// Panel
A.tab = t => { tab = t.dataset.t; valRes = null; render(); };
A.filt = t => { filt = t.dataset.f; render(); };
A.openSocio = t => { curSocio = S.socios.get(t.dataset.r); if (!curSocio) return; modal = M.socio(curSocio); render(); };
A.closeModal = () => { modal = null; render(); };
A.closeModalBg = (t, e) => { if (e.target === t) A.closeModal(); };
A.socioSave = async () => {
 const r = curSocio, mail = val('mMail').toLowerCase();
 if (!val('mNom') || !val('mApe')) return err('Nombre y apellido son obligatorios.'); if (!mailOk(mail)) return err('Correo no válido.');
 if (mail !== r.mail) r.mailOk = false;
 Object.assign(r, { nom: val('mNom'), ape: val('mApe'), tel: val('mTel'), mail, num: val('mNum'), tipo: +val('mTipo'), vence: val('mVen'), ofertas: val('mOf') === '1' });
 await saveSocio(r); await log(`Editó ficha ${r.rut}`); modal = null; render(); toast('Ficha guardada');
};
A.socioDel = () => { modal = M.confirm('Eliminar socio', `Se borrarán todos los datos de ${curSocio.nom} ${curSocio.ape} (${curSocio.rut}). Úselo cuando el socio lo pida. No se puede deshacer.`, 'doSocioDel'); render(); };
A.doSocioDel = async () => { const r = curSocio; await delSocio(r); await log(`Eliminó al socio ${r.rut} (solicitud de eliminación)`); modal = null; render(); toast('Socio eliminado'); };
A.cupResend = async () => { const r = curSocio; err('Enviando…'); try { await sendMail({ type: 'coupon', to: r.mail, name: r.nom, code: r.cup, pct: DESC }); r.cupSent = true; await saveSocio(r); await log(`Reenvió cupón a ${maskMail(r.mail)}`); modal = null; render(); toast('Cupón enviado'); } catch (e) { err('No se pudo enviar: ' + e.message); } };
A.copyMails = async () => {
 const all = [...S.socios.values()], F = { todos: s => s.ofertas, ofer: s => s.ofertas, porv: s => { const d = days(s.vence); return d !== null && d >= 0 && d <= 30; }, venc: s => { const d = days(s.vence); return d !== null && d < 0; }, sinv: s => s.ofertas && !s.vence };
 const list = all.filter(F[filt]).map(s => s.mail).filter(Boolean); const txt = list.join(', ');
 try { await navigator.clipboard.writeText(txt); toast(`${list.length} correos copiados`); await log(`Copió ${list.length} correos (filtro ${filt})`); } catch { toast('No se pudo copiar'); }
};
A.pendOk = async t => {
 const p = S.pend.find(x => x.id === t.dataset.id); if (!p) return;
 const k = cleanRut(p.rec.rut), old = S.socios.get(k); const r = old ? Object.assign(old, p.rec, { num: old.num, tipo: old.tipo, vence: old.vence, cup: old.cup, cupAt: old.cupAt, cupSent: old.cupSent }) : p.rec;
 await saveSocio(r); await delPend(p); await log(`Aprobó cambio de ${r.rut}`);
 let msg = 'Aprobado y guardado';
 if (r.mailOk) { const c = await deliverCoupon(r); msg += c === 'ok' ? '. Cupón enviado por correo.' : c === 'pend' ? '. No se pudo enviar el cupón; reenvíelo desde la ficha.' : '. Ya tuvo cupón este año.'; }
 render(); toast(msg);
};
A.pendNo = async t => { const p = S.pend.find(x => x.id === t.dataset.id); if (!p) return; await delPend(p); await log(`Rechazó cambio de ${p.rec.rut}`); render(); toast('Rechazado, no se guardó'); };
A.validate = async () => {
 const c = val('vc').toUpperCase().replace(/\s/g, ''); const r = c && [...S.socios.values()].find(x => x.cup === c);
 valRes = r ? { code: c, ok: true, title: `Código real · ${DESC}% de descuento`, msg: `Pertenece a ${r.nom} ${r.ape} (${r.rut}). Emitido el ${fmtS(r.cupAt)}.` } : { code: c, ok: false, title: 'Código no válido', msg: 'Este código no existe. No aplicar descuento.' };
 await log(`Validó cupón ${c || '(vacío)'}: ${r ? 'real' : 'no válido'}`); render();
};
// Usuarios
A.userAdd = async () => {
 const name = val('nuName'), u = val('nuUser').toLowerCase(), role = val('nuRole');
 if (!name || !/^[a-z0-9._-]{3,}$/.test(u)) return err('Nombre obligatorio. Usuario de al menos 3 letras o números, sin espacios.');
 if (u === '__recovery' || await dbGet('users', u)) return err('Ese usuario ya existe.');
 const pass = rndStr(4) + '-' + rndStr(4); await dbPut('users', { u, name, role, must: true, ...(await wrapFor(S.dek, pass)) });
 S.users = (await dbAll('users')).filter(x => x.u !== '__recovery'); await log(`Creó usuario ${u} (${role === 'admin' ? 'administrador' : 'funcionario'})`);
 modal = M.temp(name, u, pass); render();
};
A.userReset = async t => { const rec = await dbGet('users', t.dataset.u); const pass = rndStr(4) + '-' + rndStr(4); Object.assign(rec, await wrapFor(S.dek, pass), { must: true }); await dbPut('users', rec); S.users = (await dbAll('users')).filter(x => x.u !== '__recovery'); await log(`Asignó clave temporal a ${rec.u}`); modal = M.temp(rec.name, rec.u, pass); render(); };
A.userDel = t => { modal = M.confirm('Eliminar usuario', `El usuario ${t.dataset.u} dejará de tener acceso de inmediato.`, 'doUserDel', t.dataset.u); render(); };
A.doUserDel = async t => { const u = t.dataset.x; const rest = S.users.filter(x => x.u !== u); if (!rest.some(x => x.role === 'admin')) { modal = null; render(); return toast('Debe quedar al menos un administrador'); } await dbDel('users', u); S.users = rest; await log(`Eliminó usuario ${u}`); modal = null; render(); toast('Usuario eliminado'); };
// Configuración
A.cfgSave = async () => { const url = val('cfUrl'); if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) { $('#cfgRes').innerHTML = '<p class="err">La dirección debe ser del tipo https://script.google.com/macros/s/…/exec</p>'; return; } S.cfg.mailUrl = url; S.cfg.mailKey = val('cfKey'); await saveCfg(); await log('Actualizó configuración de correo'); $('#cfgRes').innerHTML = '<p class="ok">Guardado.</p>'; };
A.cfgTest = async () => { const el = $('#cfgRes'); el.innerHTML = '<p class="note">Enviando…</p>'; try { const j = await sendMail({ type: 'test' }); el.innerHTML = `<p class="ok">Correo de prueba enviado a ${esc(j.to || 'la cuenta del club')}. Revise la bandeja.</p>`; } catch (e) { el.innerHTML = `<p class="err">No funcionó: ${esc(e.message)}. Revise la dirección, la llave y la conexión a internet.</p>`; } };
// Exportar / respaldo
async function loadXLSX() { if (window.XLSX) return; await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = XLSX_URL; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el lector de Excel (¿sin internet?)')); document.head.append(s); }); }
async function saveFile(blob, name) {
 const file = new File([blob], name, { type: blob.type });
 if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
 const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
A.exportX = async t => withBusy(async () => {
 await loadXLSX(); const w = t.dataset.w;
 const rows = [...S.socios.values()].filter(s => w === 'all' || s.ofertas).map(s => ({ RUT: s.rut, Nombres: s.nom, Apellidos: s.ape, Teléfono: s.tel, Correo: s.mail, 'Correo confirmado': s.mailOk ? 'Sí' : 'No', 'N° socio': s.num || '', Tipo: TIPOS[s.tipo] || '', Vencimiento: s.vence || '', 'Acepta ofertas': s.ofertas ? 'Sí' : 'No', 'Actualizado': s.act || '', 'Términos aceptados': s.cons ? `v${s.cons.v} ${s.cons.f}` : '', Cupón: s.cup || '', 'Fecha cupón': s.cupAt || '' }));
 const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Socios');
 const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
 await saveFile(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `socios-${w === 'all' ? 'todos' : 'ofertas'}-${iso(todayD())}.xlsx`);
 await log(`Exportó a Excel ${rows.length} socios (${w === 'all' ? 'todos' : 'ofertas'})`);
});
A.backup = async () => withBusy(async () => {
 const data = { app: 'socios-ctv', v: 1, at: nowTxt() }; for (const st of ['users', 'socios', 'pend', 'log']) data[st] = await dbAll(st);
 data.meta = { cfg: await dbGet('meta', 'cfg'), init: await dbGet('meta', 'init') };
 await saveFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), `respaldo-socios-ctv-${iso(todayD())}.json`);
 S.cfg.lastBackup = nowTxt(); await saveCfg(); await log('Descargó respaldo cifrado'); render();
});
async function restoreBackup(file) {
 const d = JSON.parse(await file.text()); if (d.app !== 'socios-ctv') throw new Error('El archivo no es un respaldo de esta app');
 for (const st of ['users', 'socios', 'pend', 'log']) { await dbClear(st); for (const x of d[st] || []) await dbPut(st, x); }
 await dbPut('meta', d.meta.cfg, 'cfg'); await dbPut('meta', d.meta.init || { v: 1 }, 'init');
}
// Importar
const normH = h => String(h || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
function pickCol(hs, keys) { return hs.findIndex(h => keys.some(k => h.includes(k))); }
function toISODate(v) {
 if (v == null || v === '') return '';
 if (v instanceof Date && !isNaN(v)) return iso(v);
 if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
 const s = String(v).trim(); let m;
 if ((m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
 if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
 return '';
}
function tipoIdx(v) { const n = normH(v); if (!n) return null; const i = TIPOS.findIndex(t => normH(t).includes(n) || n.includes(normH(t).replace('socio', ''))); return i >= 0 ? i : TIPOS.length - 1; }
async function importFile(file) {
 await loadXLSX(); const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true }); const sh = wb.Sheets[wb.SheetNames[0]];
 const rows = XLSX.utils.sheet_to_json(sh, { header: 1, raw: true, defval: '' }); if (rows.length < 2) throw new Error('El archivo no tiene filas');
 const hs = rows[0].map(normH);
 const c = { rut: pickCol(hs, ['rut']), num: pickCol(hs, ['nsocio', 'numero', 'nro', 'n']), tipo: pickCol(hs, ['tipo', 'categoria']), ven: pickCol(hs, ['venc', 'expir', 'hasta']), nom: pickCol(hs, ['nombre']), ape: pickCol(hs, ['apellido']), tel: pickCol(hs, ['telef', 'celular', 'fono', 'movil']), mail: pickCol(hs, ['correo', 'mail', 'email']) };
 if (c.rut < 0) throw new Error('No encontré una columna llamada RUT');
 if (c.num === c.rut) c.num = -1;
 let nuevos = 0, act = 0, malos = 0;
 for (const row of rows.slice(1)) {
  const rut = row[c.rut]; if (!rut) continue; if (!rutOk(rut)) { malos++; continue; }
  const k = cleanRut(rut); const g = i => i >= 0 ? String(row[i] ?? '').trim() : '';
  let r = S.socios.get(k);
  if (!r) { r = { rut: fmtRut(rut), nom: g(c.nom), ape: g(c.ape), tel: g(c.tel), mail: g(c.mail).toLowerCase(), ofertas: false, mailOk: false, act: '', origen: 'libro' }; nuevos++; } else act++;
  if (c.num >= 0 && g(c.num)) r.num = g(c.num);
  if (c.tipo >= 0 && g(c.tipo)) r.tipo = tipoIdx(g(c.tipo));
  if (c.ven >= 0) { const d = toISODate(row[c.ven]); if (d) r.vence = d; }
  for (const [f, i] of [['nom', c.nom], ['ape', c.ape], ['tel', c.tel], ['mail', c.mail]]) if (!r[f] && g(i)) r[f] = f === 'mail' ? g(i).toLowerCase() : g(i);
  await saveSocio(r);
 }
 await log(`Importó libro: ${nuevos} nuevos, ${act} actualizados, ${malos} RUT inválidos`);
 return { nuevos, act, malos };
}

// Kiosko
A.kStart = () => { draft = {}; step = 'rut'; render(); };
A.kCancel = () => kioskReset();
A.kBack = t => { collect(); step = t.dataset.to; render(); };
A.kTerms = () => { collect(); step = 'terms'; render(); };
A.kAccept = () => { draft.c1 = true; step = 'cons'; render(); };
A.kRut = async () => {
 const r = val('kRut'); if (!rutOk(r)) return err('Ese RUT no es válido. Revisa el dígito verificador.');
 draft.rut = fmtRut(r); draft.verOld = false; const old = S.socios.get(cleanRut(r)); draft.old = old || null;
 if (old && mailOk(old.mail)) {
  draft.oldCode = rndDigits(6); draft.wait = 'Enviando código a tu correo registrado…'; step = 'sending'; render();
  try { await sendMail({ type: 'verify', to: old.mail, name: old.nom, code: draft.oldCode }); step = 'verify'; }
  catch { toast('No pudimos enviar el código. Llena tus datos y el personal los revisará.'); step = 'datos'; }
 } else step = 'datos';
 render();
};
A.kVerify = () => { if (val('kCod') !== draft.oldCode) return err('Código incorrecto.'); const o = draft.old; Object.assign(draft, { nom: o.nom, ape: o.ape, tel: o.tel, mail: o.mail, ofertas: o.ofertas, verOld: true }); step = 'datos'; render(); };
A.kNoMail = () => { draft.verOld = false; step = 'datos'; render(); };
A.kDatos = () => {
 collect(); if (!draft.nom || !draft.ape) return err('Falta tu nombre y apellido.');
 if (cleanTel(draft.tel).length < 8) return err('Revisa tu teléfono.'); if (!mailOk(draft.mail)) return err('Revisa tu correo.');
 draft.mail = draft.mail.toLowerCase(); step = 'cons'; render();
};
A.kCons = () => { collect(); if (!draft.c1) return err('Necesitamos tu autorización para guardar los datos.'); step = 'rev'; render(); };
async function sendMailCode() { draft.mcode = rndDigits(6); await sendMail({ type: 'verify', to: draft.mail, name: draft.nom, code: draft.mcode }); }
A.kConfirm = async () => withBusy(async () => {
 draft.wait = 'Enviando código de confirmación a tu correo…'; step = 'sending'; render();
 try { await sendMailCode(); step = 'mailv'; } catch { draft.mailFail = true; await finish(false); return; }
 render();
});
A.kResend = async () => withBusy(async () => { try { await sendMailCode(); toast('Código reenviado'); } catch { err('No pudimos enviar el correo. Puedes terminar sin descuento.'); } });
A.kMailOk = async () => withBusy(async () => { if (val('kMc') !== draft.mcode) return err('Código incorrecto. Revisa el último correo que te llegó.'); draft.wait = 'Guardando tus datos…'; step = 'sending'; render(); await finish(true); });
A.kNoCode = async () => withBusy(async () => finish(false));
async function finish(mailVerified) {
 const k = cleanRut(draft.rut), old = S.socios.get(k);
 const rec = { rut: fmtRut(draft.rut), nom: draft.nom, ape: draft.ape, tel: draft.tel, mail: draft.mail, ofertas: !!draft.ofertas, mailOk: mailVerified || (old && old.mail === draft.mail && old.mailOk) || false, act: iso(todayD()), cons: { v: TERMS_V, f: nowTxt() } };
 const dup = [...S.socios.values()].find(x => cleanRut(x.rut) !== k && ((x.mail && x.mail === rec.mail) || (cleanTel(x.tel).length >= 8 && cleanTel(x.tel).slice(-8) === cleanTel(rec.tel).slice(-8))));
 await log(`Socio ${rec.rut.slice(0, 6)}… aceptó términos v${TERMS_V}${mailVerified ? ' y confirmó su correo' : ''}`);
 if ((old && !draft.verOld) || dup) {
  const ex = S.pend.find(p => cleanRut(p.rec.rut) === k); if (ex) await delPend(ex);
  await savePend({ rec, old: old ? { nom: old.nom, ape: old.ape, tel: old.tel, mail: old.mail } : null, why: dup ? `Mismo ${dup.mail === rec.mail ? 'correo' : 'teléfono'} que ${dup.nom} ${dup.ape} (${dup.rut})` : 'El RUT ya existe y no verificó el correo registrado', at: nowTxt() });
  await log(`Cambio de ${rec.rut.slice(0, 6)}… quedó por revisar`);
  draft.result = { kind: 'pend', mailOk: rec.mailOk }; step = 'done'; render(); return;
 }
 const r = old ? Object.assign(old, rec) : rec; await saveSocio(r); await log(`Socio ${r.rut.slice(0, 6)}… ${old ? 'actualizó' : 'registró'} sus datos`);
 if (!mailVerified) { draft.result = { kind: 'nocode' }; step = 'done'; render(); return; }
 const c = await deliverCoupon(r); draft.result = { kind: 'ok', cup: c, next: nextCup(r) }; step = 'done'; render();
}

/* ---------- Eventos ---------- */
app.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t) return; const f = A[t.dataset.a]; if (f) { if (t.dataset.a !== 'closeModalBg') e.preventDefault(); Promise.resolve(f(t, e)).catch(x => { console.error(x); err('Ocurrió un error: ' + x.message); }); } });
app.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') return; const b = e.target.closest('.view, .modal > div')?.querySelector('.btn:not(.gh)[data-a]'); if (b) { e.preventDefault(); b.click(); } });
app.addEventListener('input', e => { if (e.target.id === 'q') { q = e.target.value; const p = e.target.selectionStart; render(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); } });
app.addEventListener('change', async e => {
 if (e.target.id === 'impFile' && e.target.files[0]) { const out = $('#impRes'); out.innerHTML = '<p class="note">Importando…</p>'; try { const r = await importFile(e.target.files[0]); out.innerHTML = `<p class="ok">Listo: ${r.nuevos} socios nuevos, ${r.act} actualizados${r.malos ? `, ${r.malos} filas con RUT inválido omitidas` : ''}.</p>`; } catch (x) { out.innerHTML = `<p class="err">${esc(x.message)}</p>`; } e.target.value = ''; }
 if (e.target.id === 'restoreFile' && e.target.files[0]) { try { await restoreBackup(e.target.files[0]); toast('Respaldo restaurado. Ingrese con su usuario y clave.'); go('login'); } catch (x) { err(x.message); } }
});

/* ---------- Arranque ---------- */
async function boot() {
 if (!window.crypto?.subtle || !window.indexedDB) { app.innerHTML = '<div class="view"><h2>Este navegador no es compatible</h2><p>Use Safari (iPad) o Chrome (Samsung) actualizados.</p></div>'; return; }
 try { if (navigator.storage?.persist) await navigator.storage.persist(); } catch { }
 if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
 const init = await dbGet('meta', 'init');
 go(init ? 'locked' : 'setup');
}
boot();
})();
