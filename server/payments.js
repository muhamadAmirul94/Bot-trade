// "Soket" payment gateway. Gateway sebenar (iPay88, Billplz, Curlec, Stripe, ...) ditentukan oleh HQ pelanggan,
// jadi JustScan tidak terikat pada satu gateway. Setiap gateway ialah satu penyedia dengan bentuk yang sama:
//
//   register({
//     name: 'billplz',                         // nama dalam PAYMENT_PROVIDER
//     online: true,
//     async create(order, ctx)  -> { url, ref } // buat bil; url = halaman bayar gateway, ref = rujukan unik
//     verify(req, rawBody)      -> { ref, paid, amount_cents } | null  // sahkan webhook (tandatangan!) dan baca hasilnya
//   })
//
// Lalai 'manual' (sekarang): tiada bayaran online; staff sahkan tunai / DuitNow QR semasa hantar,
// dan pengurus padankan dengan penyata bank di Admin › Hari ini › Padanan bayaran.
// Bila HQ tetapkan gateway: tulis satu penyedia di sini, set PAYMENT_PROVIDER, dan tambah butang "Bayar online"
// pada halaman pesan (POST /api/public/orders/:id/pay pulangkan url gateway). Pengesahan webhook sudah tersedia.
const providers = new Map();

function register(p) {
  if (!p || !p.name) throw new Error('Penyedia bayaran perlu nama.');
  providers.set(p.name, p);
  return p;
}
function get(name) {
  return providers.get(name || 'manual') || providers.get('manual');
}

register({ name: 'manual', online: false });

module.exports = { register, get };
