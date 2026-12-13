// Mesej ralat dalam Bahasa Inggeris untuk klien yang menghantar header X-Lang: en.
const STATIC = {
  'Format kerusi tidak sah. Contoh: F12': 'Invalid seat format. Example: F12',
  'Pesanan kosong.': 'Your order is empty.',
  'Butang ini tidak digunakan.': 'This button is not in use.',
  'Candy bar sudah mula menyediakan pesanan anda.': 'The candy bar has already started on your order.',
  'Candy bar sudah dipanggil untuk pesanan ini.': 'The candy bar has already been called for this order.',
  'Sila tunggu sebentar lagi.': 'Please wait a little longer.',
  'Pesanan ini sudah siap atau sedang dihantar. Buat pesanan baru selepas ia sampai.': 'This order is already ready or on its way. Place a new order after it arrives.',
  'Tidak boleh tambah lagi untuk pesanan ini.': 'No more items can be added to this order.',
  'Pesanan ini tidak boleh diulang.': 'This order cannot be repeated.',
  'Rating boleh diberi selepas pesanan sampai.': 'You can rate once your order has arrived.',
  'Terima kasih, rating anda sudah diterima.': 'Thank you, your rating has already been received.',
  'Pilih 1 hingga 5 bintang.': 'Choose 1 to 5 stars.',
  'Tukar kerusi tidak dibenarkan. Sila hubungi candy bar.': 'Changing seats is not available. Please contact the candy bar.',
  'Pesanan ini sudah sampai atau dibatalkan. Kerusi tidak boleh ditukar.': 'This order has arrived or was cancelled. The seat can no longer be changed.',
  'Kerusi sudah ditukar. Sila hubungi candy bar untuk tukar lagi.': 'The seat was already changed. Please contact the candy bar to change it again.',
  'Itu kerusi yang sama. Pilih dewan atau kerusi lain.': 'That is the same seat. Choose another hall or seat.',
  'Pembatalan oleh penonton tidak dibenarkan. Sila hubungi candy bar.': 'Cancelling is not available. Please contact the candy bar.',
  'Sila beritahu sebab pembatalan.': 'Please tell us why you are cancelling.',
  'Pesanan ini sudah dibatalkan.': 'This order has already been cancelled.',
  'Candy bar sudah mula menyediakan pesanan anda. Pesanan tidak boleh dibatalkan lagi.': 'The candy bar has started preparing your order. It can no longer be cancelled.',
  'Terlalu banyak item.': 'Too many items.',
  'Kuantiti tidak sah.': 'Invalid quantity.',
  'Item tidak dijumpai.': 'Item not found.',
  'Item berganda dalam pesanan.': 'Duplicate item in the order.',
  'Tayangan tidak dijumpai.': 'Hall not found.',
  'Pesanan untuk tayangan ini sudah ditutup.': 'Ordering for this hall is closed.',
  'Hanya staff boleh tambah masa.': 'Only staff can add time.',
  'Masa hanya boleh ditambah sebelum pesanan dibawa.': 'Time can only be added before the order is picked up.',
  'Pilih masa tambahan antara 1 hingga 30 minit.': 'Choose between 1 and 30 extra minutes.',
  'Kerusi ini disekat sebentar kerana tiada orang semasa penghantaran. Cuba lagi dalam beberapa minit.': 'This seat is briefly blocked because no one was there when we delivered. Please try again in a few minutes.',
  'Kerusi ini sudah ada pesanan yang sedang diproses.': 'This seat already has an order in progress.',
  'Dapur sedang penuh. Sila cuba lagi dalam beberapa minit.': 'The kitchen is busy. Please try again in a few minutes.',
  'Pilih cara bayar.': 'Please choose a payment method.',
  'Pesanan tidak dijumpai.': 'Order not found.',
  'Status pesanan ini tidak boleh diubah.': 'This order status cannot be changed.',
  'Hanya dapur boleh ubah status ini.': 'Only the kitchen can change this status.',
  'Hanya runner boleh ambil pesanan.': 'Only runners can take orders.',
  'Pesanan sudah dikemas kini oleh staff lain.': 'This order was already updated by another staff member.',
  'Hanya runner boleh tandakan hantaran.': 'Only runners can mark deliveries.',
  'Pilih cara bayaran yang diterima.': 'Choose the payment method received.',
  'Ambil pesanan dahulu sebelum tandakan sampai.': 'Take the order before marking it delivered.',
  'Pesanan ini dipegang oleh runner lain.': 'This order is held by another runner.',
  'Pesanan ini sudah selesai.': 'This order is already finished.',
  'Masukkan nama anda (2 hingga 30 huruf).': 'Enter your name (2 to 30 characters).',
  'PIN salah.': 'Wrong PIN.',
  'PIN admin salah.': 'Wrong admin PIN.',
  'Kata laluan salah.': 'Wrong password.',
  'Kata laluan / PIN admin salah.': 'Wrong admin password / PIN.',
  'Kod OTP atau kod pemulihan salah.': 'Wrong OTP or recovery code.',
  'Kata laluan baru mesti sekurang-kurangnya 8 aksara.': 'The new password must be at least 8 characters.',
  'Aplikasi authenticator belum disediakan. Log masuk dengan PIN admin dari config.env, atau minta pemilik server jalankan reset-admin.sh.': 'The authenticator app has not been set up. Log in with the admin PIN from config.env, or ask the server owner to run reset-admin.sh.',
  'Taip PADAM untuk sahkan.': 'Type PADAM to confirm.',
  'Staff tidak dijumpai.': 'Staff not found.',
  'Nama ini telah dinyahaktifkan oleh admin.': 'This name has been deactivated by the admin.',
  'Sila log masuk.': 'Please log in.',
  'Akses tidak dibenarkan.': 'Access denied.',
  'QR DuitNow belum dimuat naik.': 'The DuitNow QR has not been uploaded yet.',
  'Tidak dijumpai.': 'Not found.',
  'Sila imbas QR di panggung untuk membuat pesanan.': 'Please scan the QR code at the cinema to order.',
  'Telefon ini disekat sebentar kerana tiada orang di kerusi semasa penghantaran. Cuba lagi dalam beberapa minit.': 'This phone is briefly blocked because no one was at the seat when we delivered. Please try again in a few minutes.',
  'Anda sudah ada pesanan yang sedang diproses. Tunggu sehingga ia sampai.': 'You already have an order in progress. Please wait until it arrives.',
  'Tiada gambar.': 'No picture.',
  'Kod OTP salah. Pastikan jam telefon tepat dan cuba kod terbaru.': "Wrong OTP code. Make sure the phone's clock is correct and try the latest code.",
  'Sediakan aplikasi authenticator dahulu.': 'Set up the authenticator app first.',
  'Tiada fail.': 'No file.',
  'Fail terlalu besar.': 'File is too large.',
  'Permintaan tidak sah.': 'Invalid request.',
  'Sediakan aplikasi authenticator dahulu (tab Keselamatan) sebelum padam data.': 'Set up the authenticator app first (Security tab) before deleting data.',
  'Pilih gambar PNG, JPG atau WebP.': 'Choose a PNG, JPG or WebP picture.',
  'Pilih gambar PNG atau JPG.': 'Choose a PNG or JPG picture.',
  'Dewan tidak dijumpai.': 'Hall not found.',
  'Gambar tidak dijumpai.': 'Picture not found.',
  'Nama item wajib diisi.': 'Item name is required.',
  'Harga tidak sah.': 'Invalid price.',
  'Format Pilihan tidak sah. Contoh: Perisa: Caramel / Butter; Air: Coca-Cola / Sprite': 'Invalid choices format. Example: Perisa: Caramel / Butter; Air: Coca-Cola / Sprite',
  'Kod item hanya huruf dan nombor, cth. CB11.': 'Item code must be letters and numbers only, e.g. CB11.',
  'Ralat sistem. Sila cuba lagi.': 'System error. Please try again.',
  'Nama dewan wajib diisi.': 'Hall name is required.',
  'Tambah sekurang-kurangnya satu baris kerusi.': 'Add at least one seat row.',
  'Maksimum 40 baris.': 'Maximum 40 rows.',
  'Kod dewan hanya huruf dan nombor (maks 10), cth. C7.': 'Hall code must be letters and numbers only (max 10), e.g. C7.',
  'Ada pesanan aktif pada kerusi yang dibuang.': 'There are active orders on removed seats.',
  'Versi tidak dijumpai.': 'Version not found.',
  'Pilih sekurang-kurangnya satu kerusi.': 'Choose at least one seat.',
  'Tarikh tamat mesti pada masa hadapan.': 'The end time must be in the future.',
  'Sahkan PIN dan kod OTP dahulu untuk ubah pelan dewan.': 'Confirm the PIN and OTP code first to change hall layouts.',
  'Sediakan aplikasi authenticator dahulu (tab Keselamatan) sebelum ubah pelan dewan.': 'Set up the authenticator app first (Security tab) before changing hall layouts.',
};

