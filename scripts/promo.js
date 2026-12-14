// Jana video promo menegak (1080x1920, ~36 s, MP4 H.264 + muzik ringan): docs/JustScan_Promo.mp4
//
//   npm run promo
//
// Perlu Playwright + Chromium + ffmpeg (mesin pembangunan sahaja, bukan server). Skrip ini:
//   1. buka server demo sementara (guna scripts/laporan.js) dan ambil gambar skrin sebenar
//      (telefon penonton, iPad staff, PC admin)
//   2. susun babak animasi dalam satu halaman HTML; masa dikawal sendiri (render(t)) jadi setiap
//      bingkai tepat dan licin, bukan rakaman skrin yang tersekat-sekat
//   3. tangkap 30 bingkai sesaat, jana muzik latar (sintesis ringkas, tiada hak cipta) dan gabung dengan ffmpeg.
// pasang.sh hantar video ini ke bot Telegram backup bila fail video berubah.
process.env.TZ = process.env.TZ || 'Asia/Kuala_Lumpur';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { demoServer, seedOrders, sleep } = require('./laporan');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'JustScan_Promo.mp4');
const FPS = 30;
const W = 540, H = 960, SCALE = 2; // 1080x1920

let chromium, devices;
try { ({ chromium, devices } = require('playwright')); } catch {
  console.error('Playwright tiada. Jalankan di mesin pembangunan: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.error('ffmpeg tiada.'); process.exit(1); }
// Video kedua untuk pelanggan (gambar skrin telefon sebenar): scripts/promo-pelanggan.js

const b64 = (buf) => `data:image/jpeg;base64,${buf.toString('base64')}`;

async function capture(base, scanKey, orders) {
  const browser = await chromium.launch();
  const img = {};
  const ctxOf = async (opts) => {
    const ctx = await browser.newContext({ ...opts, timezoneId: 'Asia/Kuala_Lumpur' });
    await ctx.addInitScript(() => { try { localStorage.setItem('sp_lang', '"ms"'); } catch { /* */ } });
    return ctx;
  };
  const shot = async (p, full) => b64(await p.screenshot({ type: 'jpeg', quality: 85, fullPage: !!full }));
  // Tinggi skrin dipadan dengan bingkai telefon dalam video (280x582 px).
  const phone = { ...devices['iPhone 13'], viewport: { width: 390, height: 810 }, deviceScaleFactor: 2 };

  let ctx = await ctxOf(phone);
  let p = await ctx.newPage();
  await p.goto(`${base}/?k=${scanKey}`); await sleep(1800);
  img.home = await shot(p);
  await p.locator('.hcard').first().click(); await sleep(1000);
  await p.selectOption('#seatRow', 'F').catch(() => {});
  await p.fill('#seatNum', '8').catch(() => {});
  await p.locator('#seatNum').dispatchEvent('input').catch(() => {}); await sleep(700);
  await p.locator('#seatPlanBox').scrollIntoViewIfNeeded().catch(() => {}); await sleep(400);
  img.seat = await shot(p);
  if (!(await p.locator('#cta').isDisabled())) {
    await p.click('#cta'); await sleep(1500);
    // Tambah beberapa item tanpa pilihan (item berpilihan buka helaian, jadi tutup semula).
    const plus = p.locator('[data-inc]');
    let added = 0;
    for (let i = 0; i < Math.min(8, await plus.count()) && added < 3; i++) {
      await plus.nth(i).click().catch(() => {}); await sleep(500);
      const cancel = p.getByRole('button', { name: 'Batal', exact: true });
      if (await cancel.isVisible().catch(() => false)) { await cancel.click().catch(() => {}); await sleep(400); } else added++;
    }
    await p.keyboard.press('Escape').catch(() => {});
    await p.evaluate(() => window.scrollTo(0, 0)); await sleep(300);
    img.menu = await shot(p);
  }
  await ctx.close();

  const track = orders.find((o) => o.steps === 3 && !o.paid) || orders[0];
  ctx = await ctxOf(phone);
  p = await ctx.newPage();
  await p.goto(`${base}/pesanan?id=${track.id}&t=${track.token}`); await sleep(4500);
  img.track = await shot(p);
  await ctx.close();

  ctx = await ctxOf({ ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1.5 });
  p = await ctx.newPage();
  await p.goto(`${base}/login.html`);
  await p.evaluate(() => fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'runner', pin: '572031' }) }));
  await p.goto(`${base}/dapur`); await sleep(2000);
  await p.mouse.click(5, 5).catch(() => {}); await sleep(600);
  await p.evaluate(() => document.querySelectorAll('.sound-veil, [class*="veil"]').forEach((e) => e.remove()));
  img.staff = await shot(p);
  await ctx.close();

  ctx = await ctxOf({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  p = await ctx.newPage();
  await p.goto(`${base}/login.html`);
  await p.evaluate(() => fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) }));
  await p.goto(`${base}/admin`); await sleep(2200);
  img.admin = await shot(p);
  await ctx.close();
  await browser.close();
  return img;
}

