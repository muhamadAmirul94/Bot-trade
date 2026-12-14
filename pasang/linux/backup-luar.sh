#!/usr/bin/env bash
# Backup ke LUAR server setiap malam (jika droplet rosak/terpadam, data masih selamat).
#
#   sudo bash pasang/linux/backup-luar.sh telegram    sekali sahaja: sambung bot Telegram + jadual malam
#   sudo bash pasang/linux/backup-luar.sh rclone      sekali sahaja: guna remote rclone (cth. Google Drive)
#   sudo bash pasang/linux/backup-luar.sh sekarang    hantar backup sekarang (ujian)
#   (pasang.sh juga hantar backup sebelum setiap kemas kini; backup malam 03:30 tetap berjalan)
#   sudo bash pasang/linux/backup-luar.sh status      lihat tetapan, jadual dan hantaran terakhir
#   sudo bash pasang/linux/backup-luar.sh buang       hentikan backup malam
#   (pasang.sh juga hantar docs/PROMPT_SISTEM.md + laporan PDF ke bot yang sama setiap kali ada kemas kini baru,
#    dan video promo docs/JustScan_Promo.mp4 bila video itu berubah)
#
# Isi backup (satu fail .tar.gz):
#   app.db         semua pesanan, menu, dewan, tetapan, laporan (salinan selamat walaupun sistem sedang jalan)
#   menu-photo/    gambar menu
#   duitnow*       gambar QR DuitNow
#   promo/         gambar promosi + tetapan karusel
# PIN staff/admin (config.env) TIDAK dihantar keluar. Bila pulih di server baru, pasang.sh akan tanya PIN baharu.
set -euo pipefail
APP="${APP:-/opt/scanpesan}"
CONF=/etc/scanpesan-backup.conf
LOG=/var/log/scanpesan-backup.log
SELF="$APP/pasang/linux/backup-luar.sh"
JAM="${JAM:-03:30}"   # waktu Malaysia (selepas tayangan terakhir tamat)

[ "$(id -u)" -eq 0 ] || { echo "Jalankan dengan sudo."; exit 1; }
say() { printf '\n\033[1;33m%s\033[0m\n' "$*"; }
die() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }
# shellcheck disable=SC1090
[ -f "$CONF" ] && . "$CONF"

conf_set() { # simpan KEY=nilai dalam $CONF (chmod 600: token bot rahsia)
  touch "$CONF"; chmod 600 "$CONF"
  grep -v "^$1=" "$CONF" > "$CONF.tmp" || true
  printf '%s=%q\n' "$1" "$2" >> "$CONF.tmp"
  mv "$CONF.tmp" "$CONF"; chmod 600 "$CONF"
}

tg() { curl -fsS --max-time 60 "https://api.telegram.org/bot${TG_TOKEN}/$1" "${@:2}"; }

