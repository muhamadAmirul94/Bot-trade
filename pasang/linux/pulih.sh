#!/usr/bin/env bash
# Pulihkan data dari fail backup (.db), cth. bila pindah dari laptop ke server.
# Guna:  sudo bash /opt/scanpesan/pasang/linux/pulih.sh /path/ke/scan-pesan-2026-12-08.db
#        sudo bash /opt/scanpesan/pasang/linux/pulih.sh justscan-backup-2026-12-20_0330.tar.gz   (dari Telegram/Drive)
set -euo pipefail
APP=/opt/scanpesan
[ "$(id -u)" -eq 0 ] || { echo "Jalankan dengan sudo."; exit 1; }
f="${1:-}"
[ -f "$f" ] || { echo "Guna: sudo bash pulih.sh fail-backup.db (atau .tar.gz)"; exit 1; }
extra=""
if [[ "$f" == *.tar.gz ]]; then
  # Backup luar: app.db + gambar menu + QR DuitNow.
  extra="$(mktemp -d)"
  tar -C "$extra" -xzf "$f" || { echo "Fail .tar.gz rosak."; exit 1; }
  [ -f "$extra/app.db" ] || { echo "Tiada app.db dalam fail ini."; exit 1; }
  f="$extra/app.db"
fi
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
if [ -n "$extra" ]; then
  [ -d "$extra/menu-photo" ] && mkdir -p "$APP/data/menu-photo" && cp -r "$extra/menu-photo/." "$APP/data/menu-photo/"
  [ -d "$extra/promo" ] && mkdir -p "$APP/data/promo" && cp -r "$extra/promo/." "$APP/data/promo/"
  for x in "$extra"/duitnow*; do [ -f "$x" ] && cp "$x" "$APP/data/"; done
  chown -R scanpesan:scanpesan "$APP/data"
  rm -rf "$extra"
  echo "Gambar menu, gambar promosi dan QR DuitNow juga dipulihkan."
fi
systemctl start scanpesan
echo "Siap. Data dipulihkan dan sistem dimulakan semula."
[ -n "$extra" ] || echo "Nota: gambar menu dan QR DuitNow tidak termasuk dalam backup. Upload semula di Admin jika perlu,"
[ -n "$extra" ] || echo "atau salin folder data/menu-photo dan fail data/duitnow* dari mesin lama."
