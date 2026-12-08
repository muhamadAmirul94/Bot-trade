(function () {
  const { esc, rm, api, store, thumb, t, groupLabel } = window.SP;
  const $ = (id) => document.getElementById(id);
  $('logo').innerHTML = SP.LOGO;

  const state = {
    step: 'seat',
    showings: [],
    showing: null,
    seat: '',
    menu: [],
    cashLimit: 0,
    cart: new Map(), // kunci (kod + pilihan) -> { code, options, qty }
    category: null,
    pay: 'qr',
    sending: false,
  };

  // ---------- pesanan aktif sebelum ini ----------
  const last = store.get('sp_last_order');
  if (last && Date.now() - last.at < 4 * 3600 * 1000) {
    api(`/api/public/orders/${last.id}?t=${encodeURIComponent(last.t)}`)
      .then((o) => {
        if (['delivered', 'cancelled'].includes(o.status)) return;
        $('activeOrder').hidden = false;
        $('activeOrderText').textContent = `${o.number}, ${o.hall_name} ${o.seat}: ${t(o.status_label)}`;
        $('activeOrderLink').href = `/pesanan?id=${o.id}&t=${encodeURIComponent(last.t)}`;
      })
      .catch(() => {});
  }

  // ---------- langkah 1 ----------
  async function loadShowings() {
    try {
      state.showings = await api('/api/public/showings');
    } catch (e) {
      $('halls').innerHTML = `<div class="error">${esc(e.message)}</div>`;
      return;
    }
    if (!state.showings.length) {
      $('halls').innerHTML = `<div class="empty">${t('Pesanan dari kerusi belum dibuka sekarang.')}<br>${t('Sila cuba semula nanti atau ke kaunter.')}</div>`;
      return;
    }
    // Tanpa jadual: tiada nama filem, jadi dewan disusun 2 lajur supaya kotak kerusi kelihatan.
    const noFilm = state.showings.every((s) => !s.film);
    $('halls').classList.toggle('grid2', noFilm);
    $('hallLabel').textContent = t(noFilm ? 'Dewan (lihat tiket anda)' : 'Dewan yang sedang tayang');
    const saved = store.get('sp_seat');
    const pre = saved && state.showings.find((s) => s.id === saved.showingId);
    renderHalls();
    if (pre) {
      pickShowing(pre.id);
      const p = /^([A-Z]{1,2})(\d+)$/.exec(saved.seat || '');
      if (p) { $('seatRow').value = p[1]; $('seatNum').value = p[2]; }
    } else if (state.showings.length === 1) pickShowing(state.showings[0].id);
    updateSeatCta();
  }

  function renderHalls() {
    $('halls').innerHTML = state.showings
      .map((s) => {
        const on = state.showing && state.showing.id === s.id;
        return `<button class="opt${on ? ' on' : ''}" data-id="${s.id}" aria-pressed="${on}">
          <b>${esc(s.hall_name)}</b><span class="radio"></span>
          ${s.film ? `<small>${esc(s.film)}, ${esc(s.start)}</small>` : ''}</button>`;
      })
      .join('');
  }

  function pickShowing(id) {
    state.showing = state.showings.find((s) => s.id === id) || null;
    renderHalls();
    const rows = state.showing ? state.showing.rows : [];
    $('seatBox').hidden = !state.showing;
    const prev = $('seatRow').value;
    $('seatRow').innerHTML = `<option value="">${t('Pilih')}</option>` + rows.map((r) => `<option>${esc(r.row)}</option>`).join('');
    if (rows.some((r) => r.row === prev)) $('seatRow').value = prev;
    seatHint();
    updateSeatCta();
  }

  function seatHint() {
    const r = state.showing && state.showing.rows.find((x) => x.row === $('seatRow').value);
    $('seatHint').textContent = r ? t('Baris {row}: kerusi {from} hingga {to}', r) + (r.missing ? ` (${t('tiada {list}', { list: r.missing.replace(/,/g, ', ') })})` : '') : '';
  }

  function seatValue() {
    const row = $('seatRow').value;
    const num = $('seatNum').value.replace(/\D/g, '');
    return row && num ? `${row}${Number(num)}` : '';
  }

  function updateSeatCta() {
    if (state.step !== 'seat') return;
    $('ctaL').textContent = t('Teruskan ke menu');
    $('ctaR').textContent = '';
    $('cta').disabled = !(state.showing && seatValue());
  }

  $('halls').addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    pickShowing(Number(b.dataset.id));
    $('seatBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('seatRow').addEventListener('change', () => { seatHint(); updateSeatCta(); $('seatErr').hidden = true; });
  $('seatNum').addEventListener('input', () => { updateSeatCta(); $('seatErr').hidden = true; });

  function checkSeatLocally() {
    const r = state.showing.rows.find((x) => x.row === $('seatRow').value);
    const n = Number($('seatNum').value);
    const missing = r ? String(r.missing || '').split(',').map((x) => Number(x.trim())) : [];
    if (!r || !Number.isInteger(n) || n < r.from || n > r.to || missing.includes(n)) {
      $('seatErr').textContent = !r ? t('Pilih baris kerusi.') : missing.includes(n)
        ? t('Kerusi {seat} tiada dalam dewan ini. Sila semak tiket anda.', { seat: `${r.row}${n}` })
        : t('Baris {row} hanya ada kerusi {from} hingga {to}.', r);
      $('seatErr').hidden = false;
      return false;
    }
    return true;
  }

  // ---------- langkah 2 ----------
  async function loadMenu() {
    const data = await api('/api/public/menu');
    state.menu = data.items;
    state.cashLimit = data.cash_limit_cents;
    const cats = [...new Set(state.menu.map((m) => m.category))];
    state.category = state.category && cats.includes(state.category) ? state.category : cats[0];
    $('tabs').innerHTML = cats
      .map((c) => `<button role="tab" data-cat="${esc(c)}" class="${c === state.category ? 'on' : ''}" aria-selected="${c === state.category}">${esc(t(c))}</button>`)
      .join('');
    // Buang item yang sudah tiada (atau pilihannya sudah berubah) daripada troli.
    for (const [key, l] of [...state.cart]) {
      const m = state.menu.find((x) => x.code === l.code);
      if (!m || !m.options.every((g) => g.choices.includes(l.options[g.name]))) state.cart.delete(key);
    }
    renderItems();
  }

  function renderItems() {
    const list = state.menu.filter((m) => m.category === state.category);
    $('items').innerHTML = list.length
      ? list
          .map((m) => {
            const q = qtyOf(m.code);
            const desc = [m.size && `${t('Saiz')} ${m.size}`, m.description].filter(Boolean).join(', ');
            return `<div class="item">
              <div class="thumb" style="background:${thumb(m.category)}"></div>
              <div><b>${esc(m.name)}</b><small>${esc(desc)}</small><small style="color:var(--ink);font-weight:700">${rm(m.price_cents)}</small>
              ${m.allergens ? `<small>${t('Alahan')}: ${esc(m.allergens)}</small>` : ''}
              ${m.options.length ? `<small class="opts">${t('Pilih')} ${esc([...new Set(m.options.map((g) => groupLabel(g.name.replace(/^(air) \d+$/i, '$1')).toLowerCase()))].join(' & '))}</small>` : ''}</div>
              <div class="qty">${q ? `<button data-dec="${esc(m.code)}" aria-label="${t('Kurang')} ${esc(m.name)}">−</button><span>${q}</span>` : ''}
              <button class="plus" data-inc="${esc(m.code)}" aria-label="${t('Tambah')} ${esc(m.name)}">+</button></div></div>`;
          })
          .join('')
      : `<div class="empty">${t('Tiada item dalam kategori ini.')}</div>`;
    updateMenuCta();
  }

  const qtyOf = (code) => [...state.cart.values()].filter((l) => l.code === code).reduce((a, l) => a + l.qty, 0);
  const lineKey = (code, options) => [code, ...Object.keys(options).sort().map((k) => `${k}=${options[k]}`)].join('|');

  function addToCart(code, options = {}) {
    const key = lineKey(code, options);
    const cur = state.cart.get(key);
    if (qtyOf(code) >= 20) return;
    state.cart.set(key, { code, options, qty: (cur ? cur.qty : 0) + 1 });
  }

  // Kurangkan item: untuk item berpilihan, kurangkan yang terakhir ditambah.
  function removeFromCart(code) {
    const key = [...state.cart.keys()].reverse().find((k) => state.cart.get(k).code === code);
    if (!key) return;
    const l = state.cart.get(key);
    if (l.qty > 1) l.qty--; else state.cart.delete(key);
  }

  function cartLines() {
    return [...state.cart.values()]
      .map((l) => {
        const m = state.menu.find((x) => x.code === l.code);
        return m && { m, qty: l.qty, options: l.options, label: m.options.map((g) => l.options[g.name]).join(', ') };
      })
      .filter(Boolean);
  }

  // ---------- panel pilihan ----------
  let sheetItem = null;
  let sheetPick = {};
  function openSheet(m) {
    sheetItem = m;
    sheetPick = {};
    $('optTitle').textContent = m.name;
    $('optPrice').textContent = rm(m.price_cents);
    $('optGroups').innerHTML = m.options
      .map((g, gi) => `<div class="label">${esc(groupLabel(g.name))}</div><div class="choices" data-g="${gi}">${g.choices
        .map((c, ci) => `<button data-c="${ci}" aria-pressed="false">${esc(c)}</button>`).join('')}</div>`)
      .join('');
    $('optAdd').disabled = true;
    $('optSheet').hidden = false;
  }
  function closeSheet() { $('optSheet').hidden = true; sheetItem = null; }
  $('optGroups').addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const box = b.parentElement;
    const g = sheetItem.options[Number(box.dataset.g)];
    sheetPick[g.name] = g.choices[Number(b.dataset.c)];
    [...box.children].forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    $('optAdd').disabled = !sheetItem.options.every((x) => sheetPick[x.name]);
  });
  $('optAdd').addEventListener('click', () => {
    addToCart(sheetItem.code, { ...sheetPick });
    closeSheet();
    renderItems();
  });
  $('optCancel').addEventListener('click', closeSheet);
  $('optSheet').addEventListener('click', (e) => { if (e.target === $('optSheet')) closeSheet(); });
  const cartTotal = () => cartLines().reduce((a, l) => a + l.m.price_cents * l.qty, 0);
  const cartCount = () => cartLines().reduce((a, l) => a + l.qty, 0);

  function updateMenuCta() {
    if (state.step !== 'menu') return;
    const n = cartCount();
    $('ctaL').textContent = n ? t('{n} item', { n }) : t('Pilih item');
    $('ctaR').textContent = n ? t('Semak {amt}', { amt: rm(cartTotal()) }) : '';
    $('cta').disabled = !n;
  }

  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.category = b.dataset.cat;
    [...$('tabs').children].forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    renderItems();
  });
  $('items').addEventListener('click', (e) => {
    const inc = e.target.closest('[data-inc]');
    const dec = e.target.closest('[data-dec]');
    if (inc) {
      const m = state.menu.find((x) => x.code === inc.dataset.inc);
      if (m && m.options.length) return openSheet(m);
      addToCart(inc.dataset.inc);
    }
    if (dec) removeFromCart(dec.dataset.dec);
    if (inc || dec) renderItems();
  });
  $('changeSeat').addEventListener('click', () => go('seat'));

  // ---------- langkah 3 ----------
  function renderConfirm() {
    $('confirmSeat').textContent = t('Hantar ke {hall}, {seat}', { hall: state.showing.hall_name, seat: state.seat });
    const lines = cartLines();
    $('summary').innerHTML =
      lines.map((l) => `<div class="line"><span>${l.qty}× ${esc(l.m.name)}${l.m.size ? ` ${esc(l.m.size)}` : ''}${l.label ? `<small class="opts">${esc(l.label)}</small>` : ''}</span><span class="nowrap">${rm(l.m.price_cents * l.qty)}</span></div>`).join('') +
      `<div class="line tot"><span>${t('Jumlah')}</span><span class="nowrap">${rm(cartTotal())}</span></div>`;
    const cashOk = cartTotal() <= state.cashLimit;
    const cashBtn = document.querySelector('[data-pay="cash"]');
    cashBtn.disabled = !cashOk;
    $('cashNote').textContent = cashOk ? t('Sediakan duit kecil jika boleh') : t('Tunai hanya untuk pesanan sehingga {amt}', { amt: rm(state.cashLimit) });
    if (!cashOk && state.pay === 'cash') setPay('qr');
    $('ctaL').textContent = t('Hantar pesanan');
    $('ctaR').textContent = rm(cartTotal());
    $('cta').disabled = state.sending;
  }

  function setPay(p) {
    state.pay = p;
    document.querySelectorAll('[data-pay]').forEach((b) => {
      b.classList.toggle('on', b.dataset.pay === p);
      b.setAttribute('aria-pressed', b.dataset.pay === p);
    });
  }
  $('payOpts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pay]');
    if (b && !b.disabled) setPay(b.dataset.pay);
  });
  $('backToMenu').addEventListener('click', () => go('menu'));

  async function submit() {
    state.sending = true;
    $('cta').disabled = true;
    $('orderErr').hidden = true;
    try {
      const out = await api('/api/public/orders', {
        method: 'POST',
        body: {
          showingId: state.showing.id,
          seat: state.seat,
          items: cartLines().map((l) => ({ code: l.m.code, qty: l.qty, options: l.options })),
          payment: state.pay,
          note: $('note').value,
        },
      });
      store.set('sp_last_order', { id: out.id, t: out.token, at: Date.now() });
      location.href = `/pesanan?id=${out.id}&t=${encodeURIComponent(out.token)}`;
    } catch (e) {
      $('orderErr').textContent = e.message;
      $('orderErr').hidden = false;
      state.sending = false;
      $('cta').disabled = false;
      // Item habis atau kerusi salah: muat semula supaya penonton nampak keadaan terkini.
      const code = e.data && e.data.code;
      if (code === 'sold_out') loadMenu().catch(() => {});
      if (['seat_format', 'seat_row', 'seat_number', 'closed', 'showing'].includes(code)) setTimeout(() => go('seat'), 1800);
    }
  }

  // ---------- navigasi ----------
  async function go(step) {
    state.step = step;
    $('stepSeat').hidden = step !== 'seat';
    $('stepMenu').hidden = step !== 'menu';
    $('stepConfirm').hidden = step !== 'confirm';
    window.scrollTo(0, 0);
    if (step === 'seat') { await loadShowings(); updateSeatCta(); }
    if (step === 'menu') {
      $('changeSeat').textContent = `${state.showing.hall_name}, ${state.seat} ✎`;
      $('items').innerHTML = `<div class="empty">${t('Memuatkan menu…')}</div>`;
      updateMenuCta();
      try { await loadMenu(); } catch (e) { $('items').innerHTML = `<div class="error">${esc(e.message)}</div>`; }
    }
    if (step === 'confirm') renderConfirm();
  }

  $('cta').addEventListener('click', () => {
    if (state.step === 'seat') {
      if (!checkSeatLocally()) return;
      state.seat = seatValue();
      store.set('sp_seat', { showingId: state.showing.id, seat: state.seat });
      go('menu');
    } else if (state.step === 'menu') go('confirm');
    else if (state.step === 'confirm' && !state.sending) submit();
  });

  go('seat');
})();
