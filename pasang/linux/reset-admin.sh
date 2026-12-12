#!/usr/bin/env bash
# Pulihkan akses admin jika kata laluan DAN telefon authenticator DAN kod pemulihan hilang.
# Padam kata laluan admin + authenticator; admin kembali log masuk dengan ADMIN_PIN dalam config.env.
# Guna:  sudo bash pasang/linux/reset-admin.sh
set -euo pipefail
APP=/opt/scanpesan
USR=scanpesan
[ "$(id -u)" -eq 0 ] || { echo "Jalankan dengan sudo:  sudo bash pasang/linux/reset-admin.sh" >&2; exit 1; }
[ -f "$APP/data/app.db" ] || { echo "Tidak jumpa $APP/data/app.db" >&2; exit 1; }

echo "Ini akan PADAM kata laluan admin dan aplikasi authenticator."
echo "Admin kembali log masuk dengan ADMIN_PIN dalam $APP/config.env."
read -rp "Taip RESET untuk teruskan: " ans
[ "$ans" = "RESET" ] || { echo "Dibatalkan."; exit 1; }

cd "$APP"
runuser -u "$USR" -- node -e '
const Database = require("better-sqlite3");
const db = new Database(process.argv[1]);
db.pragma("busy_timeout = 5000");
const ver = Number((db.prepare("SELECT value FROM settings WHERE key = ?").get("admin_ver") || {}).value || 0) + 1;
db.prepare("DELETE FROM settings WHERE key IN (?, ?, ?, ?, ?)").run("admin_pass_hash", "admin_totp_secret", "admin_totp_pending", "admin_totp_last", "admin_recovery");
db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run("admin_ver", String(ver));
db.close();
' "$APP/data/app.db"

echo
echo "Siap. Semua sesi admin dilog keluar."
echo "PIN admin:  sudo grep ADMIN_PIN $APP/config.env"
echo "Log masuk sebagai Admin dengan PIN itu, kemudian terus ke tab Keselamatan untuk sediakan authenticator dan kata laluan baru."