const groupEn = (name) => {
  const m = /^perisa\s+(.+)$/i.exec(name);
  if (m) return `${m[1].toLowerCase()} flavour`;
  return name.replace(/^perisa\b/i, 'flavour').replace(/^air panas\b/i, 'hot drink').replace(/^roti\b/i, 'bun').replace(/^air\b/i, 'drink').toLowerCase();
};

const DYNAMIC = {
  seat_row: (p) => `Row ${p.row} does not exist in this hall.`,
  seat_off: (p) => `Seat ${p.seat} is temporarily closed (out of order). Please choose another seat.`,
  seat_number: (p) => `Seat ${p.seat} does not exist in this hall.`,
  sold_out: (p) => `${p.item} is sold out.`,
  option: (p) => `Please choose a ${groupEn(p.group)} for ${p.item}.`,
  group_max: (p) => `Maximum ${p.max} seats per order.`,
  duplicate_seat: (p) => `Seat ${p.seat} already has an order in progress.`,
  cancel_late: (p) => `The ${p.minutes}-minute window to cancel has passed.`,
  limit: (p) => `Too many wrong attempts. Try again in ${p.m} minutes.`,
  cash_limit: (p) => `Cash orders are limited to RM${p.limit}. Please choose DuitNow QR.`,
};

// Ralat bertulis dengan nilai di dalamnya (tiada code/params).
const PATTERNS = [
  [/^Kod (.+) sudah digunakan\.$/, (c) => `Code ${c} is already in use.`],
  [/^Kerusi (.+) tiada dalam dewan ini\.$/, (x) => `Seat ${x} does not exist in this hall.`],
  [/^Baris (\d+): nama baris mesti huruf, cth\. A atau AA\.$/, (n) => `Row ${n}: the row name must be letters, e.g. A or AA.`],
  [/^Baris (\w+) berganda\.$/, (r) => `Row ${r} is duplicated.`],
  [/^Baris (\w+): kerusi Dari dan Hingga mesti nombor 1–60, dan Hingga >= Dari\.$/, (r) => `Row ${r}: seat From and To must be numbers 1–60, and To >= From.`],
  [/^Baris (\w+): semua kerusi dibuang\. Padam baris itu sahaja\.$/, (r) => `Row ${r}: all seats are removed. Delete the row instead.`],
  [/^Maksimum (\d+) gambar promosi\. Padam satu dahulu\.$/, (n) => `Maximum ${n} promo pictures. Delete one first.`],
];

function translateError(body) {
  if (body.code && body.params && DYNAMIC[body.code]) return DYNAMIC[body.code](body.params);
  if (STATIC[body.error]) return STATIC[body.error];
  for (const [re, fn] of PATTERNS) { const m = re.exec(body.error || ''); if (m) return fn(...m.slice(1)); }
  return body.error;
}

module.exports = { translateError };
