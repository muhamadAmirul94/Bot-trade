// Admin › Dewan & jadual › Kerusi rosak / ditutup: tutup kerusi buat sementara (tempoh atau sehingga dibuka),
// buka semula bila-bila masa. Pilih kerusi dengan ketik pada pelan dewan (sama seperti pelan penonton).
(function () {
  const { esc, api, toast } = window.SP;
  const L = SP.t;
  const $ = (id) => document.getElementById(id);
  const form = $('soForm');
  if (!form) return;
  let list = [];
  let rows = [];
  let pick = new Set();
  const LOC = SP.LANG === 'en' ? 'en-MY' : 'ms-MY';

  const parseSeats = () => String($('soSeats').value).split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  const offOf = (hall) => new Set(list.filter((x) => x.hall_code === hall).map((x) => x.seat));

  function drawPlan() {
    const svg = $('soPlan');
    if (!rows.length) { svg.innerHTML = ''; return; }
    pick = new Set(parseSeats());
    SP.seatPlan(svg, rows, pick, '', '', { off: offOf($('soHall').value) });
  }
  // Ketik kerusi pada pelan: tambah / buang dari senarai (Beanie: kedua-dua nombor sofa).
  $('soPlan').addEventListener('click', (e) => {
    const svg = $('soPlan');
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    // .sp-seat tiada pointer-events (pelan penonton): cari kerusi ikut kedudukan ketikan.
    const hit = [...svg.querySelectorAll('.sp-seat')].find((g) => {
      const b = g.getBoundingClientRect();
      return e.clientX >= b.left - 1 && e.clientX <= b.right + 1 && e.clientY >= b.top - 1 && e.clientY <= b.bottom + 1;
    });
    if (!hit) return;
    const first = hit.dataset.s;
    const ids = hit.classList.contains('bean') ? [first, first.replace(/\d+$/, (n) => String(Number(n) + 1))] : [first];
    const cur = new Set(parseSeats());
    const on = ids.every((x) => cur.has(x));
    ids.forEach((x) => (on ? cur.delete(x) : cur.add(x)));
    $('soSeats').value = [...cur].join(', ');
    drawPlan();
  });
  $('soSeats').addEventListener('input', drawPlan);

  async function loadRows() {
    const hall = $('soHall').value;
    rows = [];
    if (hall) { try { rows = (await api(`/api/admin/halls/${encodeURIComponent(hall)}/rows`)).rows || []; } catch { /* abaikan */ } }
    drawPlan();
  }
  $('soHall').addEventListener('change', () => { $('soSeats').value = ''; loadRows(); });
  $('soDur').addEventListener('change', () => {
    const d = $('soDur').value === 'date';
    $('soDateBox').hidden = !d;
    if (d && !$('soUntil').value) {
      const t = new Date(Date.now() + 86400000);
      t.setMinutes(t.getMinutes() - t.getTimezoneOffset());
      $('soUntil').value = t.toISOString().slice(0, 16);
    }
  });

  const left = (ms) => {
    const m = Math.max(0, Math.round((ms - Date.now()) / 60000));
    if (m < 60) return L('{n} minit lagi', { n: Math.max(1, m) });
    const h = Math.floor(m / 60);
    if (h < 48) return L('{n} jam lagi', { n: h });
    return L('{n} hari lagi', { n: Math.round(h / 24) });
  };
  function paintList() {
    $('soCnt').textContent = list.length;
    $('soTbl').innerHTML = list.map((x) => `<tr><td>${esc(x.hall_name)}</td><td><span class="code-pill">${esc(x.seat)}</span></td><td>${esc(x.reason || '–')}</td>
      <td class="nowrap">${x.until ? `${esc(new Date(x.until).toLocaleString(LOC, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} <small class="muted">(${esc(left(x.until))})</small>` : `<span class="tag late">${esc(L('Sehingga dibuka semula'))}</span>`}</td>
      <td>${esc(x.created_by || '')}</td>
      <td><button class="btn small ghost" type="button" data-open="${esc(x.hall_code)}|${esc(x.seat)}">${esc(L('Buka semula'))}</button></td></tr>`).join('')
      || `<tr><td colspan="6" class="muted">${esc(L('Tiada kerusi ditutup. Semua kerusi boleh dipesan.'))}</td></tr>`;
    drawPlan();
  }
  async function load() {
    try { list = (await api('/api/admin/seat-off')).list; } catch { return; }
    paintList();
  }
  $('soTbl').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-open]');
    if (!b) return;
    const [hall, seat] = b.dataset.open.split('|');
    try {
      list = (await window.SP_guard(() => api(`/api/admin/seat-off/${encodeURIComponent(hall)}/${encodeURIComponent(seat)}`, { method: 'DELETE' }))).list;
      paintList();
      toast(L('Kerusi {seat} dibuka semula.', { seat }));
    } catch (err) { toast(err.message); }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = (m) => { $('soErr').textContent = m; $('soErr').hidden = !m; };
    err('');
    const seats = parseSeats();
    if (!seats.length) return err(L('Ketik kerusi pada pelan atau taip nombor kerusi.'));
    const d = $('soDur').value;
    let until = null;
    if (d === 'date') {
      until = new Date($('soUntil').value).getTime();
      if (!Number.isFinite(until)) return err(L('Pilih tarikh dan masa.'));
    } else if (d !== 'none') until = Date.now() + Number(d) * 60000;
    $('soGo').disabled = true;
    try {
      list = (await window.SP_guard(() => api('/api/admin/seat-off', { method: 'POST', body: { hall: $('soHall').value, seats, until, reason: form.elements.reason.value } }))).list;
      $('soSeats').value = '';
      paintList();
      toast(seats.length === 1 ? L('Kerusi {seat} ditutup.', { seat: seats[0] }) : L('{n} kerusi ditutup.', { n: seats.length }));
    } catch (e2) { err(e2.message); } finally { $('soGo').disabled = false; }
  });

  // Isi senarai dewan bila tab Dewan dibuka (data dari loadOverview admin.js).
  let hallsKey = '';
  function fillHalls() {
    const opts = [...document.querySelectorAll('#hallTbl [data-plan]')].map((b) => ({ code: b.dataset.plan, name: b.closest('tr').children[1].textContent }));
    const key = JSON.stringify(opts);
    if (!opts.length || key === hallsKey) return;
    hallsKey = key;
    const cur = $('soHall').value;
    $('soHall').innerHTML = opts.map((h) => `<option value="${esc(h.code)}">${esc(h.name)} (${esc(h.code)})</option>`).join('');
    if (opts.some((h) => h.code === cur)) $('soHall').value = cur;
    loadRows();
  }
  new MutationObserver(fillHalls).observe($('hallTbl'), { childList: true });
  const pane = document.querySelector('[data-pane="halls"]');
  new MutationObserver(() => { if (!pane.hidden) load(); }).observe(pane, { attributes: true, attributeFilter: ['hidden'] });
  fillHalls();
  if (!pane.hidden) load();
  setInterval(() => { if (!pane.hidden && document.visibilityState === 'visible') load(); }, 60000);
})();