// Halaman animasi. Setiap babak: [mula, tamat] dalam saat; render(t) kira kedudukan semua elemen.
function stage(img, logo) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: PJS; src: url(data:font/woff2;base64,${logo.font}) format('woff2'); font-weight: 400 800; }
  * { box-sizing: border-box; margin: 0; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #0b0709; font-family: PJS, Inter, sans-serif; color: #fff; }
  .bg { position: absolute; inset: 0; background: radial-gradient(120% 70% at 50% 0%, #5a0f22 0%, #22080f 55%, #0b0709 100%); }
  .curtain { position: absolute; top: 0; bottom: 0; width: 52%; background: repeating-linear-gradient(90deg, #7a0d24 0 18px, #5c0a1b 18px 36px); box-shadow: inset 0 0 60px #000; z-index: 50; }
  .curtain.l { left: 0; } .curtain.r { right: 0; }
  .glow { position: absolute; width: 520px; height: 520px; border-radius: 50%; background: radial-gradient(circle, rgba(255,196,51,.28), transparent 65%); left: 10px; top: 180px; }
  .scene { position: absolute; inset: 0; opacity: 0; }
  .big { font-weight: 800; font-size: 46px; line-height: 1.08; letter-spacing: -1px; text-align: center; padding: 0 34px; }
  .sub { font-size: 19px; color: #f3d9df; text-align: center; padding: 0 44px; margin-top: 14px; line-height: 1.4; }
  .en { font-size: 14px; color: #c9a7af; text-align: center; margin-top: 8px; letter-spacing: .3px; }
  .gold { color: #ffcc33; }
  .pop { font-size: 120px; text-align: center; }
  .step { display: inline-flex; align-items: center; gap: 10px; background: #ffcc33; color: #2a0a12; font-weight: 800; border-radius: 99px; padding: 6px 16px 6px 6px; font-size: 17px; }
  .step b { background: #2a0a12; color: #ffcc33; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-size: 16px; }
  .head { position: absolute; top: 64px; left: 0; right: 0; text-align: center; }
  .head .big { font-size: 36px; margin-top: 14px; }
  .phone { position: absolute; left: 50%; top: 250px; width: 300px; height: 602px; margin-left: -150px; border-radius: 44px; background: #111; padding: 10px; box-shadow: 0 30px 80px rgba(0,0,0,.7), 0 0 0 2px #3a2a2f, 0 0 60px rgba(255,204,51,.15); }
  .phone .scr { width: 100%; height: 100%; border-radius: 34px; overflow: hidden; position: relative; background: #101014; }
  .phone .scr img { width: 100%; display: block; position: absolute; left: 0; top: 0; }
  .phone .notch { position: absolute; top: 18px; left: 50%; width: 90px; height: 24px; margin-left: -45px; border-radius: 20px; background: #000; z-index: 2; }
  .tab { position: absolute; left: 50%; top: 300px; width: 500px; margin-left: -250px; border-radius: 24px; background: #111; padding: 12px; box-shadow: 0 30px 80px rgba(0,0,0,.7), 0 0 0 2px #3a2a2f; }
  .tab img { width: 100%; display: block; border-radius: 14px; }
  .chips { position: absolute; left: 0; right: 0; bottom: 38px; display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; padding: 0 30px; }
  .chip { background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.2); border-radius: 99px; padding: 8px 16px; font-size: 16px; font-weight: 700; }
  .scanline { position: absolute; left: 8%; right: 8%; height: 3px; background: #ffcc33; box-shadow: 0 0 18px #ffcc33; z-index: 3; }
  .qr { position: absolute; left: 50%; top: 360px; width: 230px; height: 230px; margin-left: -115px; background: #fff; border-radius: 22px; padding: 18px; }
  .qr i { display: block; width: 100%; height: 100%; background:
    conic-gradient(from 90deg at 18% 18%, #000 0 25%, transparent 0) 0 0/20% 20%,
    repeating-linear-gradient(45deg, #000 0 6px, #fff 6px 12px); border-radius: 6px; }
  .x { position: absolute; left: 50%; top: 380px; width: 280px; margin-left: -140px; text-align: center; font-size: 84px; white-space: nowrap; }
  .strike { position: absolute; left: 50%; top: 440px; width: 0; height: 10px; margin-left: -140px; background: #ff4d6d; border-radius: 6px; transform: rotate(-12deg); box-shadow: 0 0 20px #ff4d6d; }
  .logo { width: 110px; height: 110px; margin: 0 auto 18px; border-radius: 28px; background: #ffcc33; display: grid; place-items: center; font-size: 66px; box-shadow: 0 0 60px rgba(255,204,51,.5); }
  .url { margin: 26px auto 0; display: table; background: #ffcc33; color: #2a0a12; border-radius: 16px; padding: 12px 26px; font-weight: 800; font-size: 26px; }
  .center { position: absolute; left: 0; right: 0; top: 50%; }
  .bar { position: absolute; left: 0; bottom: 0; height: 5px; background: linear-gradient(90deg, #ffcc33, #ff7a45); z-index: 60; }
  .spark { position: absolute; width: 6px; height: 6px; border-radius: 50%; background: #ffd966; box-shadow: 0 0 10px #ffcc33; }
  </style></head><body>
  <div class="bg"></div><div class="glow" id="glow"></div>
  <div id="sparks"></div>

  <div class="scene" id="s1"><div class="center" id="s1c"><div class="pop" id="s1pop">🍿</div><div class="big">Lapar <span class="gold">tengah wayang?</span></div><div class="en">Hungry in the middle of the movie?</div></div></div>

  <div class="scene" id="s2"><div class="head"><div class="big">Tak perlu keluar dewan.<br><span class="gold">Tak perlu beratur.</span></div><div class="en">Don't leave the hall. Don't queue.</div></div>
    <div class="x">🚶‍♂️🚶‍♀️🚶</div><div class="strike" id="strike"></div>
    <div class="sub" style="position:absolute;bottom:170px;left:0;right:0">Tak terlepas babak penting lagi.</div></div>

  <div class="scene" id="s3"><div class="head"><span class="step"><b>1</b>Imbas QR di kerusi</span><div class="big">Tiada app.<br>Tiada akaun.</div></div>
    <div class="qr" id="qr"><i></i></div><div class="scanline" id="scan" style="left:150px;right:150px"></div>
    <div class="phone" id="ph3"><div class="notch"></div><div class="scr"><img src="${img.home}"></div></div></div>

  <div class="scene" id="s4"><div class="head"><span class="step"><b>2</b>Pilih dewan &amp; kerusi</span><div class="big">Pelan kerusi <span class="gold">sebenar</span></div></div>
    <div class="phone" id="ph4"><div class="notch"></div><div class="scr"><img id="im4" src="${img.seat}"></div></div></div>

  <div class="scene" id="s5"><div class="head"><span class="step"><b>3</b>Pilih menu</span><div class="big">Popcorn, air, <span class="gold">combo</span></div></div>
    <div class="phone" id="ph5"><div class="notch"></div><div class="scr"><img id="im5" src="${img.menu || img.home}"></div></div></div>

  <div class="scene" id="s6"><div class="head"><span class="step"><b>4</b>Jejak secara langsung</span><div class="big">Terus <span class="gold">ke kerusi anda</span></div></div>
    <div class="phone" id="ph6"><div class="notch"></div><div class="scr"><img src="${img.track}"></div></div>
    <div class="chips" id="ch6"><span class="chip">💵 Tunai</span><span class="chip">📱 DuitNow QR</span><span class="chip">✅ Bayar bila sampai</span></div></div>

  <div class="scene" id="s7"><div class="head"><span class="step"><b>🔔</b>Candy bar</span><div class="big">Pesanan masuk<br><span class="gold">serta-merta</span></div><div class="en">Staff screen chimes instantly</div></div>
    <div class="tab" id="tb7"><img src="${img.staff}"></div>
    <div class="chips" id="ch7"><span class="chip">🗺️ Peta hantaran</span><span class="chip">⏱️ Amaran lambat</span><span class="chip">🔐 PIN staff</span></div></div>

  <div class="scene" id="s8"><div class="head"><span class="step"><b>📊</b>Pengurus</span><div class="big">Jualan &amp; laporan<br><span class="gold">masa nyata</span></div></div>
    <div class="tab" id="tb8"><img src="${img.admin}"></div>
    <div class="chips" id="ch8"><span class="chip">📈 Trend jualan</span><span class="chip">🧾 Padanan bayaran</span><span class="chip">🛡️ Anti pesanan palsu</span></div></div>

  <div class="scene" id="s9"><div class="center" id="s9c"><div class="logo">🍿</div><div class="big">JustScan<br><span class="gold">Scan &amp; Pesan</span></div>
    <div class="sub">Imbas. Pesan. Nikmati filem.</div><div class="en">Scan. Order. Enjoy the movie.</div>
    <div class="url">justscan.my</div><div class="sub" style="margin-top:18px;font-size:16px">Kini di TGV Taiping</div></div></div>

  <div class="curtain l" id="cl"></div><div class="curtain r" id="cr"></div>
  <div class="bar" id="bar"></div>
  <script>
  const DUR = ${DURATION};
  const S = { s1: [0, 4], s2: [4, 8], s3: [8, 12.5], s4: [12.5, 17], s5: [17, 21.5], s6: [21.5, 26], s7: [26, 30], s8: [30, 34], s9: [34, DUR] };
  const $ = (id) => document.getElementById(id);
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (x) => 1 - Math.pow(1 - cl(x), 3);
  const easeIO = (x) => (x = cl(x), x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const back = (x) => { x = cl(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const sp = $('sparks');
  const sparks = Array.from({ length: 26 }, (_, i) => { const d = document.createElement('div'); d.className = 'spark'; sp.appendChild(d); return { d, x: (i * 97) % ${W}, s: 18 + (i * 37) % 40, o: (i * 53) % 100 / 100 }; });
  function render(t) {
    // Tirai buka pada mula, tutup pada akhir.
    const open = easeIO(t / 1.4), close = easeIO((t - (DUR - 1.1)) / 1.1);
    const c = Math.max(0, 1 - open) + close;
    $('cl').style.transform = 'translateX(' + (-100 + c * 100) + '%)';
    $('cr').style.transform = 'translateX(' + (100 - c * 100) + '%)';
    $('bar').style.width = (t / DUR * 100) + '%';
    $('glow').style.transform = 'translate(' + Math.sin(t * .6) * 40 + 'px,' + Math.cos(t * .5) * 60 + 'px)';
    sparks.forEach((p) => { const y = ${H} - ((t * p.s + p.o * ${H}) % (${H} + 40)); p.d.style.transform = 'translate(' + (p.x + Math.sin(t + p.o * 6) * 14) + 'px,' + y + 'px)'; p.d.style.opacity = .25 + .5 * Math.abs(Math.sin(t * 1.3 + p.o * 9)); });
    for (const [id, [a, b]] of Object.entries(S)) {
      const el = $(id), k = (t - a) / (b - a), fin = ease((t - a) / .5), fout = 1 - ease((t - (b - .45)) / .45);
      const on = t >= a - .01 && t <= b + .01;
      el.style.opacity = on ? Math.min(fin, id === 's9' ? 1 : fout) : 0;
      el.style.transform = on ? 'translateY(' + (1 - fin) * 30 + 'px)' : '';
      if (!on) continue;
      const lt = t - a;
      if (id === 's1') { $('s1pop').style.transform = 'scale(' + back((lt - .6) / .7) + ') rotate(' + Math.sin(lt * 3) * 6 + 'deg)'; $('s1c').style.transform = 'translateY(-50%)'; }
      if (id === 's2') $('strike').style.width = ease((lt - 1.2) / .5) * 280 + 'px';
      if (id === 's3') {
        const ph = ease((lt - 1.6) / .8);
        $('qr').style.opacity = 1 - ph; $('qr').style.transform = 'scale(' + (1 - ph * .3) + ')';
        $('scan').style.top = (380 + (Math.sin(lt * 4) * .5 + .5) * 190) + 'px'; $('scan').style.opacity = 1 - ph;
        $('ph3').style.transform = 'translateY(' + (1 - ph) * 700 + 'px) rotate(' + (1 - ph) * 8 + 'deg)';
      }
      const phoneIn = (ph, img, scroll) => {
        $(ph).style.transform = 'translateY(' + (1 - ease(lt / .7)) * 120 + 'px) scale(' + (0.96 + .04 * ease(lt / .7)) + ')';
        if (img) { const im = $(img), max = Math.max(0, im.offsetHeight - 630); im.style.transform = 'translateY(' + (-easeIO((lt - .9) / 2.6) * Math.min(max, scroll)) + 'px)'; }
      };
      if (id === 's4') phoneIn('ph4');
      if (id === 's5') phoneIn('ph5');
      if (id === 's6') { phoneIn('ph6'); $('ch6').style.opacity = ease((lt - 1) / .6); $('ch6').style.transform = 'translateY(' + (1 - ease((lt - 1) / .6)) * 20 + 'px)'; }
      if (id === 's7' || id === 's8') {
        const tb = id === 's7' ? 'tb7' : 'tb8', ch = id === 's7' ? 'ch7' : 'ch8';
        $(tb).style.transform = 'perspective(900px) rotateX(' + (1 - ease(lt / .9)) * 25 + 'deg) rotateY(' + (-6 + lt * 1.5) + 'deg) scale(' + (1 + lt * .02) + ')';
        $(ch).style.opacity = ease((lt - 1) / .6); $(ch).style.transform = 'translateY(' + (1 - ease((lt - 1) / .6)) * 20 + 'px)';
      }
      if (id === 's9') $('s9c').style.transform = 'translateY(-50%) scale(' + (0.9 + .1 * back(lt / .8)) + ')';
    }
  }
  render(0);
  </script></body></html>`;
}

const DURATION = 39;

// Muzik latar ringkas (sintesis sendiri): pad kord + arpeggio pluck + ketukan lembut, 100 bpm.
function music(file, DURATION) {
  const py = `
import numpy as np, wave
sr=44100; dur=${DURATION}; t=np.arange(int(sr*dur))/sr
bpm=100; beat=60/bpm; bar=beat*4
def f(n): return 440*2**((n-69)/12)
prog=[[57,61,64,69],[52,56,59,64],[54,57,61,66],[50,54,57,62]]  # A E F#m D
out=np.zeros_like(t)
for i in range(int(dur/bar)+1):
    s=i*bar; ch=prog[i%4]; m=(t>=s)&(t<s+bar+.6); tt=t[m]-s
    env=np.minimum(1,tt/0.4)*np.exp(-np.maximum(0,tt-bar)/0.3)
    for n in ch: out[m]+=0.05*env*(np.sin(2*np.pi*f(n)*tt)+.3*np.sin(2*np.pi*f(n)*2.003*tt))
    out[m]+=0.09*env*np.sin(2*np.pi*f(ch[0]-12)*tt)
    for k in range(8):
        a=s+k*beat/2; mm=(t>=a)&(t<a+.5); x=t[mm]-a
        n=ch[[0,1,2,3,2,1,2,3][k]]+12
        out[mm]+=0.06*np.exp(-x*7)*np.sin(2*np.pi*f(n)*x)
    if i>0:
        for k in range(4):
            a=s+k*beat; mm=(t>=a)&(t<a+.25); x=t[mm]-a
            out[mm]+=0.22*np.exp(-x*22)*np.sin(2*np.pi*(55+90*np.exp(-x*35))*x)
            if k%2:
                rng=np.random.default_rng(k+i); out[mm]+=0.05*np.exp(-x*40)*rng.standard_normal(mm.sum())
fade=np.minimum(1,t/1.0)*np.minimum(1,(dur-t)/2.0)
out=np.tanh(out*fade*1.4)*0.7
d=np.int16(out*32767)
w=wave.open(${JSON.stringify(file)},'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(d.tobytes()); w.close()
`;
  execFileSync('python3', ['-c', py]);
}

// Rakam halaman animasi (mesti ada fungsi global render(t)) bingkai demi bingkai, tambah muzik, simpan MP4.
async function renderVideo(html, duration, out) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'justscan-promo-'));
  try {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const frames = Math.round(duration * FPS);
    console.log(`Rakam ${frames} bingkai…`);
    for (let i = 0; i < frames; i++) {
      await page.evaluate((t) => render(t), i / FPS);
      fs.writeFileSync(path.join(work, `f${String(i).padStart(5, '0')}.jpg`), await page.screenshot({ type: 'jpeg', quality: 92 }));
      if (i % 150 === 0) process.stdout.write(`  ${Math.round(i / frames * 100)}%\n`);
    }
    await browser.close();
    music(path.join(work, 'music.wav'), duration);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(work, 'f%05d.jpg'), '-i', path.join(work, 'music.wav'),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-c:a', 'aac', '-b:a', '128k',
      '-shortest', '-movflags', '+faststart', out]);
    console.log(`Video disimpan: ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB, ${duration} s)`);
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}

const fontB64 = () => fs.readFileSync(path.join(ROOT, 'public', 'fonts', 'plus-jakarta-sans.woff2')).toString('base64');

module.exports = { renderVideo, fontB64, W, H };

if (require.main === module) (async () => {
  const srv = await demoServer();
  try {
    const orders = await seedOrders(srv.base, srv.scanKey);
    console.log('Ambil gambar skrin…');
    const img = await capture(srv.base, srv.scanKey, orders);
    srv.stop();
    await renderVideo(stage(img, { font: fontB64() }), DURATION, OUT);
  } finally { srv.stop(); }
})().catch((e) => { console.error(e); process.exit(1); });
