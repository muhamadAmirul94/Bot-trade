(function () {
  const { esc, rm, api, toast } = window.SP;
  const $ = (id) => document.getElementById(id);
  $('logo').innerHTML = SP.LOGO;
  $('logout').addEventListener('click', SP.logout);
  const ROLE = { kitchen: 'Dapur', runner: 'Runner', admin: 'Admin' };
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  let data = null;

  // ---------- tab ----------
  function show(tab) {
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== tab));
    if (tab === 'report') loadReport();
    else loadOverview();
    if (/^[a-z]+$/.test(tab)) history.replaceState(null, '', `#${tab}`);
  }
  $('nav').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });

  const sw = (on, attrs) => `<button class="switch" role="switch" aria-checked="${on}" ${attrs}></button>`;

  // ---------- laporan ----------
  $('repDate').value = today();
  $('repDate').addEventListener('change', loadReport);
  async function loadReport() {
    try {
      const r = await api(`/api/admin/report?date=${$('repDate').value || today()}`);
      const k = [
        ['Jualan (selesai)', rm(r.sales_cents)],
        ['DuitNow QR', rm(r.qr_cents)],
        ['Tunai', rm(r.cash_cents)],
        ['Pesanan', `${r.orders}`],
        ['Selesai / batal', `${r.delivered} / ${r.cancelled}`],
        ['Sedang diproses', `${r.active}`],
        ['Purata masa hantar', r.avg_delivery_minutes == null ? '–' : `${r.avg_delivery_minutes} min`],
      ];
      $('kpis').innerHTML = k.map(([l, v]) => `<div class="kpi"><span class="small muted">${esc(l)}</span><b>${esc(v)}</b></div>`).join('');
      $('cashTbl').innerHTML = r.cash_by_runner.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${rm(c.cents)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Tiada kutipan tunai.</td></tr>';
      $('itemTbl').innerHTML = r.top_items.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${i.qty}</td><td class="num">${rm(i.cents)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Tiada jualan.</td></tr>';
    } catch (e) { toast(e.message); }
  }

  // ---------- data utama ----------
  async function loadOverview() {
    try { data = await api('/api/admin/overview'); } catch (e) { toast(e.message); return; }
    $('menuTbl').innerHTML = data.menu.map((m) => `<tr><td><div class="row" style="gap:8px">
        <div class="thumb sm">${m.photo ? `<img src="${esc(m.photo)}" alt="">` : SP.art.food(m)}</div>
        <div class="stack" style="gap:4px"><button class="btn small ghost" data-photo="${esc(m.code)}">Upload gambar</button>
        ${m.photo ? `<button class="btn small danger" data-unphoto="${esc(m.code)}">Guna ilustrasi</button>` : ''}</div></div></td><td>${esc(m.code)}</td><td>${esc(m.name)}${m.size ? ` (${esc(m.size)})` : ''}</td><td>${esc(m.category)}</td>
      <td class="num">${rm(m.price_cents)}</td><td>${sw(!!m.available, `data-menu="${esc(m.code)}" aria-label="Tersedia: ${esc(m.name)}"`)}</td></tr>`).join('') ||
      '<tr><td colspan="6" class="muted">Belum ada menu. Import template Excel.</td></tr>';
    $('hallTbl').innerHTML = data.halls.map((h) => `<tr><td>${esc(h.code)}</td><td>${esc(h.name)}</td><td>${esc(h.door)}</td><td class="num">${h.rows}</td>
      <td class="num">${h.seats}${h.rows ? '' : ' <span class="tag late">Tiada susun atur</span>'}</td><td>${sw(h.status === 'Aktif', `data-hall="${esc(h.code)}" aria-label="Aktif: ${esc(h.name)}"`)}</td></tr>`).join('') ||
      '<tr><td colspan="6" class="muted">Belum ada dewan. Import template Excel.</td></tr>';
    const open = new Set(data.orderable);
    $('showTbl').innerHTML = data.showings.map((s) => `<tr><td class="nowrap">${esc(s.date)}</td><td>${esc(s.hall_code)}</td><td>${esc(s.film)}</td><td>${esc(s.start)}</td><td>${esc(s.end)}</td>
      <td>${open.has(s.id) ? '<span class="tag qr">Ya</span>' : '<span class="muted small">Tidak</span>'}</td></tr>`).join('') ||
      '<tr><td colspan="6" class="muted">Tiada jadual akan datang. Import tab Jadual_Tayangan.</td></tr>';
    $('staffTbl').innerHTML = data.staff.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(ROLE[s.role])}</td><td>${esc(s.phone)}</td><td>${esc(s.shift)}</td>
      <td>${sw(!!s.active, `data-staff="${s.id}" aria-label="Aktif: ${esc(s.name)}"`)}</td></tr>`).join('') ||
      '<tr><td colspan="5" class="muted">Belum ada staff.</td></tr>';
    const f = $('setForm');
    for (const [k, v] of Object.entries(data.settings)) if (f.elements[k]) f.elements[k].value = v;
    const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    f.elements.open_time.value = hm(data.settings.open_minutes);
    f.elements.close_time.value = hm(data.settings.close_minutes);
    $('dnStatus').innerHTML = data.duitnow ? '<span class="tag qr">Sudah dimuat naik</span>' : '<span class="tag late">Belum dimuat naik</span>';
  }

  // ---------- gambar menu ----------
  // Kecilkan gambar telefon (beberapa MB) ke 800px JPEG sebelum dihantar.
  async function shrink(file) {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 800 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  }
  let photoCode = null;
  $('menuTbl').addEventListener('click', async (e) => {
    const up = e.target.closest('[data-photo]');
    const un = e.target.closest('[data-unphoto]');
    if (up) { photoCode = up.dataset.photo; $('photoFile').value = ''; $('photoFile').click(); }
    if (un) {
      try {
        await api(`/api/admin/menu/${encodeURIComponent(un.dataset.unphoto)}/photo`, { method: 'DELETE' });
        toast('Gambar dibuang. Item guna ilustrasi.');
        loadOverview();
      } catch (err) { toast(err.message); }
    }
  });
  $('photoFile').addEventListener('change', async () => {
    const f = $('photoFile').files[0];
    if (!f || !photoCode) return;
    try {
      const blob = await shrink(f);
      await api(`/api/admin/menu/${encodeURIComponent(photoCode)}/photo`, { method: 'POST', body: await blob.arrayBuffer(), raw: true, type: 'image/jpeg' });
      toast('Gambar dikemas kini.');
      loadOverview();
    } catch (err) { toast(err.message || 'Gambar tidak dapat dibaca. Cuba JPG atau PNG.'); }
  });

  document.body.addEventListener('click', async (e) => {
    const s = e.target.closest('.switch');
    if (!s) return;
    const on = s.getAttribute('aria-checked') !== 'true';
    try {
      if (s.dataset.menu) await api(`/api/admin/menu/${encodeURIComponent(s.dataset.menu)}/available`, { method: 'POST', body: { available: on } });
      if (s.dataset.hall) await api(`/api/admin/halls/${encodeURIComponent(s.dataset.hall)}/status`, { method: 'POST', body: { status: on ? 'Aktif' : 'Tutup' } });
      if (s.dataset.staff) await api(`/api/admin/staff/${s.dataset.staff}/active`, { method: 'POST', body: { active: on } });
      s.setAttribute('aria-checked', on);
    } catch (err) { toast(err.message); }
  });

  // ---------- import ----------
  async function upload(file) {
    if (!file) return;
    $('importOut').innerHTML = '<p class="muted">Mengimport…</p>';
    try {
      const buf = await file.arrayBuffer();
      const r = await api('/api/admin/import', { method: 'POST', body: buf, raw: true }).catch((e) => e.data || { ok: false, errors: [e.message], counts: {} });
      const c = r.counts || {};
      const sum = `Dewan ${c.halls || 0}, baris kerusi ${c.seat_rows || 0}, tayangan ${c.showings || 0}, menu ${c.menu || 0}, staff ${c.staff || 0}, tetapan ${c.settings || 0}`;
      $('importOut').innerHTML = (r.ok ? `<p class="ok">Import selesai: ${esc(sum)}.</p>` : '') +
        (r.errors && r.errors.length ? `<div class="error"><b>${r.errors.length} baris tidak diimport:</b><ul>${r.errors.slice(0, 50).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
    } catch (e) {
      $('importOut').innerHTML = `<p class="error">${esc(e.message)}</p>`;
    }
    $('file').value = '';
  }
  $('file').addEventListener('change', () => upload($('file').files[0]));
  const drop = $('drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); upload(e.dataTransfer.files[0]); });

  // ---------- tetapan ----------
  $('setForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    const mins = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : undefined; };
    body.open_minutes = mins(body.open_time);
    body.close_minutes = mins(body.close_time);
    delete body.open_time;
    delete body.close_time;
    try { await api('/api/admin/settings', { method: 'PUT', body }); toast('Tetapan disimpan.'); } catch (err) { toast(err.message); }
  });

  // ---------- QR ----------
  fetch('/api/admin/qr.svg', { method: 'HEAD' }).then((r) => {
    const u = r.headers.get('X-Order-Url');
    if (u) $('qrUrl').textContent = `QR membuka: ${u}`;
  }).catch(() => {});
  $('dnFile').addEventListener('change', async () => {
    const f = $('dnFile').files[0];
    if (!f) return;
    try {
      await api('/api/admin/duitnow', { method: 'POST', body: await f.arrayBuffer(), raw: true, type: f.type });
      toast('QR DuitNow dimuat naik.');
      loadOverview();
    } catch (e) { toast(e.message); }
  });

  const start = location.hash.slice(1);
  show(document.querySelector(`[data-tab="${start}"]`) ? start : 'report');
})();