make_archive() { # cetak laluan fail .tar.gz
  local tmp out stamp
  stamp="$(TZ=Asia/Kuala_Lumpur date +%Y-%m-%d_%H%M)"
  tmp="$(mktemp -d)"
  # Salinan pangkalan data yang konsisten (selamat walaupun pesanan sedang masuk).
  (cd "$APP" && node -e '
    const D = require("better-sqlite3");
    const db = new D(process.argv[1], { readonly: true, fileMustExist: true });
    db.backup(process.argv[2]).then(() => db.close()).catch((e) => { console.error(e.message); process.exit(1); });
  ' "$APP/data/app.db" "$tmp/app.db") || { rm -rf "$tmp"; echo "Gagal salin pangkalan data." >&2; return 1; }
  local files=(app.db)
  [ -d "$APP/data/menu-photo" ] && cp -r "$APP/data/menu-photo" "$tmp/" && files+=(menu-photo)
  [ -d "$APP/data/promo" ] && cp -r "$APP/data/promo" "$tmp/" && files+=(promo)
  for f in "$APP"/data/duitnow*; do [ -f "$f" ] && cp "$f" "$tmp/" && files+=("$(basename "$f")"); done
  out="/var/tmp/justscan-backup-$stamp.tar.gz"
  tar -C "$tmp" -czf "$out" "${files[@]}"
  # Terlalu besar untuk Telegram (had 50 MB)? Hantar pangkalan data sahaja.
  if [ "${MODE:-}" = telegram ] && [ "$(stat -c %s "$out")" -gt 48000000 ]; then
    tar -C "$tmp" -czf "$out" app.db
    echo "Nota: gambar terlalu besar untuk Telegram, hanya app.db dihantar." >&2
  fi
  rm -rf "$tmp"
  echo "$out"
}

run_backup() { # $1 (pilihan): tajuk lain, cth. "🛠️ Backup sebelum kemas kini"
  [ -n "${MODE:-}" ] || die "Belum disediakan. Jalankan: sudo bash $SELF telegram"
  local f size orders title="${1:-🎬 Backup JustScan}"
  f="$(make_archive)" || die "Backup gagal."
  size="$(du -h "$f" | cut -f1)"
  orders="$(cd "$APP" && node -e 'const D=require("better-sqlite3");const db=new D(process.argv[1],{readonly:true});console.log(db.prepare("SELECT COUNT(*) n FROM orders").get().n)' "$APP/data/app.db" 2>/dev/null || echo '?')"
  case "$MODE" in
    telegram)
      tg sendDocument -F "chat_id=${TG_CHAT}" -F "document=@$f" \
        --form-string "caption=$title $(TZ=Asia/Kuala_Lumpur date '+%d/%m/%Y %H:%M') · $size · $orders pesanan" > /dev/null \
        || { rm -f "$f"; die "Gagal hantar ke Telegram."; } ;;
    rclone)
      rclone copy "$f" "${RCLONE_DEST}" || { rm -f "$f"; die "Gagal salin ke ${RCLONE_DEST}."; }
      # Simpan 30 hari terakhir sahaja di sana.
      rclone delete "${RCLONE_DEST}" --min-age 30d --include 'justscan-backup-*.tar.gz' || true ;;
  esac
  rm -f "$f"
  echo "$(date '+%F %T') OK $MODE $size $orders pesanan" | tee -a "$LOG"
}

install_timer() {
  cat > /etc/systemd/system/scanpesan-backup.service <<EOF
[Unit]
Description=JustScan backup ke luar server
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/bin/bash $SELF sekarang
EOF
  # Waktu Malaysia (UTC+8), ditukar kepada waktu server.
  local utc
  utc="$(TZ=UTC date -d "TZ=\"Asia/Kuala_Lumpur\" today $JAM" +%H:%M)"
  cat > /etc/systemd/system/scanpesan-backup.timer <<EOF
[Unit]
Description=JustScan backup ke luar server setiap malam ($JAM waktu Malaysia)

[Timer]
OnCalendar=*-*-* $utc:00 UTC
Persistent=true
RandomizedDelaySec=120

[Install]
WantedBy=timers.target
EOF
  systemctl daemon-reload
  systemctl enable --now scanpesan-backup.timer > /dev/null
  echo "Dijadualkan setiap malam jam $JAM (waktu Malaysia)."
}

