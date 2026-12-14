// Panel admin dalam English. Teks sumber kekal BM dalam admin.html/admin.js; fail ini:
// 1. kamus BM -> EN khas admin (digabung ke SP_EN supaya SP.t juga boleh guna),
// 2. penterjemah DOM automatik (teks, placeholder, title, aria-label) termasuk kandungan
//    yang admin.js masukkan kemudian (MutationObserver), serta confirm()/prompt().
// Mesti dimuat selepas i18n.js dan SEBELUM common.js / admin.js.
(function () {
  const EN = {
    // ---------- kepala & navigasi ----------
    'Admin': 'Admin',
    'Panel Admin': 'Admin Panel',
    'Skrin staff': 'Staff screen',
    'Log keluar': 'Log out',
    'Bahagian admin': 'Admin sections',
    'Hari ini': 'Today',
    'Sejarah pesanan': 'Order history',
    'Import Excel': 'Import Excel',
    'Menu': 'Menu',
    'Promosi': 'Promotions',
    'Dewan & jadual': 'Halls & schedule',
    'Staff': 'Staff',
    'Tetapan': 'Settings',
    'Keselamatan': 'Security',
    'QR & DuitNow': 'QR & DuitNow',

    // ---------- laporan hari ini ----------
    'Laporan harian': 'Daily report',
    'Prestasi hari ini': "Today's performance",
    'Jualan, pesanan dan rating penonton. Pilih tarikh untuk lihat hari lain.': 'Sales, orders and customer ratings. Pick a date to see another day.',
    'Tarikh laporan': 'Report date',
    'Cetak laporan': 'Print report',
    'Jualan (selesai)': 'Sales (completed)',
    'Tunai': 'Cash',
    'Pesanan': 'Orders',
    'Selesai / batal': 'Completed / cancelled',
    'Sedang diproses': 'In progress',
    'Purata masa hantar': 'Avg. delivery time',
    'Trend jualan': 'Sales trend',
    'Jualan (RM)': 'Sales (RM)',
    'Ukuran': 'Measure',
    'Tempoh': 'Period',
    '7 hari': '7 days',
    '14 hari': '14 days',
    '30 hari': '30 days',
    '90 hari': '90 days',
    'Purata sehari': 'Daily average',
    'Hari terbaik': 'Best day',
    'tiada data dahulu': 'no earlier data',
    'Tiada jualan dalam tempoh ini.': 'No sales in this period.',
    'Graf trend jualan harian': 'Daily sales trend chart',
    'Lihat jadual': 'View table',
    'Tarikh': 'Date',
    'Pesanan selesai': 'Completed orders',
    'Batal': 'Cancel',
    'Jualan': 'Sales',
    'Tunai dikutip setiap staff': 'Cash collected per staff',
    'Tiada kutipan tunai.': 'No cash collected.',
    'Item paling laris': 'Best-selling items',
    'Top': 'Top',
    'Item': 'Item',
    'Kuantiti': 'Qty',
    'Tiada jualan.': 'No sales.',
    '⭐ Rating penonton': '⭐ Customer ratings',
    'Belum ada rating untuk tarikh ini.': 'No ratings for this date yet.',
    'Ikut runner': 'By runner',
    'Runner': 'Runner',
    'Rating': 'Rating',
    'Purata': 'Average',
    'Komen terkini': 'Latest comments',
    'Tiada komen.': 'No comments.',

    // laporan cetak
    'Laporan Jualan Harian': 'Daily Sales Report',
    'Jumlah jualan': 'Total sales',
    'Item dijual': 'Items sold',
    'Ringkasan bayaran': 'Payment summary',
    'Kaedah': 'Method',
    'Jumlah': 'Total',
    'Status pesanan': 'Order status',
    'Jumlah pesanan diterima': 'Total orders received',
    'Selesai (dihantar dan dibayar)': 'Completed (delivered and paid)',
    'Dibatalkan': 'Cancelled',
    'Belum selesai semasa dicetak': 'Not completed when printed',
    'Tandatangan': 'Signature',
    'Jumlah tunai': 'Total cash',
    'Tunai sebenar dalam laci': 'Actual cash in drawer',
    'Beza (lebih / kurang)': 'Difference (over / short)',
    'Jualan mengikut item': 'Sales by item',
    'Pesanan dibatalkan': 'Cancelled orders',
    'Sebab': 'Reason',
    'Nilai': 'Value',
    'Disediakan oleh (nama & tandatangan)': 'Prepared by (name & signature)',
    'Disemak oleh (pengurus)': 'Checked by (manager)',

    // ---------- sejarah ----------
    'Laporan & aduan': 'Reports & complaints',
    'Cari pesanan lama untuk semak aduan: masa pesan, kerusi, item, bayaran, siapa hantar dan siapa batal. Tekan satu baris untuk lihat butiran penuh.': 'Find past orders to check complaints: order time, seat, items, payment, who delivered and who cancelled. Tap a row for full details.',
    'Dari': 'From',
    'Hingga': 'To',
    'No. pesanan, kerusi atau nama': 'Order no., seat or name',
    'cth. A012, E17 atau nama': 'e.g. A012, E17 or name',
    'Dewan': 'Hall',
    'Semua': 'All',
    'Status': 'Status',
    'Sampai': 'Delivered',
    'Bayaran': 'Payment',
    'Cari': 'Search',
    'Muat turun CSV': 'Download CSV',
    'Keputusan': 'Results',
    'Masa': 'Time',
    'No.': 'No.',
    'Dewan, kerusi': 'Hall, seat',
    'Memuatkan…': 'Loading…',
    'Tiada pesanan untuk carian ini.': 'No orders match this search.',
    'Kerusi ditukar': 'Seat changed',
    'Baru': 'New',
    'Sedang sedia': 'Preparing',
    'Siap': 'Ready',
    'Dalam perjalanan': 'On the way',
    'Garis masa': 'Timeline',
    'Dipesan': 'Ordered',
    'Mula sedia': 'Started preparing',
    'Dibawa': 'Picked up',
    'kerusi': 'seat',
    'Nama penonton:': 'Customer name:',
    'dibayar (QR)': 'paid (QR)',
    'dibayar (tunai)': 'paid (cash)',
    'belum dibayar': 'not paid',
    'Nota penonton:': 'Customer note:',
    'Filem:': 'Film:',
    'oleh {n}': 'by {n}',
    'bayaran dikutip oleh {n}': 'payment collected by {n}',
    'oleh penonton sendiri': 'by the customer',
    'Tukar dewan/kerusi oleh penonton ({n}×):': 'Hall/seat changes by the customer ({n}×):',
    'Masa tambahan diberi:': 'Extra time given:',
    'terakhir {t}': 'last {t}',
    'Sebab batal:': 'Cancel reason:',
    'Jumlah masa dari pesan hingga sampai: {n} min': 'Total time from order to delivery: {n} min',
    'Telefon penonton: {d} (pesanan dari telefon sama berkongsi kod ini)': 'Customer phone: {d} (orders from the same phone share this code)',

    // ---------- import ----------
    'Persediaan': 'Setup',
    'Import template Excel': 'Import Excel template',
    'Kemas kini dewan, kerusi, menu, staff dan jadual tayangan sekali gus daripada satu fail.': 'Update halls, seats, menu, staff and showtimes at once from a single file.',
    'Muat turun template': 'Download template',
    'Fail Excel dengan semua tab yang diperlukan.': 'Excel file with all the required tabs.',
    'Isi atau kemas kini': 'Fill in or update',
    'Dewan, menu dan staff dikemas kini ikut kod/nama; susun atur kerusi diganti untuk dewan dalam fail; jadual tayangan ditambah atau dikemas kini.': 'Halls, menu and staff are updated by code/name; seat layouts are replaced for halls in the file; showtimes are added or updated.',
    'Upload di sebelah': 'Upload on the right',
    'Keputusan dan baris bermasalah dipapar di bawah.': 'Results and problem rows are shown below.',
    'Pilih fail .xlsx': 'Choose an .xlsx file',
    'atau seret fail ke sini': 'or drag the file here',
    'Mengimport…': 'Importing…',

    // ---------- menu ----------
    'Katalog': 'Catalogue',
    '+ Tambah item': '+ Add item',
    'Import Excel akan menimpa nama, harga dan pilihan item yang ada dalam fail, tetapi gambar tidak berubah.': 'An Excel import overwrites the name, price and options of items in the file, but pictures are kept.',
    'Gambar': 'Picture',
    'Kategori': 'Category',
    'Harga': 'Price',
    'Tersedia': 'Available',
    'Add-on': 'Add-on',
    'Sunting': 'Edit',
    // ---------- editor pelan dewan ----------
    'Kerusi rosak / ditutup': 'Out-of-order seats',
    'Kerusi (ketik pada pelan, atau taip cth. F5, F6)': 'Seats (tap on the layout, or type e.g. F5, F6)',
    '2 jam': '2 hours',
    '1 hari': '1 day',
    '3 hari': '3 days',
    'Pilih tarikh & masa': 'Pick date & time',
    'Sehingga dibuka semula': 'Until reopened',
    'Rosak': 'Broken',
    'Dibuka semula pada': 'Reopens at',
    'Tutup kerusi': 'Close seats',
    'Dipilih': 'Selected',
    'Rosak / ditutup': 'Out of order',
    'Dibuka semula': 'Reopens',
    'Oleh': 'By',
    'Buka semula': 'Reopen',
    '{n} minit lagi': '{n} min left',
    '{n} jam lagi': '{n} h left',
    '{n} hari lagi': '{n} days left',
    'Tiada kerusi ditutup. Semua kerusi boleh dipesan.': 'No seats closed. All seats can be ordered.',
    'Kerusi {seat} dibuka semula.': 'Seat {seat} reopened.',
    'Ketik kerusi pada pelan atau taip nombor kerusi.': 'Tap seats on the layout or type the seat numbers.',
    'Pilih tarikh dan masa.': 'Pick a date and time.',
    '{n} kerusi ditutup.': '{n} seats closed.',
    'Kerusi {seat} ditutup.': 'Seat {seat} closed.',
    'Pelan dewan': 'Hall layout',
    'Sahkan untuk ubah pelan dewan': 'Confirm to change hall layouts',
    'Ubah susun atur kerusi memerlukan kata laluan/PIN admin dan kod OTP dari telefon pemilik. Kunci terbuka 10 minit dan dikunci semula bila editor ditutup.': "Changing seat layouts needs the admin password/PIN and an OTP code from the owner's phone. It stays unlocked for 10 minutes and locks again when the editor is closed.",
    'Buka kunci': 'Unlock',
    'Boleh pesan lagi selepas pesanan pertama': 'Can order again after the first order',
    'Minit. Elak pesanan palsu: selepas tempoh ini penonton perlu imbas QR semula untuk pesan lagi atau tambah item. Sejarah pesanan masih boleh dilihat. 0 = tiada had.': 'Minutes. Stops fake orders: after this time the customer must scan the QR again to order more or add items. Order history can still be viewed. 0 = no limit.',
    '🏦 Padanan bayaran': '🏦 Payment matching',
    '⬇ Muat turun CSV': '⬇ Download CSV',
    'Belum disemak': 'Not checked',
    'Cara bayar': 'Payment',
    'Dikutip oleh': 'Collected by',
    'Sepadan': 'Matched',
    'Online': 'Online',
    '{n} bayaran': '{n} payments',
    '1 bayaran': '1 payment',
    '1 pesanan dibayar dengan cara berbeza daripada pilihan penonton (ditanda ⇄). Semak dengan staff yang kutip.': '1 order was paid differently from what the customer chose (marked ⇄). Check with the staff who collected.',
    'Semua disemak': 'All checked',
    'Disemak {a}/{b}': 'Checked {a}/{b}',
    'Tanda semua sepadan': 'Mark all matched',
    'Tiada bayaran diterima pada tarikh ini.': 'No payments received on this date.',
    '{n} pesanan dibayar dengan cara berbeza daripada pilihan penonton (ditanda ⇄). Semak dengan staff yang kutip.': '{n} orders were paid differently from what the customer chose (marked ⇄). Check with the staff who collected.',
    'Penonton pilih {m}': 'Customer chose {m}',
    'Semua sudah disemak.': 'Everything is checked.',
    'Tiada bayaran.': 'No payments.',
    'Tanda {n} bayaran {m} ({amt}) sebagai sepadan? Pastikan jumlah sama dengan penyata bank / laci.': 'Mark {n} {m} payments ({amt}) as matched? Make sure the total equals the bank statement / cash drawer.',
    'Sahkan identiti admin': 'Confirm admin identity',
    'Ubah pelan dewan, tutup kerusi rosak dan tambah/sunting staff & PIN memerlukan kata laluan/PIN admin dan kod OTP dari telefon pemilik. Sekali buka kunci untuk semua bahagian ini; terkunci semula selepas 10 minit tanpa digunakan.': "Editing hall layouts, closing broken seats and adding/editing staff & PINs need the admin password/PIN and an OTP code from the owner's phone. One unlock covers all of these; it locks again after 10 minutes without use.",
    'Mod admin terbuka': 'Admin mode unlocked',
    'Kunci sekarang': 'Lock now',
    'Perlu sahkan PIN dan kod OTP admin.': 'Admin PIN and OTP code required.',
    'Dikunci. PIN dan OTP diperlukan semula.': 'Locked. PIN and OTP are needed again.',
    '+ Tambah dewan': '+ Add hall',
    'Sunting pelan': 'Edit layout',
    'Pelan': 'Layout',
    'Belum ada dewan. Tekan "Tambah dewan" atau import template Excel.': 'No halls yet. Tap "Add hall" or import the Excel template.',
    'Sunting pelan dewan': 'Edit hall layout',
    'Nama dewan': 'Hall name',
    'Pintu masuk': 'Entrance',
    'Kiri': 'Left',
    'Kanan': 'Right',
    'Kiri & Kanan': 'Left & Right',
    'Jenis': 'Type',
    '2D / Deluxe': '2D / Deluxe',
    'Nota': 'Note',
    'cth. Pintu kiri di belah kerusi 1': 'e.g. Left door is beside seat 1',
    'Baris kerusi': 'Seat rows',
    'Baris paling atas = paling dekat skrin': 'Top row = closest to the screen',
    '+ Tambah baris': '+ Add row',
    '+ 5 baris': '+ 5 rows',
    'Lorong': 'Aisles',
    'Versi lama': 'Older versions',
    'Ketik kerusi untuk buang atau kembalikan (contohnya tiang atau ruang kosong). Ketik celah di jalur atas untuk letak atau buang lorong.': 'Tap a seat to remove or restore it (e.g. a pillar or empty space). Tap a gap in the top strip to add or remove an aisle.',
    'Pratonton pelan dewan': 'Hall layout preview',
    'Dibuang': 'Removed',
    'Simpan pelan': 'Save layout',
    'Kerusi dari': 'Seat from',
    'Kerusi hingga': 'Seat to',
    'Jenis kerusi': 'Seat type',
    'Biasa': 'Standard',
    'Padam baris': 'Delete row',
    'Belum ada baris. Tekan "Tambah baris".': 'No rows yet. Tap "Add row".',
    'Tambah baris untuk lihat pelan': 'Add rows to see the layout',
    'SKRIN': 'SCREEN',
    'Pintu kiri': 'Left door',
    'Pintu kanan': 'Right door',
    'Maksimum 6 lorong.': 'Maximum 6 aisles.',
    'Sekurang-kurangnya satu kerusi dalam baris. Padam baris jika tidak perlu.': 'A row needs at least one seat. Delete the row if it is not needed.',
    'Selepas kerusi {list}{auto}': 'After seat {list}{auto}',
    ' (auto ikut baris depan)': ' (auto from the front row)',
    'Tiada lorong': 'No aisles',
    '{r} baris · {n} kerusi': '{r} rows · {n} seats',
    'Pulihkan': 'Restore',
    'Pulihkan versi ini? Pelan semasa akan disimpan sebagai versi lama.': 'Restore this version? The current layout will be kept as an older version.',
    'Versi lama dipulihkan.': 'Older version restored.',
    'Ada pesanan aktif pada kerusi yang dibuang: {list}. Simpan juga? Crew perlu semak pesanan itu.': 'There are active orders on removed seats: {list}. Save anyway? Crew should check those orders.',
    'Pelan: {name}': 'Layout: {name}',
    'Tambah dewan baru': 'Add new hall',
    'Buang perubahan yang belum disimpan?': 'Discard unsaved changes?',
    'Isi kod dewan, cth. C7.': 'Enter a hall code, e.g. C7.',
    'Semak baris {r}: nama mesti huruf dan kerusi Hingga >= Dari (maks 60).': 'Check row {r}: the name must be letters and seat To >= From (max 60).',
    'Baris {r} berganda.': 'Row {r} is duplicated.',
    'Pelan {name} disimpan.': '{name} layout saved.',
    'Dicadangkan di halaman tambahan sebelum sahkan': 'Suggested on the extras page before confirming',
    'Belum ada menu. Tekan "Tambah item" atau import template Excel.': 'No menu yet. Tap "Add item" or import the Excel template.',

    // penyunting item
    'Sunting item': 'Edit item',
    'Tambah item baru': 'Add new item',
    'Ilustrasi': 'Illustration',
    'Gambar sebenar': 'Real photo',
    'Makanan 1': 'Food 1',
    'Makanan 2': 'Food 2',
    'Air 1': 'Drink 1',
    'Air 2': 'Drink 2',
    'Tiada': 'None',
    'Auto': 'Auto',
    'Popcorn classic': 'Classic popcorn',
    'Popcorn caramel': 'Caramel popcorn',
    'Popcorn butter': 'Butter popcorn',
    'Chips (paket)': 'Chips (packet)',
    'Nachos + dip': 'Nachos + dip',
    'Mandu / dumpling': 'Mandu / dumpling',
    'Mandu pedas': 'Spicy mandu',
    'Sosej mini': 'Mini sausages',
    'Nugget': 'Nuggets',
    'Tofu / cucuk': 'Tofu / skewers',
    'Hot dog': 'Hot dog',
    'Pizza': 'Pizza',
    'Kentang goreng': 'Fries',
    'Roti / bun': 'Bread / bun',
    'Cawan merah': 'Red cup',
    'Cawan biru': 'Blue cup',
    'Cawan hijau': 'Green cup',
    'Kopi / panas': 'Coffee / hot',
    'Botol mineral': 'Mineral bottle',
    'Warna latar': 'Background colour',
    'kuning': 'yellow',
    'oren': 'orange',
    'merah': 'red',
    'pic': 'peach',
    'hijau': 'green',
    'biru': 'blue',
    'coklat': 'brown',
    'ungu': 'purple',
    'Kembali ke auto (ikut nama item)': 'Back to auto (from item name)',
    'Ambil gambar makanan dengan telefon: latar kosong, cahaya terang, dari sudut atas sedikit. Saiz apa pun boleh: gambar diselaraskan sendiri jadi segi empat sama saiz (tepi kosong dibuang, gambar tinggi/lebar dipapar penuh dengan latar kabur).': 'Take the food photo with a phone: plain background, bright light, slightly from above. Any size works: pictures are auto-fitted to the same square size (empty edges trimmed, tall/wide pictures shown in full on a blurred background).',
    'Pilih / ambil gambar': 'Choose / take photo',
    'Tukar gambar': 'Change photo',
    'Nama item': 'Item name',
    'Harga (RM)': 'Price (RM)',
    'Saiz': 'Size',
    'cth. Besar': 'e.g. Large',
    'Penerangan (tulis "Best seller" atau "New" untuk lencana)': 'Description (write "Best seller" or "New" for a badge)',
    'Alahan': 'Allergens',
    'cth. susu, kacang': 'e.g. milk, nuts',
    'Pilihan penonton (cth. perisa, air, roti). Penonton wajib pilih satu dari setiap kumpulan.': 'Customer choices (e.g. flavour, drink, bun). Customers must pick one from each group.',
    'Tiada pilihan. Penonton terus tambah ke troli.': 'No choices. Customers add straight to the cart.',
    '+ Kumpulan baru': '+ New group',
    '+ Perisa popcorn': '+ Popcorn flavour',
    '+ Air': '+ Drink',
    '+ Air panas': '+ Hot drink',
    '+ Roti': '+ Bun',
    'Mod teks (lanjutan)': 'Text mode (advanced)',
    'Nama kumpulan, cth. Roti': 'Group name, e.g. Bun',
    'Nama kumpulan': 'Group name',
    'Naik': 'Move up',
    'Turun': 'Move down',
    'Buang kumpulan': 'Remove group',
    'Tambah pilihan…': 'Add choice…',
    'Tambah': 'Add',
    'Tersedia (papar kepada penonton)': 'Available (show to customers)',
    'Padam item': 'Delete item',
    'Simpan': 'Save',
    'Padam': 'Delete',
    'Pilih gambar dahulu, atau tukar ke Ilustrasi.': 'Choose a photo first, or switch to Illustration.',
    'Item dikemas kini.': 'Item updated.',
    'Item ditambah.': 'Item added.',
    'Item dipadam.': 'Item deleted.',
    'Gambar tidak dapat dibaca. Cuba JPG atau PNG.': 'Picture could not be read. Try JPG or PNG.',

    // ---------- promosi ----------
    'Halaman penonton': 'Customer page',
    'Slaid yang bergerak sendiri di atas halaman pesanan. Tambah gambar promosi, susun, sorok atau padam. Perubahan terus dipapar kepada penonton.': 'Auto-scrolling slides at the top of the order page. Add promo pictures, reorder, hide or delete them. Changes show to customers right away.',
    'Tambah gambar': 'Add pictures',
    'Saiz apa pun boleh: setiap gambar diselaraskan sendiri ke': 'Any size works: every picture is auto-fitted to',
    ', saiz slaid penonton. Poster tegak atau segi empat dipapar penuh di tengah dengan latar kabur, tiada yang terpotong. Maksimum': ', the customer slide size. Portrait or square posters are shown in full in the centre on a blurred background, nothing is cut off. Maximum',
    'gambar.': 'pictures.',
    'Selaraskan semua ke 16:9': 'Fit all to 16:9',
    'Gambar promosi': 'Promo pictures',
    'Ikut susunan': 'In order',
    'Slaid automatik': 'Automatic slides',
    'Menu paling laris': 'Best-selling menu',
    'Gambar dan harga item paling laris, diambil sendiri dari menu.': 'Pictures and prices of the best sellers, taken from the menu automatically.',
    'Slaid "Pesan dari kerusi anda"': '"Order from your seat" slide',
    'Slaid info dengan cara bayar. Teks boleh diubah di bawah (kosong = teks asal).': 'Info slide with payment methods. Text can be changed below (empty = default text).',
    'Tajuk (BM)': 'Title (Malay)',
    'Keterangan (BM)': 'Subtitle (Malay)',
    'Tajuk (English)': 'Title (English)',
    'Keterangan (English)': 'Subtitle (English)',
    'Simpan teks': 'Save text',
    'Papar kepada penonton': 'Show to customers',
    'Dipapar': 'Shown',
    'Disorok': 'Hidden',
    'Tiada gambar promosi.': 'No promo pictures.',
    'Tekan "Tambah gambar" untuk muat naik poster atau gambar combo.': 'Tap "Add pictures" to upload posters or combo pictures.',
    'Gambar ditambah.': 'Picture added.',
    'Gambar dipadam.': 'Picture deleted.',
    'Teks promosi disimpan.': 'Promo text saved.',
    'Gagal selaraskan satu gambar.': 'Could not fit one picture.',

    // ---------- dewan & staff ----------
    'Operasi': 'Operations',
    'Matikan "Aktif" untuk tutup pesanan bagi dewan itu.': 'Turn off "Active" to close ordering for that hall.',
    'Kod': 'Code',
    'Nama': 'Name',
    'Pintu': 'Door',
    'Baris': 'Rows',
    'Kerusi': 'Seats',
    'Aktif': 'Active',
    'Tiada susun atur': 'No layout',
    'Belum ada dewan. Import template Excel.': 'No halls yet. Import the Excel template.',
    'Jadual tayangan': 'Showtimes',
    '(hari ini dan akan datang)': '(today and upcoming)',
    'Filem': 'Film',
    'Mula': 'Start',
    'Tamat': 'End',
    'Terima order sekarang': 'Taking orders now',
    'Ya': 'Yes',
    'Tidak': 'No',
    'Tiada jadual akan datang. Import tab Jadual_Tayangan.': 'No upcoming showtimes. Import the Jadual_Tayangan tab.',
    'Pasukan': 'Team',
    '+ Tambah staff': '+ Add staff',
    'Tambah staff': 'Add staff',
    'Sunting staff': 'Edit staff',
    '🗑 Padam staff': '🗑 Delete staff',
    'Padam {name} daripada senarai staff? Nama ini tidak boleh log masuk lagi. Sejarah pesanan lama masih disimpan.': 'Delete {name} from the staff list? This name can no longer log in. Old order history is kept.',
    '{name} dipadam.': '{name} deleted.',
    'PIN sendiri': 'Own PIN',
    'PIN bersama': 'Shared PIN',
    'Benarkan nama baru log masuk sendiri': 'Let new names sign themselves in',
    'Hidup: sesiapa yang tahu PIN staff bersama boleh taip nama baru dan akaun dicipta sendiri. Mati: hanya staff yang admin tambah boleh log masuk.': 'On: anyone who knows the shared staff PIN can type a new name and an account is created. Off: only staff added by the admin can log in.',
    'Nama (dipaparkan kepada penonton dan dalam laporan)': 'Name (shown to customers and in reports)',
    'PIN (4 hingga 8 nombor, unik untuk setiap staff)': 'PIN (4 to 8 digits, unique for each staff member)',
    'PIN baru (biarkan kosong jika tidak tukar)': 'New PIN (leave empty to keep the current one)',
    'Buang PIN sendiri (guna semula PIN staff bersama)': 'Remove own PIN (use the shared staff PIN again)',
    'Telefon (pilihan)': 'Phone (optional)',
    'Syif (pilihan)': 'Shift (optional)',
    'Pagi / Malam': 'Morning / Night',
    'Staff ditambah. Beritahu PIN kepada staff itu.': 'Staff added. Tell them their PIN.',
    'Disimpan. PIN baru berkuat kuasa; sesi lama staff ini tamat.': 'Saved. The new PIN is in effect; this staff member\'s old session has ended.',
    'Disimpan.': 'Saved.',
    'Staff tidak perlu didaftar. Mereka pilih Staff, taip nama sendiri dan PIN staff semasa log masuk, dan nama itu akan muncul di sini. Matikan "Aktif" untuk menyekat sesuatu nama.': 'Staff don\'t need to be registered. They choose Staff, type their own name and the staff PIN when logging in, and the name appears here. Turn off "Active" to block a name.',
    'Peranan': 'Role',
    'Telefon': 'Phone',
    'Syif': 'Shift',
    'Dapur': 'Kitchen',
    'Belum ada staff.': 'No staff yet.',

    // ---------- tetapan ----------
    'Konfigurasi': 'Configuration',
    'Umum': 'General',
    'Nama panggung dan waktu operasi': 'Cinema name and opening hours',
    'Nama panggung': 'Cinema name',
    'cth. TGV TAIPING': 'e.g. TGV TAIPING',
    'Dipapar kepada penonton dan pada poster.': 'Shown to customers and on the poster.',
    'Guna jadual tayangan': 'Use showtimes',
    'Tidak (ikut waktu operasi)': 'No (use opening hours)',
    'Ya (ikut jadual diimport)': 'Yes (use imported schedule)',
    'Tanpa jadual, semua dewan aktif dibuka dalam waktu operasi.': 'Without a schedule, all active halls are open during opening hours.',
    'Waktu buka pesanan': 'Ordering opens',
    'Untuk mod tanpa jadual.': 'For mode without a schedule.',
    'Waktu tutup pesanan': 'Ordering closes',
    'Masa pesanan': 'Ordering time',
    'Bila penonton boleh mula dan berhenti pesan': 'When customers can start and stop ordering',
    'Dewan muncul sebelum tayangan mula': 'Hall appears before the show starts',
    'Minit.': 'Minutes.',
    'Tutup order sebelum tayangan tamat': 'Close orders before the show ends',
    'Boleh pesan selepas imbas QR': 'Can order after scanning QR',
    'Minit, minimum 30, 0 = tiada had. Dilanjutkan selagi penonton aktif.': 'Minutes, minimum 30, 0 = no limit. Extended while the customer is active.',
    'Penonton boleh batal sendiri dalam': 'Customers can cancel themselves within',
    'Minit selepas pesan, sebelum candy bar mula sedia. 0 = tidak.': 'Minutes after ordering, before the candy bar starts preparing. 0 = off.',
    'Peraturan pesanan penonton': 'Customer order rules',
    'Had untuk elak pesanan palsu atau berlebihan': 'Limits to prevent fake or excessive orders',
    'Had nilai pesanan tunai': 'Cash order value limit',
    'RM. 0 = tiada had.': 'RM. 0 = no limit.',
    'Had pesanan aktif setiap telefon': 'Active orders per phone',
    '0 = tiada had.': '0 = no limit.',
    'Kerusi & dewan': 'Seats & halls',
    'Kumpulan, tukar kerusi dan sekatan': 'Groups, seat changes and blocks',
    'Satu pesanan aktif setiap kerusi': 'One active order per seat',
    'Maksimum kerusi dalam satu pesanan': 'Max seats in one order',
    'Penonton datang ramai pilih Dari–Hingga. 1 = satu kerusi sahaja.': 'Groups pick From–To. 1 = single seat only.',
    'Penonton boleh tukar dewan/kerusi sendiri': 'Customers can change hall/seat themselves',
    'Berapa kali sebelum pesanan sampai. 0 = tidak. Candy bar dapat alarm kuat.': 'How many times before the order arrives. 0 = off. The candy bar gets a loud alarm.',
    'Sekat kerusi dan telefon selepas "tiada orang"': 'Block seat and phone after "no one there"',
    'Minit. 0 = tidak.': 'Minutes. 0 = off.',
    'Penghantaran & prestasi': 'Delivery & performance',
    'Kapasiti dapur dan sasaran masa': 'Kitchen capacity and time target',
    'Had pesanan serentak di dapur': 'Max orders in the kitchen at once',
    'Sasaran masa hantar': 'Delivery time target',
    'Minit. Digunakan untuk bar masa dan anggaran sampai.': 'Minutes. Used for the time bar and arrival estimate.',
    'Amaran & bunyi staff': 'Staff alerts & sounds',
    'Siren, amaran dan suara di skrin staff': 'Siren, alerts and voice on the staff screen',
    'Butang "panggil candy bar" untuk penonton': '"Call the candy bar" button for customers',
    'Muncul bila pesanan belum dimula selepas N minit. 0 = tiada butang. Staff dengar siren sehingga tekan terima.': 'Appears when an order has not started after N minutes. 0 = no button. Staff hear a siren until they accept.',
    'Bunyi amaran bila pesanan belum dimula': 'Alert sound when an order has not started',
    'Selepas N minit. 0 = tidak.': 'After N minutes. 0 = off.',
    'Amaran "pesanan besar"': '"Large order" alert',
    'Bila jumlah item sekurang-kurangnya N. 0 = tidak.': 'When the item count is at least N. 0 = off.',
    'Suara di skrin staff': 'Voice on the staff screen',
    'Sebut pesanan baru selepas loceng.': 'Announce new orders after the bell.',
    'Semak semula sebelum simpan.': 'Double-check before saving.',
    'Simpan tetapan': 'Save settings',
    'Tetapan disimpan.': 'Settings saved.',
    '💾 Backup data': '💾 Data backup',
    'Server simpan backup automatik setiap jam (14 hari terakhir). Muat turun salinan dan simpan di tempat lain sekali seminggu.': 'The server makes an automatic backup every hour (last 14 days). Download a copy and keep it elsewhere once a week.',
    'Muat turun backup sekarang': 'Download backup now',
    '🗑️ Padam data test': '🗑️ Delete test data',
    'Tidak dipadam: menu, gambar, dewan, susun atur kerusi, staff, tetapan dan QR. Backup penuh disimpan dahulu secara automatik.': 'Not deleted: menu, pictures, halls, seat layouts, staff, settings and QR. A full backup is saved automatically first.',
    'Kata laluan / PIN admin': 'Admin password / PIN',
    'Padam semua data test': 'Delete all test data',
    'Kod OTP dari authenticator (atau kod pemulihan)': 'OTP code from the authenticator (or a recovery code)',
    'Data test dipadam. Pesanan seterusnya: A001': 'Test data deleted. Next order: A001',

    // ---------- keselamatan ----------
    'Akaun admin': 'Admin account',
    'Kata laluan': 'Password',
    'Authenticator (OTP)': 'Authenticator (OTP)',
    'Kod pemulihan': 'Recovery codes',
    'Ditetapkan': 'Set',
    'Masih guna PIN config.env': 'Still using config.env PIN',
    'Belum disediakan': 'Not set up',
    'Belum': 'Not yet',
    '📱 Aplikasi authenticator': '📱 Authenticator app',
    'Kata laluan / PIN admin semasa': 'Current admin password / PIN',
    'Kod OTP dari telefon lama (atau kod pemulihan)': 'OTP code from the old phone (or a recovery code)',
    'Sediakan authenticator': 'Set up authenticator',
    'Tukar ke telefon baru': 'Move to a new phone',
    'Masukkan kod 6 digit yang dipapar untuk sahkan.': 'Enter the 6-digit code shown to confirm.',
    'Kunci': 'Key',
    'Kod 6 digit': '6-digit code',
    'Sahkan': 'Confirm',
    'Salin semua': 'Copy all',
    'Cetak': 'Print',
    'Saya dah simpan': "I've saved them",
    '🔑 Tukar kata laluan admin': '🔑 Change admin password',
    'Sediakan aplikasi authenticator di atas dahulu. Selepas itu kata laluan hanya boleh ditukar dengan kod OTP dari telefon pemilik.': "Set up the authenticator app above first. After that the password can only be changed with an OTP code from the owner's phone.",
    'Kata laluan / PIN semasa': 'Current password / PIN',
    'Kata laluan baru': 'New password',
    'Sekurang-kurangnya 8 aksara. Campur huruf dan nombor.': 'At least 8 characters. Mix letters and numbers.',
    'Ulang kata laluan baru': 'Repeat new password',
    'Kod OTP (atau kod pemulihan)': 'OTP code (or recovery code)',
    'Tukar kata laluan': 'Change password',
    'Selepas ditukar, semua peranti lain yang log masuk sebagai admin akan dilog keluar. PIN admin dalam config.env tidak lagi diterima.': 'After the change, every other device logged in as admin is logged out. The admin PIN in config.env is no longer accepted.',
    '🧾 Kod pemulihan': '🧾 Recovery codes',
    'Kod sekali guna untuk log masuk semula jika telefon authenticator hilang. Jana set baru jika kod lama hampir habis atau mungkin dilihat orang lain (set lama terus tidak sah).': 'One-time codes to log back in if the authenticator phone is lost. Generate a new set if the old codes are nearly used up or may have been seen by others (the old set stops working).',
    'Kod OTP': 'OTP code',
    'Jana kod baru': 'Generate new codes',
    '❓ Lupa kata laluan': '❓ Forgot password',
    'Authenticator aktif ✔': 'Authenticator active ✔',
    'Kata laluan admin ditukar ✔': 'Admin password changed ✔',
    'Kata laluan baru tidak sama.': 'New passwords do not match.',
    'Kod pemulihan disalin': 'Recovery codes copied',
    'Tidak dapat salin. Tulis secara manual.': 'Could not copy. Write them down manually.',
    'Kod pemulihan admin': 'Admin recovery codes',
    'JustScan: kod pemulihan admin': 'JustScan: admin recovery codes',
    'Setiap kod boleh diguna sekali.': 'Each code can be used once.',

    // ---------- QR & DuitNow ----------
    'Pembayaran & akses': 'Payment & access',
    'QR pesanan untuk penonton, perlindungan pesanan palsu dan QR bayaran pilihan.': 'Order QR for customers, fake-order protection and an optional payment QR.',
    'QR untuk penonton': 'QR for customers',
    'QR pesanan': 'Order QR',
    'Satu QR untuk semua dewan. Cetak dan tampal di pintu dewan, lobi dan kaunter.': 'One QR for all halls. Print it and put it up at hall doors, the lobby and the counter.',
    'Buka poster untuk dicetak': 'Open poster to print',
    'Elak pesanan palsu': 'Prevent fake orders',
    'QR ada kod rahsia. Penonton hanya boleh pesan untuk tempoh tertentu selepas imbas QR (tetapan "Boleh pesan selepas imbas QR"). Taip alamat sahaja atau buka semula dari rumah selepas tamat tempoh tidak boleh pesan.': 'The QR has a secret code. Customers can only order for a set time after scanning it (setting "Can order after scanning QR"). Typing the address or reopening it from home after that time won\'t allow ordering.',
    'Tukar kod QR': 'Change QR code',
    '(pilihan)': '(optional)',
    'Tidak wajib. Biasanya penonton imbas QR DuitNow staff sendiri (stand QR atau app bank), kemudian staff tekan "Bayaran QR diterima", sama seperti tunai. Muat naik gambar di sini hanya jika mahu staff tunjuk satu QR yang sama pada telefon.': 'Not required. Usually customers scan the staff\'s own DuitNow QR (QR stand or bank app), then staff tap "QR payment received", just like cash. Only upload a picture here if you want staff to show the same QR on their phone.',
    '⬆️ Muat naik gambar QR': '⬆️ Upload QR picture',
    'Sudah dimuat naik': 'Uploaded',
    'Tiada, staff guna QR sendiri': 'None, staff use their own QR',
    'Kod QR ditukar. Cetak semula poster.': 'QR code changed. Reprint the posters.',
    'QR DuitNow dimuat naik.': 'DuitNow QR uploaded.',
    'Switch to English': 'Switch to English',

    // ---------- confirm / prompt ----------
    'Padam gambar promosi ini? Penonton tidak akan nampak lagi.': 'Delete this promo picture? Customers will no longer see it.',
    'Padam item ini terus dari menu? Pesanan lama tidak terjejas. Untuk sorok sementara, guna suis Tersedia.': 'Delete this item from the menu for good? Past orders are not affected. To hide it for now, use the Available switch.',
    'Tukar kod QR? Semua poster dan kad QR yang sudah dicetak akan berhenti berfungsi dan perlu dicetak semula.': 'Change the QR code? All printed posters and QR cards will stop working and must be reprinted.',
    'Padam SEMUA pesanan dan laporan? Tindakan ini tidak boleh dibatalkan (backup akan disimpan).': 'Delete ALL orders and reports? This cannot be undone (a backup will be saved).',
    'Pasti kod pemulihan sudah disimpan? Ia tidak akan dipapar lagi.': 'Sure the recovery codes are saved? They will not be shown again.',
    'Jana set kod pemulihan baru? Kod lama tidak sah lagi.': 'Generate a new set of recovery codes? The old codes will stop working.',
    'Nama kumpulan pilihan (cth. Roti, Sos, Saiz):': 'Choice group name (e.g. Bun, Sauce, Size):',
  };

  // Perenggan bercampur tag (<b>, <code>): dipadan ikut innerHTML (ruang dinormalkan).
  const HTML = {
    'Semak setiap bayaran DuitNow dengan penyata bank (rujukan = nombor pesanan, cth. A012) dan tunai dengan laci. Tanda <b>Sepadan</b> bila sudah disemak. Bayaran yang belum ditanda perlu disiasat.': 'Check each DuitNow payment against the bank statement (reference = order number, e.g. A012) and cash against the drawer. Tick <b>Matched</b> once checked. Unticked payments need looking into.',
    'Tambah staff dan tetapkan <b>PIN sendiri</b> untuk setiap orang (unik, cadangan 6 nombor). Staff log masuk dengan <b>PIN sahaja</b>; sistem kenal siapa dari PIN itu. Staff tanpa PIN sendiri masih guna PIN staff bersama dan perlu taip nama. Matikan "Aktif" untuk menyekat seseorang; sesi yang sedang log masuk juga tamat.': 'Add staff and set an <b>own PIN</b> for each person (unique, 6 digits recommended). Staff log in with <b>the PIN only</b>; the system knows who it is from the PIN. Staff without their own PIN still use the shared staff PIN and must type a name. Turn off "Active" to block someone; any signed-in session ends too.',
    'Tutup kerusi yang rosak buat sementara waktu. Penonton nampak kerusi itu kelabu dengan ✕ dan tidak boleh pesan ke situ. Kerusi dibuka sendiri bila tempoh tamat, atau tekan <b>Buka semula</b> bila-bila masa.': 'Close broken seats for a while. Customers see the seat greyed out with ✕ and cannot order to it. The seat reopens by itself when the time is up, or tap <b>Reopen</b> any time.',
    'Sediakan aplikasi authenticator di tab <b>Keselamatan</b> dahulu. Bahagian ini memerlukan kod OTP dari telefon pemilik.': 'Set up the authenticator app in the <b>Security</b> tab first. This section needs an OTP code from the owner\'s phone.',
    'Tekan <b>Sunting pelan</b> untuk ubah baris, kerusi dan lorong dewan secara visual. Versi lama disimpan dan boleh dipulihkan.': 'Tap <b>Edit layout</b> to change the hall rows, seats and aisles visually. Older versions are kept and can be restored.',
    'Tekan <b>Sunting</b> untuk ubah nama, harga, pilihan dan gambar. Setiap item sudah ada ilustrasi automatik; boleh tukar ilustrasi atau upload gambar sebenar. Suis <b>Tersedia</b> untuk sorok item yang habis. Halaman "Nak tambah apa-apa lagi?" sebelum penonton sahkan pesanan menunjuk semua item ala carte (selain Combo/Bundle/Duo/Set); suis <b>Add-on</b> menambah item lain (contohnya combo) ke halaman itu.':
      'Tap <b>Edit</b> to change the name, price, choices and picture. Every item already has an automatic illustration; you can change it or upload a real photo. The <b>Available</b> switch hides items that are sold out. The "Anything else?" page before customers confirm shows every à la carte item (anything other than Combo/Bundle/Duo/Set); the <b>Add-on</b> switch adds other items (e.g. a combo) to that page.',
    '<b><span id="promoFixN">0</span> gambar lama</b> belum 16:9. Selaraskan supaya semua slaid sama saiz.':
      '<b><span id="promoFixN">0</span> older pictures</b> are not 16:9 yet. Fit them so every slide is the same size.',
    'Saiz apa pun boleh: setiap gambar diselaraskan sendiri ke <b>16:9 (1600 × 900)</b>, saiz slaid penonton. Poster tegak atau segi empat dipapar penuh di tengah dengan latar kabur, tiada yang terpotong. Maksimum <span id="promoMax">10</span> gambar.':
      'Any size works: every picture is auto-fitted to <b>16:9 (1600 × 900)</b>, the customer slide size. Portrait or square posters are shown in full in the centre on a blurred background, nothing is cut off. Maximum <span id="promoMax">10</span> pictures.',
    'Semua perubahan berkesan serta-merta selepas tekan <b>Simpan tetapan</b>.':
      'All changes take effect immediately after you tap <b>Save settings</b>.',
    'Padam <b>semua pesanan</b> (termasuk rating, laporan jualan dan sekatan kerusi/telefon) supaya mula bersih untuk operasi sebenar. Nombor pesanan bermula semula dari <b>A001</b>.':
      'Delete <b>all orders</b> (including ratings, sales reports and seat/phone blocks) to start clean for real operations. Order numbers restart from <b>A001</b>.',
    'Sediakan aplikasi authenticator di tab <b>Keselamatan</b> dahulu. Padam data memerlukan kod OTP dari telefon pemilik.':
      "Set up the authenticator app in the <b>Security</b> tab first. Deleting data needs an OTP code from the owner's phone.",
    'Taip <b>PADAM</b> untuk sahkan':
      'Type <b>PADAM</b> to confirm',
    'Kata laluan admin dilindungi dengan kod OTP dari aplikasi authenticator di telefon pemilik. Staff yang tahu PIN atau terjumpa iPad yang sudah log masuk <b>tidak boleh</b> tukar kata laluan tanpa telefon itu.':
      "The admin password is protected by an OTP code from the authenticator app on the owner's phone. Staff who know the PIN or find a logged-in iPad <b>cannot</b> change the password without that phone.",
    'Pasang <b>Google Authenticator</b>, <b>Microsoft Authenticator</b> atau <b>Authy</b> di telefon pemilik (percuma). Aplikasi itu beri kod 6 digit baru setiap 30 saat, tanpa SMS atau internet.':
      "Install <b>Google Authenticator</b>, <b>Microsoft Authenticator</b> or <b>Authy</b> on the owner's phone (free). The app gives a new 6-digit code every 30 seconds, no SMS or internet needed.",
    'Buka aplikasi authenticator, tekan <b>+</b> dan pilih <b>Imbas kod QR</b>.':
      'Open the authenticator app, tap <b>+</b> and choose <b>Scan a QR code</b>.',
    'Imbas QR ini. Jika tidak boleh imbas, pilih <b>Masukkan kunci</b> dan taip kunci di bawah.':
      "Scan this QR. If it won't scan, choose <b>Enter a setup key</b> and type the key below.",
    '<b>Simpan kod pemulihan ini sekarang.</b> Ia hanya dipapar sekali. Setiap kod boleh diguna sekali jika telefon hilang. Tulis atau cetak dan simpan di tempat selamat (bukan di kaunter).':
      '<b>Save these recovery codes now.</b> They are shown only once. Each code works once if the phone is lost. Write or print them and keep them somewhere safe (not at the counter).',
    'Di skrin log masuk, pilih <b>Admin</b> dan tekan <b>Lupa kata laluan?</b>. Masukkan kod OTP (atau kod pemulihan) dan kata laluan baru.':
      'On the login screen, choose <b>Admin</b> and tap <b>Forgot password?</b>. Enter the OTP code (or a recovery code) and the new password.',
    'Jika telefon <b>dan</b> kod pemulihan hilang: pemilik server jalankan <code>sudo bash pasang/linux/reset-admin.sh</code>. Admin kembali guna PIN dalam config.env dan authenticator perlu disediakan semula.':
      'If the phone <b>and</b> the recovery codes are lost: the server owner runs <code>sudo bash pasang/linux/reset-admin.sh</code>. Admin goes back to the PIN in config.env and the authenticator must be set up again.',
    'Jika gambar QR tersebar (cth. di media sosial), tukar kod. QR lama terus tidak berfungsi, jadi <b>semua poster perlu dicetak semula</b>.':
      'If the QR picture gets shared (e.g. on social media), change the code. The old QR stops working at once, so <b>all posters must be reprinted</b>.',
  };

  // Teks dinamik (nombor, nama, tarikh).
  const DAY = { Isn: 'Mon', Sel: 'Tue', Rab: 'Wed', Kha: 'Thu', Jum: 'Fri', Sab: 'Sat', Ahd: 'Sun' };
  const MON = { Jan: 'Jan', Feb: 'Feb', Mac: 'Mar', Apr: 'Apr', Mei: 'May', Jun: 'Jun', Jul: 'Jul', Ogo: 'Aug', Sep: 'Sep', Okt: 'Oct', Nov: 'Nov', Dis: 'Dec' };
  const IMP = {
    'Kod Dewan dan Nama Dewan wajib diisi.': 'Hall code and hall name are required.',
    'Baris mesti huruf, cth. A atau AA.': 'Row must be letters, e.g. A or AA.',
    'Kerusi Dari dan Hingga mesti nombor, dan Hingga >= Dari.': 'Seat From and To must be numbers, and To >= From.',
    'Tarikh tidak sah.': 'Invalid date.',
    'Nama filem kosong.': 'Film name is empty.',
    'Masa mula/tamat tidak sah.': 'Invalid start/end time.',
    'Kod Item dan Nama Item wajib diisi.': 'Item code and item name are required.',
    'Harga tidak sah.': 'Invalid price.',
    'Format Pilihan tidak sah. Contoh: Perisa: Caramel / Butter; Air: Coca-Cola / Sprite': 'Invalid choices format. Example: Perisa: Caramel / Butter; Air: Coca-Cola / Sprite',
    'Nama kosong.': 'Name is empty.',
    'Peranan mesti Dapur, Runner atau Admin.': 'Role must be Dapur, Runner or Admin.',
    'Masa tidak sah. Contoh: 10:00': 'Invalid time. Example: 10:00',
  };
  const impMsg = (s) => IMP[s] || s
    .replace(/^Kod Dewan "(.*)" tiada dalam tab Dewan\.$/, 'Hall code "$1" is not in the Dewan tab.')
    .replace(/^Baris (\S+) berganda untuk (.+)\.$/, 'Row $1 is duplicated for $2.');
  const plural = (n, one, many) => `${n} ${Number(n) === 1 ? one : many}`;
  const PAT = [
    [/^(Tersedia|Add-on|Aktif|Buang): (.+)$/, (m, a, b) => `${{ Tersedia: 'Available', 'Add-on': 'Add-on', Aktif: 'Active', Buang: 'Remove' }[a]}: ${b}`],
    [/^([✔!]) (.+)$/, (m, a, b) => (EN[b] ? `${a} ${EN[b]}` : /^\d+ tinggal$/.test(b) ? `${a} ${b.replace(' tinggal', ' left')}` : m)],
    [/^Buang (.+)$/, (m, a) => `Remove ${a}`],
    [/^Sunting: (.+)$/, (m, a) => `Edit: ${a}`],
    [/^(\S+) · gambar sebenar$/, (m, a) => `${a} · real photo`],
    [/^(\S+) · ilustrasi pilihan$/, (m, a) => `${a} · chosen illustration`],
    [/^(\d+) pesanan$/, (m, n) => plural(n, 'order', 'orders')],
    [/^(\d+) pesanan selesai( · (\d+) batal)?$/, (m, n, x, c) => `${plural(n, 'completed order', 'completed orders')}${x ? ` · ${c} cancelled` : ''}`],
    [/^(RM[\d.,]+) · (\d+) batal$/, (m, a, c) => `${a} · ${c} cancelled`],
    [/^Jumlah (\d+) hari$/, (m, n) => `${n}-day total`],
    [/^Banding (\d+) hari sebelum$/, (m, n) => `vs previous ${n} days`],
    [/^dahulu (.+)$/, (m, a) => `before ${a}`],
    [/^(\d+\+?) pesanan, (\d+) sampai \((RM[\d.,]+)\), (\d+) batal(\. Hanya 300 terbaru dipapar; kecilkan tarikh atau muat turun CSV untuk semua\.)?$/,
      (m, a, b, c, d, more) => `${a} orders, ${b} delivered (${c}), ${d} cancelled${more ? '. Only the latest 300 are shown; narrow the dates or download the CSV for all.' : ''}`],
    [/^(\d+) tinggal$/, (m, n) => `${n} left`],
    [/^Menyelaras (\d+)\/(\d+)…$/, (m, a, b) => `Fitting ${a}/${b}…`],
    [/^(\d+) gambar diselaraskan ke 16:9\.$/, (m, n) => `${plural(n, 'picture', 'pictures')} fitted to 16:9.`],
    [/^(\d+) gambar ditambah\.$/, (m, n) => `${n} pictures added.`],
    [/^QR membuka: (.+)$/, (m, a) => `QR opens: ${a}`],
    [/^Dicetak: (.+)$/, (m, a) => `Printed: ${a}`],
    [/^Import selesai: Dewan (\d+), baris kerusi (\d+), tayangan (\d+), menu (\d+), staff (\d+), tetapan (\d+)\.$/,
      (m, a, b, c, d, e, f) => `Import done: halls ${a}, seat rows ${b}, showtimes ${c}, menu ${d}, staff ${e}, settings ${f}.`],
    [/^(\d+) baris tidak diimport:$/, (m, n) => `${plural(n, 'row', 'rows')} not imported:`],
    [/^Siap\. (\d+) pesanan dipadam(?:, (\d+) sekatan kerusi)?(?:, (\d+) sekatan telefon)?\. Backup: (.+)$/,
      (m, n, s, d, b) => `Done. ${plural(n, 'order', 'orders')} deleted${s ? `, ${plural(s, 'seat block', 'seat blocks')}` : ''}${d ? `, ${plural(d, 'phone block', 'phone blocks')}` : ''}. Backup: ${b}`],
    // Ralat import Excel: "Menu baris 5: Harga tidak sah."
    [/^(Dewan|Susun_Atur_Kerusi|Jadual_Tayangan|Menu|Staff|Tetapan) baris (\d+): (.+)$/, (m, sh, r, msg) => `${sh} row ${r}: ${impMsg(msg)}`],
    [/^Buang kumpulan "(.+)"\?$/, (m, a) => `Remove group "${a}"?`],
    // Tarikh BM: "Sab, 12 Dis", "29 Nov – 12 Dis 2026", "12 Dis"
    [/^(Isn|Sel|Rab|Kha|Jum|Sab|Ahd), (\d{1,2}) (Jan|Feb|Mac|Apr|Mei|Jun|Jul|Ogo|Sep|Okt|Nov|Dis)$/, (m, d, n, mo) => `${DAY[d]}, ${n} ${MON[mo]}`],
    [/^(\d{1,2}) (Jan|Feb|Mac|Apr|Mei|Jun|Jul|Ogo|Sep|Okt|Nov|Dis) – (\d{1,2}) (Jan|Feb|Mac|Apr|Mei|Jun|Jul|Ogo|Sep|Okt|Nov|Dis) (\d{4})$/,
      (m, a, b, c, d, y) => `${a} ${MON[b]} – ${c} ${MON[d]} ${y}`],
  ];

  // Gabung ke kamus umum supaya SP.t() dalam admin.js pun dapat EN.
  window.SP_EN = Object.assign(window.SP_EN || {}, EN);
  window.SP_ADMIN_EN = { EN, HTML, PAT };

  let lang = 'ms';
  try { lang = JSON.parse(localStorage.getItem('sp_lang')); } catch { /* abaikan */ }
  if (lang !== 'en' && lang !== 'ms') lang = /^(ms|id)/i.test(navigator.language || '') ? 'ms' : 'en';
  if (lang !== 'en') return;

  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const tr = (s) => {
    const k = norm(s);
    if (!k) return null;
    if (EN[k]) return EN[k];
    for (const [re, fn] of PAT) { if (re.test(k)) return k.replace(re, fn); }
    return null;
  };
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'INPUT']);
  const HTMLN = new Map(Object.entries(HTML).map(([k, v]) => [norm(k), v]));
  function textNode(n) {
    const p = n.parentNode;
    if (!p || SKIP.has(p.nodeName) || (p.closest && p.closest('[translate="no"]'))) return;
    const v = n.nodeValue;
    const out = tr(v);
    if (out == null || out === norm(v)) return;
    const lead = /^\s*/.exec(v)[0], tail = /\s*$/.exec(v)[0];
    n.nodeValue = lead + out + tail;
  }
  const HTMLTAG = new Set(['P', 'SPAN', 'LI', 'SMALL', 'DIV', 'LABEL']);
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function el(e) {
    if (SKIP.has(e.nodeName) && e.nodeName !== 'INPUT' && e.nodeName !== 'TEXTAREA') return;
    for (const a of ATTRS) {
      const v = e.getAttribute(a);
      if (v) { const o = tr(v); if (o != null && o !== v) e.setAttribute(a, o); }
    }
    if (e.childElementCount && e.childElementCount < 8 && HTMLTAG.has(e.nodeName) && e.textContent.length < 700) {
      const h = HTMLN.get(norm(e.innerHTML));
      if (h) e.innerHTML = h;
    }
  }
  function walk(root) {
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1) return;
    el(root);
    root.querySelectorAll('*').forEach(el);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = [];
    while (w.nextNode()) list.push(w.currentNode);
    list.forEach(textNode);
  }

  let busy = false;
  const run = (recs) => {
    if (busy) return;
    busy = true;
    try {
      for (const r of recs) {
        if (r.type === 'characterData') textNode(r.target);
        else if (r.type === 'attributes') el(r.target);
        else r.addedNodes.forEach(walk);
      }
    } finally { busy = false; }
  };
  const mo = new MutationObserver(run);
  const flush = () => run(mo.takeRecords());
  function start() {
    busy = true;
    try { walk(document.body); } finally { busy = false; }
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  // Skrip dimuat di hujung <body>, jadi HTML statik sudah ada.
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  // Dialog sistem dan cetak.
  const c0 = window.confirm.bind(window), p0 = window.prompt.bind(window), pr0 = window.print.bind(window);
  window.confirm = (m) => c0(tr(String(m)) || m);
  window.prompt = (m, d) => p0(tr(String(m)) || m, d);
  window.print = () => { flush(); pr0(); };
  window.SP_adminTr = (s) => tr(String(s)) || s;
})();
