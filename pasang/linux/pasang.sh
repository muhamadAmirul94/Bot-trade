#!/usr/bin/env bash
# Pasang Scan & Pesan di Ubuntu / Debian: VPS, Oracle Cloud, mini PC atau Raspberry Pi (64-bit).
# Guna:  sudo bash pasang/linux/pasang.sh
# Boleh dijalankan semula untuk kemas kini; PIN dan data sedia ada dikekalkan.
set -euo pipefail

APP=/opt/scanpesan
USR=scanpesan
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

say() { printf '\n\033[1;33m%s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Jalankan dengan sudo:  sudo bash pasang/linux/pasang.sh"
[ -f "$SRC/package.json" ] || die "Tidak jumpa package.json. Jalankan skrip dari dalam folder sistem."
command -v apt-get >/dev/null || die "Skrip ini untuk Ubuntu atau Debian sahaja."

echo
echo "===== Scan & Pesan: pasang di Linux ====="
echo "Sumber : $SRC"
echo "Lokasi : $APP"

# ---------- 1. Node.js 22 ----------
say "[1/6] Node.js"
need_node=1
if command -v node >/dev/null; then
  major="$(node -p 'process.versions.node.split(".")[0]')"
  [ "$major" -ge 22 ] && need_node=0
fi
if [ "$need_node" -eq 1 ]; then
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
# Untuk komponen SQLite jika tiada versi siap untuk mesin ini (cth. Raspberry Pi lama).
apt-get install -y build-essential python3 >/dev/null 2>&1 || true
echo "Node $(node -v)"

# ---------- Backup sebelum kemas kini (jika backup Telegram/rclone disediakan) ----------
# Dibuat SEBELUM kod baru disalin, supaya data boleh dipulihkan jika kemas kini bermasalah.
# Backup malam 03:30 (scanpesan-backup.timer) tidak disentuh dan terus berjalan seperti biasa.
if [ -f "$APP/data/app.db" ] && [ -f /etc/scanpesan-backup.conf ] && grep -qE '^MODE=(telegram|rclone)' /etc/scanpesan-backup.conf; then
  say "Backup sebelum kemas kini"
  newrev="$(git -c safe.directory='*' -C "$SRC" rev-parse --short HEAD 2>/dev/null || true)"
  if ! APP="$APP" bash "$SRC/pasang/linux/backup-luar.sh" sekarang "🛠️ Backup sebelum kemas kini${newrev:+ (ke versi $newrev)} ·"; then
    echo "(Backup sebelum kemas kini gagal. Kemas kini diteruskan; backup malam 03:30 masih aktif.)"
  fi
fi

# ---------- 2. Salin sistem ke /opt/scanpesan ----------
say "[2/6] Salin fail sistem"
id "$USR" >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin "$USR"
mkdir -p "$APP/data"
if [ "$SRC" != "$APP" ]; then
  # Salin kod sahaja; data/ dan config.env di lokasi pasang tidak disentuh.
  tar -C "$SRC" --exclude=./node_modules --exclude=./data --exclude=./config.env --exclude=./.git -cf - . | tar -C "$APP" -xf -
fi
cd "$APP"
npm ci --omit=dev --no-audit --no-fund
chown -R "$USR:$USR" "$APP"

# ---------- 3. PIN ----------
say "[3/6] Tetapan"
if [ ! -f "$APP/config.env" ]; then
  echo "Tetapkan PIN (nombor sahaja, sekurang-kurangnya 4 digit). Simpan baik-baik."
  while :; do read -rp "  PIN admin (pengurus): " ADMIN_PIN; [[ "$ADMIN_PIN" =~ ^[0-9]{4,}$ ]] && break; echo "  Mesti 4 nombor atau lebih."; done
  while :; do
    read -rp "  PIN staff (dapur dan runner): " STAFF_PIN
    [[ "$STAFF_PIN" =~ ^[0-9]{4,}$ ]] || { echo "  Mesti 4 nombor atau lebih."; continue; }
    [ "$STAFF_PIN" != "$ADMIN_PIN" ] && break; echo "  PIN staff mesti lain daripada PIN admin."
  done
  cat > "$APP/config.env" <<EOF
PORT=3000
ADMIN_PIN=$ADMIN_PIN
STAFF_PIN=$STAFF_PIN
PUBLIC_URL=
TZ=Asia/Kuala_Lumpur
BACKUP_KEEP_DAYS=14
EOF
fi
chown "$USR:$USR" "$APP/config.env"
chmod 600 "$APP/config.env"
echo "Tetapan dalam $APP/config.env"

# ---------- 4. Servis: mula sendiri dan hidup semula jika gagal ----------
say "[4/6] Servis sistem"
cat > /etc/systemd/system/scanpesan.service <<EOF
[Unit]
Description=Scan & Pesan Wayang
After=network-online.target
Wants=network-online.target

[Service]
User=$USR
WorkingDirectory=$APP
ExecStart=$(command -v node) --env-file=$APP/config.env server/index.js
Restart=always
RestartSec=3
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
touch /run/scanpesan-updating   # pemantau Telegram: jangan bising semasa restart kemas kini
systemctl enable --now scanpesan
systemctl restart scanpesan
sleep 2
curl -fsS -o /dev/null http://127.0.0.1:3000/ || die "Sistem tidak menjawab. Lihat log:  journalctl -u scanpesan -n 50"
echo "Sistem berjalan di port 3000."

# ---------- 5. Alamat awam ----------
set_url() {
  sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=$1#" "$APP/config.env"
  systemctl restart scanpesan
}
current_url="$(sed -n 's/^PUBLIC_URL=//p' "$APP/config.env")"

say "[5/6] Alamat untuk penonton"
if [ -n "$current_url" ] && [ "${UBAH_ALAMAT:-}" != "1" ]; then
  echo "Alamat sedia ada: $current_url"
  echo "(Untuk tukar: sudo UBAH_ALAMAT=1 bash pasang/linux/pasang.sh)"
  URL="$current_url"
else
  ip="$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)"
  echo "Pilih cara:"
  echo "  1) Domain sendiri, cth. pesan.wayangku.my  (HTTPS percuma, perlu beli domain)"
  echo "  2) Tanpa domain: ${ip:-<ip>}.sslip.io  (HTTPS percuma, alamat panjang sedikit)"
  echo "  3) Tailscale Funnel  (untuk mini PC / Raspberry Pi di panggung, tiada IP awam)"
  read -rp "Pilihan [1/2/3]: " way

  open_web_ports() {
    if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 80/tcp; ufw allow 443/tcp; fi
    # Imej Ubuntu Oracle Cloud ada peraturan iptables yang menyekat semua port kecuali SSH.
    if [ -f /etc/iptables/rules.v4 ] && grep -q REJECT /etc/iptables/rules.v4; then
      for p in 80 443; do
        iptables -C INPUT -p tcp --dport "$p" -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport "$p" -j ACCEPT
      done
      command -v netfilter-persistent >/dev/null && netfilter-persistent save || iptables-save > /etc/iptables/rules.v4
    fi
  }
  caddy_for() {
    if ! command -v caddy >/dev/null; then
      apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
      curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
      curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
      apt-get update -y
      apt-get install -y caddy
    fi
    cat > /etc/caddy/Caddyfile <<EOF
$1 {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
EOF
    # Domain utama (cth. justscan.my): www.justscan.my dihala ke alamat utama.
    if [ "$(tr -cd . <<<"$1" | wc -c)" -eq 1 ]; then
      cat >> /etc/caddy/Caddyfile <<EOF

www.$1 {
	redir https://$1{uri} permanent
}
EOF
    fi
    open_web_ports
    systemctl enable caddy
    systemctl restart caddy
  }

  case "$way" in
    1)
      read -rp "Domain (tanpa https://), cth. justscan.my atau pesan.wayangku.my: " dom
      dom="${dom#https://}"; dom="${dom#http://}"; dom="${dom%/}"; dom="$(tr "[:upper:]" "[:lower:]" <<<"$dom")"
      [ -n "$dom" ] || die "Domain kosong."
      echo "Pastikan DNS domain ini (rekod A, dan www jika domain utama) sudah menghala ke ${ip:-IP server ini}."
      caddy_for "$dom"
      URL="https://$dom"
      ;;
    2)
      [ -n "$ip" ] || die "Tidak dapat kesan IP awam server."
      dom="${ip//./-}.sslip.io"
      caddy_for "$dom"
      URL="https://$dom"
      ;;
    3)
      command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh
      tailscale status >/dev/null 2>&1 || tailscale up
      echo "Jika keluar link \"To enable, visit ...\", buka link itu, tekan Enable, kemudian tunggu."
      tailscale funnel --bg 3000
      name="$(tailscale status --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).Self.DNSName.replace(/\.$/,"")))')"
      URL="https://$name"
      ;;
    *) die "Pilihan tidak sah." ;;
  esac
  set_url "$URL"
