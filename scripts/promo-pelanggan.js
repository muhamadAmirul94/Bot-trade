// Video promo untuk PELANGGAN (penonton), menegak 1080x1920, ~37 s: docs/JustScan_Promo_Pelanggan.mp4
//
//   npm run promo:pelanggan
//
// Guna gambar skrin telefon sebenar dari justscan.my (docs/promo-src/, sudah dipotong: tiada status bar,
// notifikasi atau nama sebenar) dan gambar combo sebenar. Hanya aliran penonton: imbas → menu → combo →
// tambah → bayar bila sampai → jejak → justscan.my. Enjin rakaman + muzik dikongsi dengan scripts/promo.js.
// Untuk tukar gambar: ganti fail dalam docs/promo-src/ (nama fail sama) dan jalankan semula.
const fs = require('fs');
const path = require('path');
const { renderVideo, fontB64, W, H } = require('./promo');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'docs', 'promo-src');
const OUT = path.join(ROOT, 'docs', 'JustScan_Promo_Pelanggan.mp4');
const DURATION = 37;

const img = (f) => `data:image/jpeg;base64,${fs.readFileSync(path.join(SRC, f)).toString('base64')}`;

function stage() {
  const I = {
    m1: img('1_menu1.jpg'), m2: img('2_menu2.jpg'), m3: img('2_menu3.jpg'), add: img('3_tambah.jpg'),
    pay: img('4_bayar.jpg'), track: img('5_jejak.jpg'),
    k1: img('kad_royale.jpg'), k2: img('kad_classic.jpg'), k3: img('kad_mandu.jpg'), k4: img('kad_minis.jpg'),
  };
  const phone = (id, inner) => `<div class="phone" id="${id}"><div class="notch"></div><div class="scr">${inner}</div></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: PJS; src: url(data:font/woff2;base64,${fontB64()}) format('woff2'); font-weight: 400 800; }
  * { box-sizing: border-box; margin: 0; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #0b0709; font-family: PJS, Inter, sans-serif; color: #fff; }
  .bg { position: absolute; inset: 0; background: radial-gradient(120% 70% at 50% 0%, #5a0f22 0%, #22080f 55%, #0b0709 100%); }
  .curtain { position: absolute; top: 0; bottom: 0; width: 52%; background: repeating-linear-gradient(90deg, #7a0d24 0 18px, #5c0a1b 18px 36px); box-shadow: inset 0 0 60px #000; z-index: 50; }
  .curtain.l { left: 0; } .curtain.r { right: 0; }
  .glow { position: absolute; width: 520px; height: 520px; border-radius: 50%; background: radial-gradient(circle, rgba(255,196,51,.26), transparent 65%); left: 10px; top: 200px; }
  .scene { position: absolute; inset: 0; opacity: 0; }
  .big { font-weight: 800; font-size: 44px; line-height: 1.08; letter-spacing: -1px; text-align: center; padding: 0 30px; }
  .en { font-size: 14px; color: #c9a7af; text-align: center; margin-top: 8px; letter-spacing: .3px; }
  .sub { font-size: 19px; color: #f3d9df; text-align: center; padding: 0 40px; margin-top: 14px; line-height: 1.4; }
  .gold { color: #ffcc33; }
  .pop { font-size: 120px; text-align: center; }
  .head { position: absolute; top: 54px; left: 0; right: 0; text-align: center; }
  .head .big { font-size: 36px; margin-top: 12px; }
  .tag { display: inline-block; background: #ffcc33; color: #2a0a12; font-weight: 800; border-radius: 99px; padding: 7px 18px; font-size: 17px; }
  .phone { position: absolute; left: 50%; top: 236px; width: 330px; height: 626px; margin-left: -165px; border-radius: 46px; background: #111; padding: 10px; box-shadow: 0 30px 80px rgba(0,0,0,.7), 0 0 0 2px #3a2a2f, 0 0 70px rgba(255,204,51,.16); }
  .phone .scr { width: 100%; height: 100%; border-radius: 36px; overflow: hidden; position: relative; background: #141016; }
  .phone .scr img { width: 100%; height: 100%; object-fit: contain; object-position: top; background: #141016; display: block; position: absolute; left: 0; top: 0; }
  .phone .notch { position: absolute; top: 18px; left: 50%; width: 92px; height: 25px; margin-left: -46px; border-radius: 20px; background: #000; z-index: 2; }
  .chips { position: absolute; left: 0; right: 0; bottom: 30px; display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; padding: 0 24px; }
  .chip { background: rgba(20,10,14,.85); border: 1px solid rgba(255,204,51,.45); border-radius: 99px; padding: 9px 16px; font-size: 16px; font-weight: 700; }
  .qr { position: absolute; left: 50%; top: 330px; width: 260px; height: 260px; margin-left: -130px; background: #fff; border-radius: 26px; padding: 20px; box-shadow: 0 0 80px rgba(255,204,51,.35); }
  .qr i { display: block; width: 100%; height: 100%; border-radius: 6px; background:
    linear-gradient(#000 0 0) 0 0/28% 28% no-repeat, linear-gradient(#000 0 0) 100% 0/28% 28% no-repeat, linear-gradient(#000 0 0) 0 100%/28% 28% no-repeat,
    repeating-conic-gradient(#000 0 25%, #fff 0 50%) 0 0/24px 24px; }
  .qr b { position: absolute; left: 50%; top: 50%; width: 64px; height: 64px; margin: -32px; background: #ffcc33; border-radius: 16px; display: grid; place-items: center; font-size: 38px; border: 5px solid #fff; }
  .scanline { position: absolute; left: 50%; width: 300px; margin-left: -150px; height: 4px; background: #ffcc33; box-shadow: 0 0 22px #ffcc33; }
  .seat { position: absolute; left: 50%; top: 640px; margin-left: -110px; width: 220px; text-align: center; font-size: 17px; color: #f3d9df; }
  .cards { position: absolute; left: 0; right: 0; top: 250px; height: 560px; }
  .card { position: absolute; width: 230px; height: 230px; border-radius: 22px; overflow: hidden; box-shadow: 0 20px 50px rgba(0,0,0,.6), 0 0 0 2px rgba(255,204,51,.4); }
  .card img { width: 100%; height: 100%; object-fit: cover; }
  .logo { width: 110px; height: 110px; margin: 0 auto 18px; border-radius: 28px; background: #ffcc33; display: grid; place-items: center; font-size: 66px; box-shadow: 0 0 60px rgba(255,204,51,.5); }
  .url { margin: 26px auto 0; display: table; background: #ffcc33; color: #2a0a12; border-radius: 16px; padding: 12px 28px; font-weight: 800; font-size: 28px; }
  .center { position: absolute; left: 0; right: 0; top: 50%; }
  .bar { position: absolute; left: 0; bottom: 0; height: 5px; background: linear-gradient(90deg, #ffcc33, #ff7a45); z-index: 60; }
  .spark { position: absolute; width: 6px; height: 6px; border-radius: 50%; background: #ffd966; box-shadow: 0 0 10px #ffcc33; }
  .ring { position: absolute; width: 90px; height: 90px; border-radius: 50%; border: 4px solid #ffcc33; box-shadow: 0 0 24px #ffcc33; }
  </style></head><body>
  <div class="bg"></div><div class="glow" id="glow"></div><div id="sparks"></div>

  <div class="scene" id="s1"><div class="center" id="s1c"><div class="pop" id="s1pop">🍿</div>
    <div class="big">Lapar <span class="gold">tengah wayang?</span></div><div class="en">Hungry in the middle of the movie?</div>
    <div class="sub" id="s1s">Tak perlu keluar dewan. Tak perlu beratur.</div></div></div>

  <div class="scene" id="s2"><div class="head"><span class="tag">Langkah 1</span><div class="big">Imbas QR<br><span class="gold">di kerusi anda</span></div><div class="en">Scan the QR at your seat</div></div>
    <div class="qr" id="qr"><i></i><b>🍿</b></div><div class="scanline" id="scan"></div>
    <div class="chips" id="ch2"><span class="chip">📵 Tiada app</span><span class="chip">👤 Tiada akaun</span><span class="chip">🌐 BM / English</span></div></div>

  <div class="scene" id="s3"><div class="head"><span class="tag">Langkah 2</span><div class="big">Pilih dari <span class="gold">menu penuh</span></div><div class="en">Combos, à la carte, drinks</div></div>
    ${phone('ph3', `<img id="m1" src="${I.m1}"><img id="m2" src="${I.m2}"><img id="m3" src="${I.m3}">`)}</div>

  <div class="scene" id="s4"><div class="head"><div class="big">Combo dari<br><span class="gold" style="font-size:64px">RM20</span></div><div class="en">Popcorn + drink combos</div></div>
    <div class="cards"><div class="card" id="k1"><img src="${I.k1}"></div><div class="card" id="k2"><img src="${I.k2}"></div>
      <div class="card" id="k3"><img src="${I.k3}"></div><div class="card" id="k4"><img src="${I.k4}"></div></div>
    <div class="chips" id="ch4"><span class="chip">🍿 Popcorn</span><span class="chip">🥟 Mandu</span><span class="chip">🌭 Hot dog</span><span class="chip">🥤 Air</span></div></div>

  <div class="scene" id="s5"><div class="head"><span class="tag">Langkah 3</span><div class="big">Nak tambah <span class="gold">air?</span></div><div class="en">Add more with one tap</div></div>
    ${phone('ph5', `<img id="im5" src="${I.add}">`)}</div>

  <div class="scene" id="s6"><div class="head"><span class="tag">Langkah 4</span><div class="big">Bayar bila <span class="gold">makanan sampai</span></div><div class="en">Pay when your food arrives</div></div>
    ${phone('ph6', `<img src="${I.pay}">`)}
    <div class="chips" id="ch6"><span class="chip">📱 DuitNow QR</span><span class="chip">💵 Tunai</span></div></div>

  <div class="scene" id="s7"><div class="head"><div class="big">Crew hantar <span class="gold">terus ke kerusi</span></div><div class="en">Delivered straight to your seat</div></div>
    ${phone('ph7', `<img id="im7" src="${I.track}"><div class="ring" id="ring"></div>`)}
    <div class="chips" id="ch7"><span class="chip">📍 Jejak secara langsung</span><span class="chip">🎬 Tak terlepas babak</span></div></div>

  <div class="scene" id="s8"><div class="center" id="s8c"><div class="logo">🍿</div><div class="big">Imbas. Pesan.<br><span class="gold">Nikmati filem.</span></div>
    <div class="en">Scan. Order. Enjoy the movie.</div>
    <div class="url">justscan.my</div><div class="sub" style="margin-top:18px">Imbas QR di kerusi anda<br><b class="gold">TGV Taiping</b></div></div></div>

  <div class="curtain l" id="cl"></div><div class="curtain r" id="cr"></div><div class="bar" id="bar"></div>
  <script>
  const DUR = ${DURATION};
  const S = { s1: [0, 4.5], s2: [4.5, 9], s3: [9, 15.5], s4: [15.5, 20], s5: [20, 24], s6: [24, 28], s7: [28, 32.5], s8: [32.5, DUR] };
  const $ = (id) => document.getElementById(id);
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (x) => 1 - Math.pow(1 - cl(x), 3);
  const easeIO = (x) => (x = cl(x), x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const back = (x) => { x = cl(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const sp = $('sparks');
  const sparks = Array.from({ length: 26 }, (_, i) => { const d = document.createElement('div'); d.className = 'spark'; sp.appendChild(d); return { d, x: (i * 97) % ${W}, s: 18 + (i * 37) % 40, o: (i * 53) % 100 / 100 }; });
  const show = (id, lt, d = 1) => { $(id).style.opacity = ease((lt - d) / .6); $(id).style.transform = 'translateY(' + (1 - ease((lt - d) / .6)) * 20 + 'px)'; };
  const phoneIn = (id, lt) => { $(id).style.transform = 'translateY(' + (1 - ease(lt / .7)) * 140 + 'px) rotate(' + (1 - ease(lt / .7)) * 4 + 'deg)'; };
  // Kedudukan kad combo (grid 2x2) dan arah masuk.
  const K = [['k1', 30, 0, -320, -8], ['k2', 280, 0, 320, 7], ['k3', 30, 260, -320, 6], ['k4', 280, 260, 320, -7]];
  function render(t) {
    const open = easeIO(t / 1.4), close = easeIO((t - (DUR - 1.1)) / 1.1);
    const c = Math.max(0, 1 - open) + close;
    $('cl').style.transform = 'translateX(' + (-100 + c * 100) + '%)';
    $('cr').style.transform = 'translateX(' + (100 - c * 100) + '%)';
    $('bar').style.width = (t / DUR * 100) + '%';
    $('glow').style.transform = 'translate(' + Math.sin(t * .6) * 40 + 'px,' + Math.cos(t * .5) * 60 + 'px)';
    sparks.forEach((p) => { const y = ${H} - ((t * p.s + p.o * ${H}) % (${H} + 40)); p.d.style.transform = 'translate(' + (p.x + Math.sin(t + p.o * 6) * 14) + 'px,' + y + 'px)'; p.d.style.opacity = .25 + .5 * Math.abs(Math.sin(t * 1.3 + p.o * 9)); });
    for (const [id, [a, b]] of Object.entries(S)) {
      const el = $(id), fin = ease((t - a) / .5), fout = 1 - ease((t - (b - .45)) / .45);
      const on = t >= a - .01 && t <= b + .01;
      el.style.opacity = on ? Math.min(fin, id === 's8' ? 1 : fout) : 0;
      if (!on) continue;
      const lt = t - a;
      if (id === 's1') {
        $('s1c').style.transform = 'translateY(-50%)';
        $('s1pop').style.transform = 'scale(' + back((lt - .7) / .7) + ') rotate(' + Math.sin(lt * 3) * 6 + 'deg)';
        $('s1s').style.opacity = ease((lt - 2) / .6);
      }
      if (id === 's2') {
        $('qr').style.transform = 'scale(' + back(lt / .7) + ')';
        $('scan').style.top = (345 + (Math.sin(lt * 3.2) * .5 + .5) * 230) + 'px';
        show('ch2', lt, 1.2);
      }
      if (id === 's3') {
        phoneIn('ph3', lt);
        // Tiga skrin menu bersilih ganti sambil skrol perlahan.
        [['m1', 0], ['m2', 2.1], ['m3', 4.2]].forEach(([m, s0], i) => {
          const k = lt - s0;
          $(m).style.opacity = i === 0 ? 1 : ease(k / .45);
          $(m).style.transform = 'translateY(' + (-easeIO(k / 2.3) * 40) + 'px)';
        });
      }
      if (id === 's4') {
        K.forEach(([k, x, y, dx, r], i) => {
          const p = back((lt - .2 - i * .18) / .7);
          $(k).style.transform = 'translate(' + (x + (1 - p) * dx) + 'px,' + y + 'px) rotate(' + (r * (1 - p) + Math.sin(lt * 1.5 + i) * 1.5) + 'deg) scale(' + (1 + .02 * Math.sin(lt * 2 + i)) + ')';
          $(k).style.opacity = cl(p * 1.5);
        });
        show('ch4', lt, 1.4);
      }
      if (id === 's5') { phoneIn('ph5', lt); $('im5').style.transform = 'translateY(' + (-easeIO((lt - .8) / 2.4) * 60) + 'px)'; }
      if (id === 's6') { phoneIn('ph6', lt); show('ch6', lt, 1); }
      if (id === 's7') {
        phoneIn('ph7', lt); show('ch7', lt, 1.2);
        // Zoom ke kerusi penonton (pin #A009 di ~30% lebar, ~67% tinggi skrin), cincin berdenyut di situ.
        const z = easeIO((lt - .8) / 1.6), px = 94, py = 408, dx = 61 * z, dy = -105 * z;
        $('im7').style.transformOrigin = px + 'px ' + py + 'px';
        $('im7').style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + (1 + z * .7) + ')';
        const pulse = (lt * 1.3) % 1;
        $('ring').style.left = (px + dx - 45) + 'px'; $('ring').style.top = (py + dy - 45) + 'px';
        $('ring').style.opacity = z * (1 - pulse); $('ring').style.transform = 'scale(' + (.4 + pulse * 1.1) + ')';
      }
      if (id === 's8') $('s8c').style.transform = 'translateY(-50%) scale(' + (0.9 + .1 * back(lt / .8)) + ')';
    }
  }
  render(0);
  </script></body></html>`;
}

renderVideo(stage(), DURATION, OUT).catch((e) => { console.error(e); process.exit(1); });
