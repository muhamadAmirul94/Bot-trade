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
    if (tab === 'history') loadHistory();
    if (/^[a-z]+$/.test(tab)) history.replaceState(null, '', `#${tab}`);
  }
  $('nav').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });

  const sw = (on, attrs) => `<button class="switch" role="switch" aria-checked="${on}" ${attrs}></button>`;

  // ---------- laporan ----------
  $('repDate').value = today();
  $('repDate').addEventListener('change', loadReport);
  $('repPrint').addEventListener('click', printReport);
  let cinemaName = '';
  api('/api/public/info').then((d) => { cinemaName = d.cinema || ''; }).catch(() => {});

  // Laporan harian untuk dicetak (A4, hitam putih, dengan ruang tandatangan).
  async function printReport() {
    const date = $('repDate').value || today();
    let r;
    try { r = await api(`/api/admin/report?date=${date}`); } catch (e) { toast(e.message); return; }
    const [y, m, d] = date.split('-').map(Number);
    const day = new Date(y, m - 1, d).toLocaleDateString('ms-MY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const now = new Date().toLocaleString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    const hm = (ts) => new Date(ts).toLocaleTimeString('ms-MY', { hour: 'numeric', minute: '2-digit' });
    const qty = r.items.reduce((a, i) => a + i.qty, 0);
    const row = (l, v, cls = '') => `<tr class="${cls}"><td>${esc(l)}</td><td class="num">${esc(v)}</td></tr>`;
    $('printRep').innerHTML = `
      <header class="pr-head">
        <div><div class="pr-brand">${esc(cinemaName || 'Menu Wayang')}</div><h1>Laporan Jualan Harian</h1><div class="pr-date">${esc(day)}</div></div>
        <div class="pr-meta">Scan &amp; Pesan<br>Dicetak: ${esc(now)}</div>
      </header>

      <section class="pr-kpis">
        <div><small>Jumlah jualan</small><b>${rm(r.sales_cents)}</b></div>
        <div><small>Pesanan selesai</small><b>${r.delivered}</b></div>
        <div><small>Item dijual</small><b>${qty}</b></div>
        <div><small>Purata masa hantar</small><b>${r.avg_delivery_minutes == null ? '–' : `${r.avg_delivery_minutes} min`}</b></div>
      </section>

      <div class="pr-cols">
        <section>
          <h2>Ringkasan bayaran</h2>
          <table>
            <tr><th>Kaedah</th><th class="num">Pesanan</th><th class="num">Jumlah</th></tr>
            <tr><td>DuitNow QR</td><td class="num">${r.qr_count}</td><td class="num">${rm(r.qr_cents)}</td></tr>
            <tr><td>Tunai</td><td class="num">${r.cash_count}</td><td class="num">${rm(r.cash_cents)}</td></tr>
            <tr class="tot"><td>Jumlah</td><td class="num">${r.delivered}</td><td class="num">${rm(r.sales_cents)}</td></tr>
          </table>
          <h2>Status pesanan</h2>
          <table>
            ${row('Jumlah pesanan diterima', r.orders)}
            ${row('Selesai (dihantar dan dibayar)', r.delivered)}
            ${row('Dibatalkan', r.cancelled)}
            ${r.active ? row('Belum selesai semasa dicetak', r.active, 'warn') : ''}
          </table>
        </section>
        <section>
          <h2>Tunai dikutip setiap staff</h2>
          <table>
            <tr><th>Staff</th><th class="num">Tunai</th><th class="sig">Tandatangan</th></tr>
            ${r.cash_by_runner.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${rm(c.cents)}</td><td class="sig"></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Tiada kutipan tunai.</td></tr>'}
            <tr class="tot"><td>Jumlah tunai</td><td class="num">${rm(r.cash_cents)}</td><td></td></tr>
          </table>
          <table class="pr-check"><tr><td>Tunai sebenar dalam laci</td><td class="line">RM</td></tr><tr><td>Beza (lebih / kurang)</td><td class="line">RM</td></tr></table>
        </section>
      </div>

      <section>
        <h2>Jualan mengikut item</h2>
        <table class="pr-items">
          <tr><th>#</th><th>Item</th><th class="num">Kuantiti</th><th class="num">Jualan</th></tr>
          ${r.items.map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.name)}</td><td class="num">${i.qty}</td><td class="num">${rm(i.cents)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Tiada jualan.</td></tr>'}
          ${r.items.length ? `<tr class="tot"><td></td><td>Jumlah</td><td class="num">${qty}</td><td class="num">${rm(r.sales_cents)}</td></tr>` : ''}
        </table>
      </section>

      ${r.cancelled_list.length ? `<section>
        <h2>Pesanan dibatalkan</h2>
        <table>
          <tr><th>No.</th><th>Masa</th><th>Kerusi</th><th>Sebab</th><th class="num">Nilai</th></tr>
          ${r.cancelled_list.map((c) => `<tr><td>${esc(c.number)}</td><td>${esc(hm(c.time))}</td><td>${esc(c.hall_code)} ${esc(c.seat)}</td><td>${esc(c.reason || '–')}</td><td class="num">${rm(c.cents)}</td></tr>`).join('')}
        </table>
      </section>` : ''}

      <footer class="pr-sign">
        <div><span></span>Disediakan oleh (nama &amp; tandatangan)</div>
        <div><span></span>Disemak oleh (pengurus)</div>
        <div><span></span>Tarikh</div>
      </footer>`;
    const old = document.title;
    document.title = `Laporan-Jualan-${date}`; // nama fail bila simpan sebagai PDF
    window.addEventListener('afterprint', () => { document.title = old; }, { once: true });
    window.print();
  }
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
    $('menuTbl').innerHTML = data.menu.map((m) => `<tr>
      <td><div class="thumb sm">${m.photo ? `<img src="${esc(m.photo)}" alt="">` : SP.art.food(m)}</div></td>
      <td class="menu-name"><b>${esc(m.name)}${m.size ? ` (${esc(m.size)})` : ''}</b><small>${esc(m.code)}${m.photo ? ' · gambar sebenar' : m.art ? ' · ilustrasi pilihan' : ''}</small></td>
      <td>${esc(m.category)}</td><td class="num">${rm(m.price_cents)}</td>
      <td>${sw(!!m.available, `data-menu="${esc(m.code)}" aria-label="Tersedia: ${esc(m.name)}"`)}</td>
      <td><button class="btn small ghost" data-edit="${esc(m.code)}">Sunting</button></td></tr>`).join('') ||
      '<tr><td colspan="6" class="muted">Belum ada menu. Tekan "Tambah item" atau import template Excel.</td></tr>';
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
    $('dnStatus').innerHTML = data.duitnow ? '<span class="tag qr">Sudah dimuat naik</span>' : '<span class="tag">Tiada, staff guna QR sendiri</span>';
  }

  // ---------- penyunting menu ----------
  // Potong tengah jadi segi empat dan kecilkan ke 800px JPEG (gambar telefon biasanya beberapa MB).
  async function squareJpeg(file) {
    const img = await createImageBitmap(file);
    const side = Math.min(img.width, img.height);
    const out = Math.min(800, side);
    const c = document.createElement('canvas');
    c.width = c.height = out;
    c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
    return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
  }

  const A = SP.art;
  const ed = { code: null, mode: 'art', photoUrl: null, newPhoto: null, art: null };
  const opt = (ids, none) => (none ? '<option value="">Tiada</option>' : '') + ids.map((id) => `<option value="${id}">${esc(A.ITEMS[id].label)}</option>`).join('');
  $('edM1').innerHTML = opt(A.FOODS, false);
  $('edM2').innerHTML = opt(A.FOODS, true);
  $('edD1').innerHTML = opt(A.DRINKS, true);
  $('edD2').innerHTML = opt(A.DRINKS, true);
  $('edBg').innerHTML = `<button type="button" class="auto" data-bg="auto" title="Auto"></button>` +
    Object.entries(A.COLORS).map(([k, [, c]]) => `<button type="button" data-bg="${k}" title="${k}" style="background:${c}"></button>`).join('');

  const form = $('edForm');
  const formItem = () => ({ name: form.elements.name.value, description: form.elements.description.value });

  function setArtFields(a) {
    $('edM1').value = a.m[0] || A.FOODS[0];
    $('edM2').value = a.m[1] || '';
    $('edD1').value = a.d[0] || '';
    $('edD2').value = a.d[1] || '';
    [...$('edBg').children].forEach((b) => b.classList.toggle('on', b.dataset.bg === (a.bg || 'auto')));
  }
  const readArt = () => ({
    m: [$('edM1').value, $('edM2').value].filter(Boolean),
    d: [$('edD1').value, $('edD2').value].filter(Boolean),
    bg: ($('edBg').querySelector('.on') || {}).dataset?.bg || 'auto',
  });

  function preview() {
    const photo = ed.newPhoto ? URL.createObjectURL(ed.newPhoto) : ed.photoUrl;
    $('edPrev').innerHTML = ed.mode === 'photo' && photo
      ? `<img src="${esc(photo)}" alt="">`
      : A.food({ ...formItem(), art: ed.art || '' });
  }
  function setMode(mode) {
    ed.mode = mode;
    document.querySelectorAll('.seg [data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    $('edArt').hidden = mode !== 'art';
    $('edPhoto').hidden = mode !== 'photo';
    $('edPick').textContent = ed.photoUrl || ed.newPhoto ? 'Tukar gambar' : 'Pilih / ambil gambar';
    preview();
  }

  function openEditor(m) {
    ed.code = m ? m.code : null;
    ed.photoUrl = m ? m.photo : null;
    ed.newPhoto = null;
    ed.art = m && m.art ? m.art : null;
    $('edTitle').textContent = m ? `Sunting: ${m.name}` : 'Tambah item baru';
    form.reset();
    const f = form.elements;
    f.code.value = m ? m.code : '';
    f.code.readOnly = !!m;
    f.name.value = m ? m.name : '';
    f.category.value = m ? m.category : (data.menu[0] && data.menu[0].category) || 'Combo';
    f.price.value = m ? (m.price_cents / 100).toFixed(2) : '';
    f.size.value = m ? m.size : '';
    f.description.value = m ? m.description : '';
    f.allergens.value = m ? m.allergens : '';
    f.options.value = m ? m.options : '';
    f.available.checked = m ? !!m.available : true;
    $('edCats').innerHTML = [...new Set(data.menu.map((x) => x.category))].map((c) => `<option value="${esc(c)}">`).join('');
    setArtFields(A.spec({ ...formItem(), art: ed.art || '' }));
    $('edDel').hidden = !m;
    $('edErr').hidden = true;
    setMode(ed.photoUrl ? 'photo' : 'art');
    $('ed').hidden = false;
    (m ? f.name : f.code).focus();
  }
  const closeEditor = () => { $('ed').hidden = true; };

  // Ubah ilustrasi: simpan pilihan sendiri (bukan auto lagi).
  const artChanged = () => { ed.art = JSON.stringify(readArt()); preview(); };
  ['edM1', 'edM2', 'edD1', 'edD2'].forEach((id) => $(id).addEventListener('change', artChanged));
  $('edBg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bg]');
    if (!b) return;
    [...$('edBg').children].forEach((x) => x.classList.toggle('on', x === b));
    artChanged();
  });
  $('edAuto').addEventListener('click', () => {
    ed.art = null;
    setArtFields(A.guess(formItem()));
    preview();
  });
  // Nama/penerangan berubah: ilustrasi auto ikut sama.
  form.addEventListener('input', (e) => {
    if (!ed.art && ['name', 'description'].includes(e.target.name)) setArtFields(A.guess(formItem()));
    preview();
  });
  document.querySelectorAll('.seg [data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('edPick').addEventListener('click', () => { $('edFile').value = ''; $('edFile').click(); });
  $('edFile').addEventListener('change', async () => {
    const f = $('edFile').files[0];
    if (!f) return;
    try { ed.newPhoto = await squareJpeg(f); setMode('photo'); } catch { toast('Gambar tidak dapat dibaca. Cuba JPG atau PNG.'); }
  });
  $('edCancel').addEventListener('click', closeEditor);
  $('ed').addEventListener('click', (e) => { if (e.target === $('ed')) closeEditor(); });

  $('edSave').addEventListener('click', async () => {
    const f = form.elements;
    const body = {
      code: f.code.value, name: f.name.value, category: f.category.value, price: String(f.price.value).replace(',', '.'),
      size: f.size.value, description: f.description.value, allergens: f.allergens.value, options: f.options.value,
      available: f.available.checked, art: ed.art ? JSON.parse(ed.art) : null,
    };
    const err = (m) => { $('edErr').textContent = m; $('edErr').hidden = false; };
    if (ed.mode === 'photo' && !ed.photoUrl && !ed.newPhoto) return err('Pilih gambar dahulu, atau tukar ke Ilustrasi.');
    $('edSave').disabled = true;
    try {
      let code = ed.code;
      if (code) await api(`/api/admin/menu/${encodeURIComponent(code)}`, { method: 'PUT', body });
      else code = (await api('/api/admin/menu', { method: 'POST', body })).code;
      const path = `/api/admin/menu/${encodeURIComponent(code)}/photo`;
      if (ed.mode === 'photo' && ed.newPhoto) await api(path, { method: 'POST', body: await ed.newPhoto.arrayBuffer(), raw: true, type: 'image/jpeg' });
      if (ed.mode === 'art' && ed.photoUrl) await api(path, { method: 'DELETE' });
      closeEditor();
      toast(ed.code ? 'Item dikemas kini.' : 'Item ditambah.');
      loadOverview();
    } catch (e) { err(e.message); } finally { $('edSave').disabled = false; }
  });

  $('edDel').addEventListener('click', async () => {
    if (!confirm('Padam item ini terus dari menu? Pesanan lama tidak terjejas. Untuk sorok sementara, guna suis Tersedia.')) return;
    try {
      await api(`/api/admin/menu/${encodeURIComponent(ed.code)}`, { method: 'DELETE' });
      closeEditor();
      toast('Item dipadam.');
      loadOverview();
    } catch (e) { toast(e.message); }
  });

  $('menuAdd').addEventListener('click', () => openEditor(null));
  $('menuTbl').addEventListener('click', (e) => {
    const b = e.target.closest('[data-edit]');
    if (b) openEditor(data.menu.find((m) => m.code === b.dataset.edit));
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

  // ---------- sejarah pesanan ----------
  const STAT = { new: ['Baru', ''], preparing: ['Sedang sedia', ''], ready: ['Siap', ''], on_the_way: ['Dalam perjalanan', ''], delivered: ['Sampai', 'qr'], cancelled: ['Batal', 'late'] };
  const when = (ms, withDate) => {
    if (!ms) return '';
    const d = new Date(ms);
    const tm = d.toLocaleTimeString('ms-MY', { hour: 'numeric', minute: '2-digit', second: withDate ? undefined : '2-digit' });
    return withDate ? `${d.toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' })}, ${tm}` : tm;
  };
  const gap = (a, b) => (a && b ? ` (${Math.max(0, Math.round((b - a) / 60000))} min)` : '');
  {
    const f = $('hisForm');
    f.elements.from.value = today();
    f.elements.to.value = today();
  }
  let hisRows = [];
  const hisQuery = () => new URLSearchParams([...new FormData($('hisForm'))].filter(([, v]) => v !== '')).toString();
  async function loadHistory() {
    const hall = $('hisHall');
    if (!data) data = await api('/api/admin/overview').catch(() => null);
    if (data && hall.options.length <= 1) hall.insertAdjacentHTML('beforeend', data.halls.map((h) => `<option value="${esc(h.code)}">${esc(h.name)}</option>`).join(''));
    $('hisCsv').href = `/api/admin/orders.csv?${hisQuery()}`;
    $('hisTbl').innerHTML = '<tr><td colspan="8" class="muted">Memuatkan…</td></tr>';
    try {
      const r = await api(`/api/admin/orders?${hisQuery()}`);
      hisRows = r.orders;
      const done = hisRows.filter((o) => o.status === 'delivered');
      $('hisSum').textContent = `${hisRows.length}${r.more ? '+' : ''} pesanan, ${done.length} sampai (${rm(done.reduce((a, o) => a + o.total_cents, 0))}), ${hisRows.filter((o) => o.status === 'cancelled').length} batal` +
        (r.more ? '. Hanya 300 terbaru dipapar; kecilkan tarikh atau muat turun CSV untuk semua.' : '');
      $('hisTbl').innerHTML = hisRows.map((o) => {
        const [label, cls] = STAT[o.status] || [o.status, ''];
        return `<tr class="his-row" data-his="${o.id}" tabindex="0">
          <td class="nowrap">${esc(when(o.created_at, true))}</td><td><b>${esc(o.number)}</b></td>
          <td class="nowrap">${esc(o.hall_name)}, <b>${esc(o.seat)}</b>${o.customer_name ? `<div class="small muted">${esc(o.customer_name)}</div>` : ''}</td>
          <td>${o.items.map((i) => `${i.qty}× ${esc(i.name)}`).join(', ')}</td>
          <td class="num">${rm(o.total_cents)}</td><td>${o.payment_method === 'qr' ? 'DuitNow QR' : 'Tunai'}</td>
          <td><span class="tag ${cls}">${label}</span></td><td>${esc(o.collector_name || o.runner_name || o.canceller_name || '')}</td></tr>`;
      }).join('') || '<tr><td colspan="8" class="muted">Tiada pesanan untuk carian ini.</td></tr>';
    } catch (e) { $('hisTbl').innerHTML = `<tr><td colspan="8" class="error">${esc(e.message)}</td></tr>`; }
  }
  function hisDetail(o) {
    const T = o.times;
    const step = (label, ms, prev, extra = '') => (ms ? `<li><b>${label}</b> ${esc(when(ms))}${gap(prev, ms)}${extra}</li>` : '');
    return `<tr class="his-detail"><td colspan="8"><div class="his-box">
      <div><h3>${esc(o.number)} · ${esc(o.hall_name)}, kerusi ${esc(o.seat)}</h3>
        ${o.customer_name ? `<p class="small" style="margin:-4px 0 8px">Nama penonton: <b>${esc(o.customer_name)}</b></p>` : ''}
        <ul class="his-items">${o.items.map((i) => `<li>${i.qty}× ${esc(i.name)}${i.size ? ` ${esc(i.size)}` : ''}${i.options ? `<div class="small muted">${esc(i.options)}</div>` : ''}<span class="num">${rm(i.line_cents)}</span></li>`).join('')}</ul>
        <p class="small"><b>Jumlah ${rm(o.total_cents)}</b>, ${o.payment_method === 'qr' ? 'DuitNow QR' : 'Tunai'}${o.paid ? `, dibayar (${o.paid_method === 'qr' ? 'QR' : 'tunai'})` : ', belum dibayar'}</p>
        ${o.note ? `<p class="small">Nota penonton: ${esc(o.note)}</p>` : ''}
        ${o.film ? `<p class="small muted">Filem: ${esc(o.film)}</p>` : ''}</div>
      <div><h3>Garis masa</h3><ol class="his-tl">
        ${step('Dipesan', T.created)}
        ${step('Mula sedia', T.preparing, T.created)}
        ${step('Siap', T.ready, T.preparing)}
        ${step('Dibawa', T.on_the_way, T.ready, o.runner_name ? ` oleh ${esc(o.runner_name)}` : '')}
        ${step('Sampai', T.delivered, T.on_the_way, o.collector_name ? `, bayaran dikutip oleh ${esc(o.collector_name)}` : '')}
        ${step('Dibatalkan', T.cancelled, null, o.canceller_name ? ` oleh ${esc(o.canceller_name)}` : '')}
        ${o.status === 'cancelled' && !T.cancelled ? '<li><b>Dibatalkan</b></li>' : ''}
      </ol>
      ${o.extra_minutes ? `<p class="small">Masa tambahan diberi: <b>+${o.extra_minutes} min</b>${o.delay_note ? ` (${esc(o.delay_note)})` : ''}${o.delayed_at ? `, terakhir ${esc(when(o.delayed_at))}` : ''}</p>` : ''}
      ${o.cancel_reason ? `<p class="small">Sebab batal: <b>${esc(o.cancel_reason)}</b></p>` : ''}
      ${T.delivered ? `<p class="small muted">Jumlah masa dari pesan hingga sampai: ${Math.round((T.delivered - T.created) / 60000)} min</p>` : ''}
      ${o.device ? `<p class="small muted">Telefon penonton: ${esc(o.device)} (pesanan dari telefon sama berkongsi kod ini)</p>` : ''}</div>
    </div></td></tr>`;
  }
  $('hisForm').addEventListener('submit', (e) => { e.preventDefault(); loadHistory(); });
  $('hisForm').addEventListener('change', () => { $('hisCsv').href = `/api/admin/orders.csv?${hisQuery()}`; });
  const toggleHis = (tr) => {
    const open = tr.nextElementSibling && tr.nextElementSibling.classList.contains('his-detail');
    document.querySelectorAll('.his-detail').forEach((d) => d.remove());
    document.querySelectorAll('.his-row.on').forEach((r) => r.classList.remove('on'));
    if (open) return;
    const o = hisRows.find((x) => String(x.id) === tr.dataset.his);
    if (!o) return;
    tr.classList.add('on');
    tr.insertAdjacentHTML('afterend', hisDetail(o));
  };
  $('hisTbl').addEventListener('click', (e) => { const tr = e.target.closest('.his-row'); if (tr) toggleHis(tr); });
  $('hisTbl').addEventListener('keydown', (e) => { const tr = e.target.closest('.his-row'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleHis(tr); } });

  // ---------- QR ----------
  fetch('/api/admin/qr.svg', { method: 'HEAD' }).then((r) => {
    const u = r.headers.get('X-Order-Url');
    if (u) $('qrUrl').textContent = `QR membuka: ${u}`;
  }).catch(() => {});
  $('rotateKey').addEventListener('click', async () => {
    if (!confirm('Tukar kod QR? Semua poster dan kad QR yang sudah dicetak akan berhenti berfungsi dan perlu dicetak semula.')) return;
    try {
      await api('/api/admin/scan-key/rotate', { method: 'POST', body: {} });
      document.querySelectorAll('img[src^="/api/admin/qr.svg"]').forEach((im) => { im.src = `/api/admin/qr.svg?ts=${Date.now()}`; });
      toast('Kod QR ditukar. Cetak semula poster.');
    } catch (e) { toast(e.message); }
  });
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