setup_telegram() {
  say "Backup malam ke Telegram"
  cat <<'EOT'
1) Dalam Telegram, cari @BotFather → tekan Start → hantar /newbot
2) Beri nama (cth. JustScan Backup) dan username yang berakhir dengan "bot"
3) BotFather beri TOKEN (nampak macam 123456789:AAH...). Salin.
EOT
  read -rsp "Tampal TOKEN di sini (tidak dipaparkan): " TG_TOKEN; echo
  [[ "$TG_TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]] || die "Token tidak sah."
  tg getMe > /dev/null || die "Token ditolak oleh Telegram. Semak semula."
  echo
  echo "4) Buka bot baru anda dalam Telegram dan tekan START (atau hantar apa-apa mesej)."
  read -rp "   Dah? Tekan Enter... " _
  TG_CHAT=""
  for _ in 1 2 3 4 5 6; do
    TG_CHAT="$(tg getUpdates | grep -o '"chat":{"id":-\?[0-9]*' | tail -1 | grep -o -- '-\?[0-9]*$' || true)"
    [ -n "$TG_CHAT" ] && break
    sleep 3
  done
  [ -n "$TG_CHAT" ] || die "Tiada mesej diterima. Hantar mesej kepada bot, kemudian jalankan semula."
  conf_set MODE telegram; conf_set TG_TOKEN "$TG_TOKEN"; conf_set TG_CHAT "$TG_CHAT"
  MODE=telegram
  tg sendMessage -d "chat_id=$TG_CHAT" --data-urlencode "text=✅ Bot backup JustScan disambung. Backup akan dihantar ke sini setiap malam jam $JAM." > /dev/null
  install_timer
  say "Hantar backup pertama sekarang..."
  run_backup
  echo "Siap. Semak Telegram anda: sepatutnya ada fail justscan-backup-....tar.gz"
}

setup_rclone() {
  command -v rclone > /dev/null || { say "Pasang rclone"; apt-get update -qq && apt-get install -y -qq rclone; }
  local remotes
  remotes="$(rclone listremotes || true)"
  if [ -z "$remotes" ]; then
    cat <<'EOT'
Belum ada remote rclone. Jalankan:  rclone config
  n (new) → nama: gdrive → storage: drive → (Enter untuk lalai) → "Use auto config?" jawab n
  → ikut arahan "rclone authorize" pada komputer yang ada browser → tampal token → y → q
Kemudian jalankan semula skrip ini.
EOT
    exit 1
  fi
  echo "Remote ada: $remotes"
  read -rp "Destinasi (cth. gdrive:JustScan-Backup): " RCLONE_DEST
  [[ "$RCLONE_DEST" == *:* ]] || die "Format: namaremote:folder"
  conf_set MODE rclone; conf_set RCLONE_DEST "$RCLONE_DEST"
  MODE=rclone
  install_timer
  say "Hantar backup pertama sekarang..."
  run_backup
}

case "${1:-}" in
  telegram)
    setup_telegram
    # Bot yang sama juga beri amaran bila sistem bermasalah.
    [ -f "$APP/pasang/linux/pantau.sh" ] && APP="$APP" bash "$APP/pasang/linux/pantau.sh" pasang || true ;;
  rclone) setup_rclone ;;
  sekarang|now) run_backup "${2:-}" ;;
  kemaskini)
    # Dipanggil oleh pasang.sh selepas kemas kini: hantar fail (prompt sistem / laporan PDF) + senarai perubahan ke Telegram.
    [ "${MODE:-}" = telegram ] || { echo "Backup Telegram belum disediakan."; exit 1; }
    f="${2:-}"; [ -f "$f" ] || die "Tiada fail: $f"
    cap="${3:-}"; cap="${cap:0:1000}"
    base="$(basename "$f")"; ext="${base##*.}"; [ "$ext" = "$base" ] && ext=txt
    name="${base%.*}_$(TZ=Asia/Kuala_Lumpur date +%Y-%m-%d_%H%M).$ext"
    tg sendDocument -F "chat_id=${TG_CHAT}" -F "document=@$f;filename=$name" --form-string "caption=$cap" > /dev/null \
      || die "Gagal hantar ke Telegram."
    echo "Dihantar ke Telegram: $name" ;;
  video)
    # Dipanggil oleh pasang.sh: hantar video promo (main terus dalam Telegram) bila fail video berubah.
    [ "${MODE:-}" = telegram ] || { echo "Backup Telegram belum disediakan."; exit 1; }
    f="${2:-}"; [ -f "$f" ] || die "Tiada fail: $f"
    cap="${3:-}"; cap="${cap:0:1000}"
    tg sendVideo --max-time 300 -F "chat_id=${TG_CHAT}" -F "video=@$f" -F "supports_streaming=true" \
      -F "width=1080" -F "height=1920" --form-string "caption=$cap" > /dev/null || die "Gagal hantar video ke Telegram."
    echo "Video promo dihantar ke Telegram." ;;
  status)
    echo "Cara     : ${MODE:-belum disediakan}"
    [ "${MODE:-}" = rclone ] && echo "Destinasi: $RCLONE_DEST"
    systemctl list-timers scanpesan-backup.timer --no-pager 2>/dev/null | head -2 || true
    echo "Terakhir :"; tail -5 "$LOG" 2>/dev/null || echo "  (belum pernah)" ;;
  buang)
    systemctl disable --now scanpesan-backup.timer 2>/dev/null || true
    rm -f /etc/systemd/system/scanpesan-backup.{service,timer}
    systemctl daemon-reload
    echo "Backup malam dihentikan. (Tetapan di $CONF dikekalkan.)" ;;
  *) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
