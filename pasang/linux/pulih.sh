#!/usr/bin/env bash
# Pulihkan data dari fail backup (.db), cth. bila pindah dari laptop ke server.
# Guna:  sudo bash /opt/scanpesan/pasang/linux/pulih.sh /path/ke/scan-pesan-2026-12-08.db
set -euo pipefail
APP=/opt/scanpesan
[ "$(id -u)" -eq 0 ] || { echo "Jalankan dengan sudo."; exit 1; }
f="${1:-}"
[ -f "$f" ] || { echo "Guna: sudo bash pulih.sh fail-backup.db"; exit 1; }
head -c 16 "$f" | grep -q "SQLite format 3" || { echo "Fail ini bukan backup Scan & Pesan."; exit 1; }

systemctl stop scanpesan
stamp="$(date +%Y%m%d-%H%M%S)"
if [ -f "$APP/data/app.db" ]; then
  cp "$APP/data/app.db" "$APP/data/app.db.sebelum-pulih-$stamp"
  echo "Data lama disimpan: $APP/data/app.db.sebelum-pulih-$stamp"
fi
rm -f "$APP/data/app.db-wal" "$APP/data/app.db-shm"
cp "$f" "$APP/data/app.db"
chown scanpesan:scanpesan "$APP/data/app.db"
systemctl start scanpesan
echo "Siap. Data dipulihkan dan sistem dimulakan semula."
echo "Nota: gambar menu dan QR DuitNow tidak termasuk dalam backup. Upload semula di Admin jika perlu,"
echo "atau salin folder data/menu-photo dan fail data/duitnow* dari mesin lama."
