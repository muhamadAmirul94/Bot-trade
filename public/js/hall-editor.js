// Editor pelan dewan (Admin › Dewan & jadual): susun baris, buang kerusi dan letak lorong secara visual.
// Pratonton guna SP.seatGrid yang sama dengan pelan penonton dan peta runner, jadi apa yang nampak di sini
// sama dengan apa yang penonton dan crew akan nampak.
(function () {
  const { esc, api, toast } = window.SP;
  const L = SP.t;
  const $ = (id) => document.getElementById(id);
  const form = $('hedForm');
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // tanpa I dan O (macam tiket TGV)
  const isBean = (t) => /beanie|bean bag|beanbag/i.test(t || '');

  // ---------- kunci: PIN admin + OTP sebelum buka editor / import susun atur ----------
  let lockWait = null;
  function unlock() {
    return new Promise(async (resolve) => {
      let st0 = { totp: true };
      try { st0 = await api('/api/admin/halls/lock'); } catch { /* abaikan */ }
      if (st0.open) return resolve(true);
      const f = $('hlockForm');
      f.reset();
      $('hlockErr').hidden = true;
      $('hlockNoTotp').hidden = !!st0.totp;
      f.querySelectorAll('input').forEach((i) => { i.disabled = !st0.totp; });
      $('hlockGo').disabled = !st0.totp;
      lockWait = resolve;
      $('hlock').hidden = false;
      if (st0.totp) f.pin.focus();
    });
  }
  const lockDone = (ok) => { $('hlock').hidden = true; if (lockWait) { const r = lockWait; lockWait = null; r(ok); } };
  $('hlockCancel').addEventListener('click', () => lockDone(false));
  $('hlock').addEventListener('click', (e) => { if (e.target === $('hlock')) lockDone(false); });
  $('hlockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    $('hlockGo').disabled = true;
    try {
      await api('/api/admin/halls/unlock', { method: 'POST', body: { pin: f.pin.value, code: f.code.value.trim() } });
      lockDone(true);
    } catch (err) {
      $('hlockErr').textContent = err.message;
      $('hlockErr').hidden = false;
      if (err.data && err.data.code === 'otp') { f.code.value = ''; f.code.focus(); }
    } finally { $('hlockGo').disabled = false; }
  });
  const relock = () => api('/api/admin/halls/lock', { method: 'POST', body: {} }).catch(() => {});
  window.SP_layoutUnlock = unlock;
  window.SP_layoutRelock = relock;

  // st.rows: [{ row, from, to, missing: Set, type }], st.aisles: null (auto) atau [n...]
  let st = null;

  const nextRow = (r) => {
    const i = LETTERS.indexOf(r);
    if (i >= 0 && i < LETTERS.length - 1) return LETTERS[i + 1];
    if (/^[A-Z]$/.test(r)) return r + r; // Z -> ZZ? (jarang)
    return '';
  };
  const toRows = (list) => list.map((r) => ({ row: r.row, from: r.from, to: r.to, type: r.type || 'Biasa', missing: new Set(String(r.missing || '').split(',').map(Number).filter((n) => n > 0)) }));
  const plain = () => st.rows.map((r) => ({ row: r.row, from: r.from, to: r.to, type: r.type, missing: [...r.missing].filter((n) => n >= r.from && n <= r.to).sort((a, b) => a - b).join(',') }));
  const seatCount = () => st.rows.reduce((a, r) => { let c = 0; for (let n = r.from; n <= r.to; n++) if (!r.missing.has(n)) c++; return a + c; }, 0);
  const validRows = () => st.rows.filter((r) => /^[A-Z]{1,2}$/.test(r.row) && r.from >= 1 && r.to >= r.from && r.to <= 60);
  /** Lorong berkesan (sama dengan pelan penonton). */
  const effAisles = () => {
    const rows = validRows();
    if (!rows.length) return [];
    const g = SP.seatGrid(rows.map((r) => ({ ...r, aisles: st.aisles ? st.aisles.join(',') : '' })), 340, 20);
    return [...g.aisles].sort((a, b) => a - b);
  };
  const touch = () => { st.dirty = true; paint(); };

  // ---------- senarai baris ----------
  function paintRows() {
    $('hedRows').innerHTML = st.rows.map((r, i) => `<div class="hed-row" data-i="${i}">
      <input class="input hr-name" data-k="row" value="${esc(r.row)}" maxlength="2" aria-label="${esc(L('Baris'))}">
      <input class="input hr-num" data-k="from" type="number" min="1" max="60" inputmode="numeric" value="${r.from}" aria-label="${esc(L('Kerusi dari'))}">
      <span class="hr-dash">–</span>
      <input class="input hr-num" data-k="to" type="number" min="1" max="60" inputmode="numeric" value="${r.to}" aria-label="${esc(L('Kerusi hingga'))}">
      <select class="input hr-type" data-k="type" aria-label="${esc(L('Jenis kerusi'))}"><option value="Biasa"${isBean(r.type) ? '' : ' selected'}>${esc(L('Biasa'))}</option><option value="Beanie"${isBean(r.type) ? ' selected' : ''}>Beanie</option></select>
      <span class="hr-btns"><button type="button" class="hr-b" data-act="up" aria-label="${esc(L('Naik'))}" ${i ? '' : 'disabled'}>↑</button><button type="button" class="hr-b" data-act="down" aria-label="${esc(L('Turun'))}" ${i < st.rows.length - 1 ? '' : 'disabled'}>↓</button><button type="button" class="hr-b del" data-act="del" aria-label="${esc(L('Padam baris'))}">✕</button></span>
    </div>`).join('') || `<p class="muted small">${esc(L('Belum ada baris. Tekan "Tambah baris".'))}</p>`;
  }
  $('hedRows').addEventListener('input', (e) => {
    const box = e.target.closest('.hed-row');
    if (!box) return;
    const r = st.rows[Number(box.dataset.i)];
    const k = e.target.dataset.k;
    if (k === 'row') { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); r.row = e.target.value; }
    else if (k === 'from' || k === 'to') r[k] = Number(e.target.value) || 0;
    else if (k === 'type') r.type = e.target.value;
    st.dirty = true;
    paint(false);
  });
  $('hedRows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const i = Number(b.closest('.hed-row').dataset.i);
    const a = b.dataset.act;
    if (a === 'del') st.rows.splice(i, 1);
    else {
      const j = a === 'up' ? i - 1 : i + 1;
      [st.rows[i], st.rows[j]] = [st.rows[j], st.rows[i]];
    }
    touch();
  });
  function addRows(n) {
    for (let k = 0; k < n; k++) {
      const last = st.rows[st.rows.length - 1];
      const used = new Set(st.rows.map((r) => r.row));
      let name = last ? nextRow(last.row) : 'A';
      while (name && used.has(name)) name = nextRow(name);
      st.rows.push({ row: name || '', from: last ? last.from : 1, to: last ? last.to : 14, type: last ? last.type : 'Biasa', missing: new Set(last ? last.missing : []) });
    }
    touch();
    const rows = $('hedRows');
    rows.scrollTop = rows.scrollHeight;
  }
  $('hedAddRow').addEventListener('click', () => addRows(1));
  $('hedAdd5').addEventListener('click', () => addRows(5));
  $('hedAuto').addEventListener('click', () => { st.aisles = null; touch(); });

  // ---------- pratonton ----------
  function paintPlan() {
    const svg = $('hedSvg');
    const rows = validRows();
    if (!rows.length) { svg.setAttribute('viewBox', '0 0 340 80'); svg.innerHTML = `<text x="170" y="44" text-anchor="middle" font-size="11" fill="#8c7d83">${esc(L('Tambah baris untuk lihat pelan'))}</text>`; return; }
    const max = Math.max(...rows.map((r) => r.to));
    const aisles = effAisles();
    const side = 26, cw = 20, gap = 0.9;
    const W = side * 2 + (max + gap * aisles.length) * cw;
    const x = (n) => side + (n - 1 + gap * aisles.filter((a) => a < n).length) * cw;
    const allBean = rows.every((r) => isBean(r.type));
    // Beanie (macam pelan tiket TGV): baris lebih tinggi, satu sofa = dua nombor, tiada jalur lorong.
    const top = allBean ? 36 : 54, rh = allBean ? 34 : 22, H = top + rows.length * rh + 46;
    let g = `<rect x="${W * 0.2}" y="8" width="${W * 0.6}" height="5" rx="2" fill="#f4f1f2"/><text x="${W / 2}" y="24" text-anchor="middle" font-size="8" font-weight="700" letter-spacing="2" fill="#8c7d83">${esc(L('SKRIN'))}</text>`;
    // Jalur celah: ketik untuk letak/buang lorong.
    for (let n = 1; n < max && !allBean; n++) {
      const on = aisles.includes(n);
      const gx = on ? x(n) + cw : x(n + 1) - 3;
      const gw = on ? gap * cw : 6;
      if (on) g += `<rect class="hed-lane" x="${gx.toFixed(1)}" y="${top - 4}" width="${gw.toFixed(1)}" height="${rows.length * rh + 8}" rx="3"/>`;
      g += `<g class="hed-gap${on ? ' on' : ''}" data-gap="${n}"><rect x="${(gx - (on ? 0 : 3)).toFixed(1)}" y="30" width="${(gw + (on ? 0 : 6)).toFixed(1)}" height="16" rx="4"/><text x="${(gx + gw / 2).toFixed(1)}" y="38" dy=".35em" text-anchor="middle" font-size="9" font-weight="900">${on ? '✕' : '+'}</text></g>`;
    }
    rows.forEach((r, i) => {
      const y = top + i * rh;
      const lbl = (lx) => `<text x="${lx}" y="${y + rh / 2}" dy=".35em" text-anchor="middle" font-size="10" font-weight="800" fill="#ffcc33">${esc(r.row)}</text>`;
      g += lbl(side / 2) + lbl(W - side / 2);
      const bean = isBean(r.type);
      if (bean) {
        // Satu sofa ungu bagi setiap pasangan nombor (1–2, 3–4 ...), sama dengan pelan penonton.
        for (let n = r.from; n <= r.to; n += 2) {
          const pair = [n, n + 1].filter((k) => k <= r.to);
          const miss = pair.every((k) => r.missing.has(k));
          const span = cw * pair.length;
          const bw = span * 0.8, bh = rh * 0.72;
          const bx = x(n) + (span - bw) / 2, by = y + (rh - bh) / 2;
          const arm = bw * 0.08;
          const f = (v) => v.toFixed(1);
          g += `<g class="hed-seat hed-bean${miss ? ' miss' : ''}" data-s="${esc(r.row)}:${pair.join(',')}" role="button" aria-label="${esc(r.row + pair.join('-'))}">
            <rect class="b-back" x="${f(bx + arm * 0.6)}" y="${f(by)}" width="${f(bw - arm * 1.2)}" height="${f(bh * 0.7)}" rx="${f(bh * 0.16)}"/>
            <rect class="b-arm" x="${f(bx)}" y="${f(by + bh * 0.45)}" width="${f(arm)}" height="${f(bh * 0.55)}" rx="${f(arm / 2)}"/>
            <rect class="b-arm" x="${f(bx + bw - arm)}" y="${f(by + bh * 0.45)}" width="${f(arm)}" height="${f(bh * 0.55)}" rx="${f(arm / 2)}"/>
            <rect class="b-arm" x="${f(bx)}" y="${f(by + bh * 0.78)}" width="${f(bw)}" height="${f(bh * 0.22)}" rx="${f(bh * 0.08)}"/>
            <text x="${f(bx + bw / 2)}" y="${f(by + bh * 0.35)}" dy=".35em" text-anchor="middle" font-size="9" font-weight="800">${pair.join('–')}</text></g>`;
        }
        return;
      }
      for (let n = r.from; n <= r.to; n++) {
        const miss = r.missing.has(n);
        const sx = x(n) + 1.5, sw = cw - 3, sy = y + 3, sh = rh - 6;
        g += `<g class="hed-seat${miss ? ' miss' : ''}${bean ? ' bean' : ''}" data-s="${esc(r.row)}:${n}" role="button" aria-label="${esc(r.row + n)}">
          <rect x="${sx.toFixed(1)}" y="${sy}" width="${sw}" height="${sh}" rx="4"/>
          <text x="${(sx + sw / 2).toFixed(1)}" y="${sy + sh / 2}" dy=".35em" text-anchor="middle" font-size="8" font-weight="800">${n}</text></g>`;
      }
    });
    // Pintu / candy bar
    const door = form.elements.door.value;
    const doorAt = (left) => `<g class="hed-door"><rect x="${left ? 2 : W - 72}" y="${H - 30}" width="70" height="22" rx="6"/><text x="${left ? 37 : W - 37}" y="${H - 19}" dy=".35em" text-anchor="middle" font-size="9" font-weight="800">🚪 ${esc(L(left ? 'Pintu kiri' : 'Pintu kanan'))}</text></g>`;
    if (door.includes('Kiri')) g += doorAt(true);
    if (door.includes('Kanan')) g += doorAt(false);
    svg.setAttribute('viewBox', `0 0 ${W.toFixed(1)} ${H}`);
    svg.innerHTML = g;
  }
  $('hedSvg').addEventListener('click', (e) => {
    const gap = e.target.closest('[data-gap]');
    if (gap) {
      const n = Number(gap.dataset.gap);
      const cur = effAisles();
      st.aisles = cur.includes(n) ? cur.filter((a) => a !== n) : [...cur, n].sort((a, b) => a - b);
      if (st.aisles.length > 6) { st.aisles = cur; toast(L('Maksimum 6 lorong.')); }
      return touch();
    }
    const s = e.target.closest('[data-s]');
    if (!s) return;
    const [row, list] = s.dataset.s.split(':');
    const r = st.rows.find((x) => x.row === row);
    if (!r) return;
    const ks = list.split(',').map(Number); // Beanie: dua nombor sekali
    if (ks.every((k) => r.missing.has(k))) ks.forEach((k) => r.missing.delete(k));
    else {
      let left = 0;
      for (let m = r.from; m <= r.to; m++) if (!r.missing.has(m) && !ks.includes(m)) left++;
      if (!left) { toast(L('Sekurang-kurangnya satu kerusi dalam baris. Padam baris jika tidak perlu.')); return; }
      ks.forEach((k) => r.missing.add(k));
    }
    touch();
  });

  function paint(rows = true) {
    if (rows) paintRows();
    paintPlan();
    const a = effAisles();
    $('hedAisleTxt').textContent = a.length ? L('Selepas kerusi {list}{auto}', { list: a.join(', '), auto: st.aisles ? '' : L(' (auto ikut baris depan)') }) : L('Tiada lorong');
    $('hedAuto').hidden = !st.aisles;
    $('hedStat').textContent = L('{r} baris · {n} kerusi', { r: st.rows.length, n: seatCount() });
  }

  // ---------- sejarah versi ----------
  const when = (ms) => new Date(ms).toLocaleString(SP.LANG === 'en' ? 'en-MY' : 'ms-MY', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function paintHist(list) {
    $('hedHistBox').hidden = !st.code || !list.length;
    $('hedHistCnt').textContent = list.length;
    $('hedHist').innerHTML = list.map((h) => `<div class="hh-row"><div><b>${esc(when(h.saved_at))}</b><small>${esc(L('{r} baris · {n} kerusi', { r: h.rows, n: h.seats }))} · ${esc(h.saved_by || '')}</small></div>
      <button type="button" class="btn small ghost" data-restore="${h.id}">${esc(L('Pulihkan'))}</button></div>`).join('');
  }
  $('hedHist').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-restore]');
    if (!b) return;
    if (!confirm(L('Pulihkan versi ini? Pelan semasa akan disimpan sebagai versi lama.'))) return;
    const go = (force) => api(`/api/admin/halls/${encodeURIComponent(st.code)}/layout/restore/${b.dataset.restore}`, { method: 'POST', body: { force } });
    try {
      let out;
      try { out = await go(false); } catch (err) {
        if (!err.data || !err.data.stranded) throw err;
        if (!confirm(strandMsg(err.data.stranded))) return;
        out = await go(true);
      }
      load(out, st.code);
      toast(L('Versi lama dipulihkan.'));
      window.SP_reloadOverview && window.SP_reloadOverview();
    } catch (err) { toast(err.message); }
  });
  const strandMsg = (list) => L('Ada pesanan aktif pada kerusi yang dibuang: {list}. Simpan juga? Crew perlu semak pesanan itu.', { list: list.map((o) => `#${o.number} (${o.seat})`).join(', ') });

  // ---------- buka / simpan ----------
  function load(out, code) {
    const h = out ? out.hall : null;
    st = { code: code || null, rows: toRows(out ? out.rows : []), aisles: h && h.aisles ? h.aisles.split(',').map(Number) : null, dirty: false };
    form.reset();
    form.elements.code.value = code || '';
    form.elements.code.readOnly = !!code;
    form.elements.name.value = h ? h.name : '';
    form.elements.door.value = h && ['Kiri', 'Kanan', 'Kiri & Kanan'].includes(h.door) ? h.door : 'Kiri';
    form.elements.type.value = h ? h.type : '';
    form.elements.note.value = h ? h.note : '';
    $('hedTitle').textContent = code ? L('Pelan: {name}', { name: h.name }) : L('Tambah dewan baru');
    $('hedErr').hidden = true;
    paintHist(out ? out.history || [] : []);
    paint();
  }
  async function open(code) {
    if (!(await unlock())) return;
    if (code) {
      try { load(await api(`/api/admin/halls/${encodeURIComponent(code)}/layout`), code); } catch (e) { toast(e.message); return; }
    } else {
      load(null, null);
      // Dewan baru: 10 baris A–K, kerusi 1–14 sebagai permulaan.
      st.rows = toRows(Array.from({ length: 10 }, (_, i) => ({ row: LETTERS[i], from: 1, to: 14 })));
      paint();
    }
    $('hed').hidden = false;
    (code ? form.elements.name : form.elements.code).focus();
  }
  function close() {
    if (st && st.dirty && !confirm(L('Buang perubahan yang belum disimpan?'))) return;
    $('hed').hidden = true;
    relock();
  }
  form.addEventListener('input', (e) => {
    if (e.target.name === 'code') e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    st.dirty = true;
    if (e.target.name === 'door') paintPlan();
  });
  form.addEventListener('change', (e) => { if (e.target.name === 'door') paintPlan(); });
  $('hedCancel').addEventListener('click', close);
  $('hed').addEventListener('click', (e) => { if (e.target === $('hed')) close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('hlock').hidden) lockDone(false);
    else if (!$('hed').hidden) close();
  });

  $('hedSave').addEventListener('click', async () => {
    const f = form.elements;
    const code = (st.code || f.code.value).trim().toUpperCase();
    const err = (m) => { $('hedErr').textContent = m; $('hedErr').hidden = false; };
    if (!code) return err(L('Isi kod dewan, cth. C7.'));
    const names = st.rows.map((r) => r.row);
    const bad = st.rows.find((r) => !/^[A-Z]{1,2}$/.test(r.row) || !(r.from >= 1 && r.to >= r.from && r.to <= 60));
    if (bad) return err(L('Semak baris {r}: nama mesti huruf dan kerusi Hingga >= Dari (maks 60).', { r: bad.row || '?' }));
    const dup = names.find((n, i) => names.indexOf(n) !== i);
    if (dup) return err(L('Baris {r} berganda.', { r: dup }));
    const body = { create: !st.code, name: f.name.value, door: f.door.value, type: f.type.value, note: f.note.value, rows: plain(), aisles: st.aisles ? st.aisles.join(',') : '' };
    const go = (force) => api(`/api/admin/halls/${encodeURIComponent(code)}/layout`, { method: 'PUT', body: { ...body, force } });
    $('hedSave').disabled = true;
    try {
      let out;
      const tryGo = async (force) => {
        try { return await go(force); } catch (e) {
          if (!e.data || e.data.code !== 'locked' || !(await unlock())) throw e;
          return go(force);
        }
      };
      try { out = await tryGo(false); } catch (e) {
        if (!e.data || !e.data.stranded) throw e;
        if (!confirm(strandMsg(e.data.stranded))) return;
        out = await tryGo(true);
      }
      st.dirty = false;
      $('hed').hidden = true;
      relock();
      toast(L('Pelan {name} disimpan.', { name: out.hall.name }));
      window.SP_reloadOverview && window.SP_reloadOverview();
    } catch (e) { err(e.message); } finally { $('hedSave').disabled = false; }
  });

  $('hallAdd').addEventListener('click', () => open(null));
  $('hallTbl').addEventListener('click', (e) => { const b = e.target.closest('[data-plan]'); if (b) open(b.dataset.plan); });
})();
