// Kunci bahagian sensitif admin: pelan dewan, tutup kerusi rosak, tambah/sunting staff & PIN.
// Satu kali sahkan kata laluan/PIN admin + kod OTP authenticator (atau kod pemulihan) membuka semua bahagian ini
// selama 10 minit (dipanjangkan setiap kali digunakan). Bar "Mod admin terbuka" tunjuk baki masa + butang kunci.
(function () {
  const { api, toast } = window.SP;
  const L = SP.t;
  const $ = (id) => document.getElementById(id);
  const MS = 10 * 60 * 1000;
  let until = 0, skew = 0, tick = null, wait = null;

  function paint() {
    const left = until - (Date.now() + skew);
    if (left <= 0) {
      $('lockBar').hidden = true;
      clearInterval(tick); tick = null;
      return;
    }
    const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
    $('lockLeft').textContent = `${m}:${String(s).padStart(2, '0')}`;
    $('lockBar').hidden = false;
  }
  function setUntil(u, serverNow) {
    until = Number(u) || 0;
    if (serverNow) skew = serverNow - Date.now();
    paint();
    if (until && !tick) tick = setInterval(paint, 1000);
  }
  async function state() {
    try {
      const st = await api('/api/admin/lock');
      setUntil(st.open ? st.until : 0);
      return st;
    } catch { return { open: false, totp: true }; }
  }

  // Pulang true bila terbuka (sudah terbuka, atau admin sahkan PIN + OTP), false bila dibatalkan.
  function unlock() {
    return new Promise(async (resolve) => {
      const st = await state();
      if (st.open) return resolve(true);
      if (wait) wait(false);
      const f = $('hlockForm');
      f.reset();
      $('hlockErr').hidden = true;
      $('hlockNoTotp').hidden = !!st.totp;
      f.querySelectorAll('input').forEach((i) => { i.disabled = !st.totp; });
      $('hlockGo').disabled = !st.totp;
      wait = resolve;
      $('hlock').hidden = false;
      if (st.totp) f.pin.focus();
    });
  }
  const done = (ok) => { $('hlock').hidden = true; if (wait) { const r = wait; wait = null; r(ok); } };
  $('hlockCancel').addEventListener('click', () => done(false));
  $('hlock').addEventListener('click', (e) => { if (e.target === $('hlock')) done(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('hlock').hidden) { e.preventDefault(); done(false); } });
  $('hlockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    $('hlockGo').disabled = true;
    try {
      const r = await api('/api/admin/unlock', { method: 'POST', body: { pin: f.pin.value, code: f.code.value.trim() } });
      setUntil(r.until);
      done(true);
    } catch (err) {
      $('hlockErr').textContent = err.message;
      $('hlockErr').hidden = false;
      if (err.data && err.data.code === 'otp') { f.code.value = ''; f.code.focus(); }
    } finally { $('hlockGo').disabled = false; }
  });

  // Jalankan panggilan API; jika pelayan kata terkunci, minta PIN + OTP dan cuba sekali lagi.
  async function guard(fn) {
    try {
      const out = await fn();
      if (until) setUntil(Date.now() + skew + MS);
      return out;
    } catch (e) {
      if (!e.data || e.data.code !== 'locked') throw e;
      setUntil(0);
      if (!(await unlock())) throw new Error(L('Perlu sahkan PIN dan kod OTP admin.'));
      return fn();
    }
  }

  $('lockNow').addEventListener('click', async () => {
    try { await api('/api/admin/lock', { method: 'POST', body: {} }); } catch { /* abaikan */ }
    setUntil(0);
    const ed = $('hed');
    if (ed && !ed.hidden) ed.hidden = true;
    const sd = $('sted');
    if (sd && !sd.hidden) sd.hidden = true;
    toast(L('Dikunci. PIN dan OTP diperlukan semula.'));
  });

  window.SP_unlock = unlock;
  window.SP_unlockCancel = () => { if (!$('hlock').hidden) done(false); };
  window.SP_guard = guard;
  state();
  setInterval(() => { if (until) state(); }, 60000); // segerak dengan pelayan (editor pelan pun memanjangkan masa)
})();