fi

# ---------- 6. Semak ----------
say "[6/6] Semakan"
ok=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS --max-time 10 -o /dev/null "$URL/"; then ok=1; break; fi
  sleep 3   # sijil HTTPS mungkin ambil masa beberapa saat
done

echo
echo "===== Siap ====="
echo "Penonton (QR) : $URL"
echo "Dapur         : $URL/dapur"
echo "Runner        : $URL/runner"
echo "Admin         : $URL/admin"
[ "$ok" -eq 1 ] || echo "AMARAN: $URL belum dapat dibuka dari server ini. Semak DNS / port 80 dan 443 (lihat panduan)."
echo
echo "Arahan berguna:"
echo "  Log sistem   : journalctl -u scanpesan -f"
echo "  Mula semula  : sudo systemctl restart scanpesan"
echo "  Pulih backup : sudo bash $APP/pasang/linux/pulih.sh fail-backup.db"

# ---------- Pemantauan: amaran Telegram bila sistem bermasalah ----------
rm -f /run/scanpesan-updating
if [ -f /etc/scanpesan-backup.conf ] && grep -q '^MODE=telegram' /etc/scanpesan-backup.conf; then
  bash "$APP/pasang/linux/pantau.sh" pasang --senyap || echo "(Pemantauan Telegram tidak dapat dihidupkan.)"
  echo "  Pemantauan   : sudo bash $APP/pasang/linux/pantau.sh status   (uji: ... pantau.sh uji)"
fi

# ---------- Hantar prompt sistem + laporan PDF terkini ke bot Telegram (jika backup Telegram disediakan) ----------
if [ -f /etc/scanpesan-backup.conf ] && grep -q '^MODE=telegram' /etc/scanpesan-backup.conf && [ -f "$APP/docs/PROMPT_SISTEM.md" ]; then
  g() { git -c safe.directory='*' -C "$SRC" "$@" 2>/dev/null; }
  rev="$(g rev-parse --short HEAD || true)"
  state=/var/lib/scanpesan-prompt-rev
  last="$(cat "$state" 2>/dev/null || true)"
  if [ -n "$rev" ] && [ "$rev" = "$last" ]; then
    echo "Prompt sistem: tiada kemas kini baru sejak hantaran lepas ($rev)."
  else
    if [ -n "$last" ] && g cat-file -e "$last"; then log="$(g log --format='• %s' "$last..HEAD" | head -15)"; else log="$(g log --format='• %s' -5)"; fi
    caption="📘 Prompt sistem JustScan · versi ${rev:-?} · $(TZ=Asia/Kuala_Lumpur date '+%d/%m/%Y %H:%M')"
    [ -n "$log" ] && caption="$caption"$'\n\nKemas kini:\n'"$log"
    if bash "$APP/pasang/linux/backup-luar.sh" kemaskini "$APP/docs/PROMPT_SISTEM.md" "$caption"; then
      [ -n "$rev" ] && { mkdir -p /var/lib; echo "$rev" > "$state"; }
      # Laporan sistem (PDF bergambar), versi BM dan English, jika ada dalam repo.
      for pdf in "Laporan_Sistem_JustScan.pdf|📊 Laporan sistem JustScan (BM)" "JustScan_System_Report_EN.pdf|📊 JustScan system report (English)"; do
        f="$APP/docs/${pdf%%|*}"; [ -f "$f" ] || continue
        cap2="${pdf#*|} · versi ${rev:-?}"
        [ -n "$log" ] && cap2="$cap2"$'\n\nKemas kini:\n'"$log"
        bash "$APP/pasang/linux/backup-luar.sh" kemaskini "$f" "$cap2" || echo "(Tak dapat hantar ${pdf%%|*} ke Telegram.)"
      done
    else
      echo "(Tak dapat hantar prompt ke Telegram. Sistem tetap dikemas kini.)"
    fi
  fi
fi
# Video promo (sistem + pelanggan): hantar setiap video hanya bila fail video itu berubah (bukan setiap kemas kini).
if [ -f /etc/scanpesan-backup.conf ] && grep -q '^MODE=telegram' /etc/scanpesan-backup.conf; then
  vrev="$(git -c safe.directory='*' -C "$SRC" rev-parse --short HEAD 2>/dev/null || echo ?)"
  for v in "JustScan_Promo.mp4|promo|🎬 Video promo JustScan (sistem: penonton, staff, admin)" \
           "JustScan_Promo_Pelanggan.mp4|promo-pelanggan|🍿 Video promo untuk pelanggan (TikTok / Reels / WhatsApp)"; do
    vf="$APP/docs/${v%%|*}"; [ -f "$vf" ] || continue
    rest="${v#*|}"; vstate="/var/lib/scanpesan-${rest%%|*}-sha"; vcap="${rest#*|} · versi $vrev"
    vsha="$(sha256sum "$vf" | cut -c1-16)"
    [ "$vsha" = "$(cat "$vstate" 2>/dev/null || true)" ] && continue
    if bash "$APP/pasang/linux/backup-luar.sh" video "$vf" "$vcap"; then
      mkdir -p /var/lib; echo "$vsha" > "$vstate"
    else
      echo "(Tak dapat hantar ${v%%|*} ke Telegram.)"
    fi
  done
fi

