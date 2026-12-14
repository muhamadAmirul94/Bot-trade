#!/usr/bin/env bash
# Pemantau JustScan: hantar amaran ke bot Telegram (bot yang sama dengan backup) bila ada masalah,
# peringatan jika masih berlaku, dan mesej "selesai" bila pulih. Juga laporan penutupan harian (teks + PDF)
# selepas operasi tutup.
#
#   sudo bash pasang/linux/pantau.sh pasang      hidupkan pemantauan setiap minit (pasang.sh buat automatik)
#   sudo bash pasang/linux/pantau.sh uji         hantar mesej ujian + keadaan semasa ke Telegram
#   sudo bash pasang/linux/pantau.sh status      lihat masalah semasa di skrin (tiada mesej dihantar)
#   sudo bash pasang/linux/pantau.sh senyap 60   senyapkan amaran 60 minit (cth. semasa penyelenggaraan)
#   sudo bash pasang/linux/pantau.sh buang       hentikan pemantauan
#   (tanpa hujah)                                satu pusingan semakan (dijalankan oleh systemd setiap minit)
#
# Dipantau:
#   Sistem  : app tidak menjawab (restart automatik selepas 3 minit), crash/restart sendiri, Caddy mati,
#             laman HTTPS tidak boleh dibuka, sijil HTTPS hampir tamat, disk / RAM hampir penuh,
#             backup malam tidak berjaya lebih 26 jam
#   Operasi : pesanan baru tidak disentuh candy bar > 3 minit, pesanan menunggu tapi tiada skrin staff,
#             banyak pesanan lewat, banyak ralat sistem, banyak cubaan PIN salah, banyak cubaan pesan
#             tanpa imbas QR, pesanan ditolak sebab dapur penuh   (dikira oleh app: server/health.js)
set -uo pipefail

APP="${APP:-/opt/scanpesan}"
CONF="${PANTAU_CONF:-/etc/scanpesan-backup.conf}"
ST="${PANTAU_STATE:-/var/lib/scanpesan-pantau}"
BLOG=/var/log/scanpesan-backup.log
export TZ=Asia/Kuala_Lumpur
mkdir -p "$ST" && chmod 700 "$ST"
MODE=""; TG_TOKEN=""; TG_CHAT=""
[ -f "$CONF" ] && . "$CONF"
cfg() { sed -n "s/^$1=//p" "$APP/config.env" 2>/dev/null | tail -1; }
PORT="$(cfg PORT)"; PORT="${PORT:-3000}"
URL="$(cfg PUBLIC_URL)"
NOW="$(date +%s)"

send_doc() { # fail, nama fail, kapsyen
  if [ -n "${PANTAU_DRY:-}" ]; then printf '[DOKUMEN] %s (%s bait) — %s\n-----\n' "$2" "$(stat -c %s "$1")" "$3"; return 0; fi
  [ "$MODE" = telegram ] && [ -n "$TG_TOKEN" ] && [ -n "$TG_CHAT" ] || return 1
  curl -fsS --max-time 120 "https://api.telegram.org/bot${TG_TOKEN}/sendDocument" -F "chat_id=${TG_CHAT}" \
    -F "document=@$1;filename=$2;type=application/pdf" --form-string "caption=$3" > /dev/null
}

send() {
  # PANTAU_DRY=1: cetak sahaja (untuk ujian), tiada mesej sebenar.
  if [ -n "${PANTAU_DRY:-}" ]; then printf '%s\n-----\n' "$1"; return 0; fi
  [ "$MODE" = telegram ] && [ -n "$TG_TOKEN" ] && [ -n "$TG_CHAT" ] || { echo "Telegram belum disediakan (sudo bash $APP/pasang/linux/backup-luar.sh telegram)."; return 1; }
  curl -fsS --max-time 20 "https://api.telegram.org/bot${TG_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TG_CHAT}" --data-urlencode "text=$1" -d disable_web_page_preview=true > /dev/null
}

# ---------- Kumpul masalah semasa: baris "tahap|kunci|teks" ----------
ISSUES="$(mktemp)"; EVENTS="$(mktemp)"; SUMMARY=""; CINEMA=""; CLOSE_DATE=""; CLOSE_READY=""
trap 'rm -f "$ISSUES" "$EVENTS"' EXIT
issue() { printf '%s|%s|%s\n' "$1" "$2" "$(printf '%s' "$3" | tr '\n|' '  ')" >> "$ISSUES"; }
event() { printf '%s\n' "$1" >> "$EVENTS"; }   # sekali sahaja, tidak dijejak

collect() {
  # 1. App + masalah operasi dari app.
  local key json n upd
  key="$(cat "$APP/data/health.key" 2>/dev/null || true)"
  json="$(curl -fsS --max-time 10 -H "x-health-key: $key" "http://127.0.0.1:$PORT/api/health/detail" 2>/dev/null || true)"
  if [ -n "$json" ]; then
    echo 0 > "$ST/appfail"
    printf '%s' "$json" | node -e '
      let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
        const j = JSON.parse(s);
        console.log("@cinema|" + (j.cinema || ""));
        if (j.closing) console.log("@closing|" + j.closing.date + "|" + j.closing.ready);
        for (const l of String(j.summary || "").split("\n")) console.log("@sum|" + l);
        for (const i of j.issues || []) console.log([i.level, i.key, String(i.text).replace(/[\n|]/g, " ")].join("|"));
      });' > "$ISSUES.app" 2>/dev/null || true
    CINEMA="$(sed -n 's/^@cinema|//p' "$ISSUES.app")"
    [ -n "$CINEMA" ] && echo "$CINEMA" > "$ST/cinema"
    SUMMARY="$(sed -n 's/^@sum|//p' "$ISSUES.app")"
    CLOSE_DATE="$(sed -n 's/^@closing|\([^|]*\)|.*/\1/p' "$ISSUES.app")"
    CLOSE_READY="$(sed -n 's/^@closing|[^|]*|//p' "$ISSUES.app")"
    grep -v '^@' "$ISSUES.app" >> "$ISSUES" || true
    rm -f "$ISSUES.app"
  else
    CINEMA="$(cat "$ST/cinema" 2>/dev/null || true)"
    upd=0
    # Semasa pasang.sh sedang kemas kini, app memang restart sebentar.
    if [ -e /run/scanpesan-updating ] && [ $(( NOW - $(stat -c %Y /run/scanpesan-updating) )) -lt 900 ]; then upd=1; fi
    if [ "$upd" -eq 0 ]; then
      n=$(( $(cat "$ST/appfail" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$ST/appfail"
      if [ "$n" -ge 2 ]; then
        issue kritikal app "Sistem TIDAK menjawab ($n minit). Penonton tidak boleh pesan."
      fi
      if [ "$n" -eq 3 ]; then
        systemctl restart scanpesan 2>/dev/null && event "🔧 Restart automatik dibuat selepas 3 minit tidak menjawab." \
          || event "🔧 Restart automatik GAGAL. Log: journalctl -u scanpesan -n 50"
      fi
    fi
  fi

  # 2. Crash: systemd hidupkan semula app sendiri.
  local nr prev
  nr="$(systemctl show scanpesan -p NRestarts --value 2>/dev/null || echo 0)"; nr="${nr:-0}"
  prev="$(cat "$ST/nrestarts" 2>/dev/null || echo "$nr")"
  if [ "$nr" -gt "$prev" ] 2>/dev/null; then
    event "⚠️ Sistem crash dan hidup semula sendiri ($(( nr - prev )) kali). Ralat terakhir: $(journalctl -u scanpesan -n 200 --no-pager -o cat 2>/dev/null | grep -iE 'error|ralat|exception' | tail -1 | cut -c1-200)"
  fi
  echo "$nr" > "$ST/nrestarts"

  # 3. Caddy (HTTPS).
  if command -v caddy > /dev/null && ! systemctl is-active --quiet caddy; then
    issue kritikal caddy "Caddy (HTTPS) tidak berjalan. Laman tidak boleh dibuka. Cuba: sudo systemctl restart caddy"
  fi

  # 4. Laman awam boleh dibuka (setiap 5 minit; amaran selepas 2 kali gagal berturut).
  if [ -n "$URL" ] && [ $(( 10#$(date +%M) % 5 )) -eq 0 ]; then
    if curl -fsS --max-time 15 -o /dev/null "$URL/api/health"; then echo 0 > "$ST/webfail"
    else echo $(( $(cat "$ST/webfail" 2>/dev/null || echo 0) + 1 )) > "$ST/webfail"; fi
  fi
  if [ "$(cat "$ST/webfail" 2>/dev/null || echo 0)" -ge 2 ]; then
    issue kritikal web "$URL tidak boleh dibuka dari internet (semak DNS / HTTPS / Cloudflare)."
  fi

  # 5. Sijil HTTPS (sejam sekali). Caddy perbaharui sendiri; kurang 14 hari bermakna pembaharuan gagal.
  if [ -n "$URL" ] && { [ "$(date +%M)" = "07" ] || [ ! -f "$ST/certdays" ]; }; then
    local host end
    host="$(printf '%s' "$URL" | sed -E 's#^https?://##; s#/.*##')"
    end="$(echo | timeout 15 openssl s_client -servername "$host" -connect "$host:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)"
    if [ -n "$end" ]; then echo $(( ( $(date -d "$end" +%s) - NOW ) / 86400 )) > "$ST/certdays"; fi
  fi
  if [ -f "$ST/certdays" ] && [ "$(cat "$ST/certdays")" -lt 14 ]; then
    issue amaran cert "Sijil HTTPS tamat dalam $(cat "$ST/certdays") hari dan belum diperbaharui. Semak: journalctl -u caddy -n 50"
  fi

  # 6. Disk dan RAM.
  local disk mem
  disk="$(df -P "$APP" 2>/dev/null | awk 'NR==2 {gsub("%","",$5); print $5}')"
  if [ -n "$disk" ]; then
    if [ "$disk" -ge 90 ]; then issue kritikal disk "Disk server ${disk}% penuh. Pesanan boleh gagal disimpan."
    elif [ "$disk" -ge 80 ]; then issue amaran disk "Disk server ${disk}% penuh."; fi
  fi
  mem="$(awk '/MemTotal/ {t=$2} /MemAvailable/ {a=$2} END {if (t) print int(a*100/t)}' /proc/meminfo)"
  if [ -n "$mem" ] && [ "$mem" -lt 8 ]; then issue amaran ram "RAM server hampir habis (tinggal ${mem}%)."; fi

  # 7. Backup malam.
  if [ "$MODE" = telegram ] || [ "$MODE" = rclone ]; then
    local last ts
    last="$(grep ' OK ' "$BLOG" 2>/dev/null | tail -1 | cut -c1-19)"
    if [ -n "$last" ]; then
      ts="$(date -d "$last" +%s 2>/dev/null || echo "$NOW")"
      if [ $(( NOW - ts )) -gt $(( 26 * 3600 )) ]; then issue amaran backup "Backup terakhir berjaya: $last (lebih 26 jam lalu). Semak: sudo bash $APP/pasang/linux/backup-luar.sh status"; fi
    fi
  fi
}

icon() { [ "$1" = kritikal ] && echo "🔴" || echo "🟠"; }
mins() { echo $(( ( NOW - $1 ) / 60 )); }

run() {
  collect
  local msg="" level key text f since last lvl old every pending
  pending="$(mktemp)"
  # Masalah baru / peringatan.
  while IFS='|' read -r level key text; do
    [ -n "$key" ] || continue
    f="$ST/k_$key"
    if [ ! -f "$f" ]; then
      msg+="$(icon "$level") ${text}"$'\n\n'
      printf 'set|%s|%s|%s|%s|%s\n' "$key" "$NOW" "$NOW" "$level" "$text" >> "$pending"
    else
      IFS='|' read -r since last lvl old < "$f"
      every=3600; [ "$level" = kritikal ] && every=900
      if [ $(( NOW - last )) -ge "$every" ]; then
        msg+="⏰ Masih berlaku (sejak $(mins "$since") minit): ${text}"$'\n\n'
        printf 'set|%s|%s|%s|%s|%s\n' "$key" "$since" "$NOW" "$level" "$text" >> "$pending"
      fi
    fi
  done < "$ISSUES"
  # Selesai.
  for f in "$ST"/k_*; do
    [ -f "$f" ] || continue
    key="${f##*/k_}"
    if ! cut -d'|' -f2 "$ISSUES" | grep -qx "$key"; then
      IFS='|' read -r since last lvl old < "$f"
      msg+="✅ Selesai (selepas $(mins "$since") minit): ${old}"$'\n\n'
      printf 'rm|%s\n' "$key" >> "$pending"
    fi
  done
  while IFS= read -r e; do msg+="${e}"$'\n\n'; done < "$EVENTS"

  if [ -n "$msg" ]; then
    local quiet=0
    [ "$(cat "$ST/senyap" 2>/dev/null || echo 0)" -gt "$NOW" ] && quiet=1
    if [ "$quiet" -eq 0 ]; then
      send "🛎️ JustScan${CINEMA:+ · $CINEMA}"$'\n\n'"${msg%$'\n\n'}" || { rm -f "$pending"; return 1; }
    fi
  fi
  # Simpan keadaan hanya selepas mesej berjaya dihantar (jika gagal, cuba lagi minit depan).
  while IFS='|' read -r op key a b c d; do
    case "$op" in
      set) printf '%s|%s|%s|%s\n' "$a" "$b" "$c" "$d" > "$ST/k_$key" ;;
      rm) rm -f "$ST/k_$key" ;;
    esac
  done < "$pending"
  rm -f "$pending"
  closing_report
}

# Laporan penutupan harian: selepas operasi tutup (app tentukan bila "sedia"), hantar teks + PDF sekali sehari.
closing_report() {
  [ -n "$CLOSE_DATE" ] && [ "$CLOSE_READY" = true ] || return 0
  [ "$(cat "$ST/closing" 2>/dev/null)" = "$CLOSE_DATE" ] && return 0
  local key text pdf n status
  key="$(cat "$APP/data/health.key" 2>/dev/null || true)"
  text="$(curl -fsS --max-time 20 -H "x-health-key: $key" "http://127.0.0.1:$PORT/api/health/closing?date=$CLOSE_DATE" \
    | node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>process.stdout.write(JSON.parse(s).text))' 2>/dev/null)" || return 1
  [ -n "$text" ] || return 1
  n="$(grep -c . "$ISSUES" || true)"
  status="Status sistem sekarang: $([ "$n" -eq 0 ] && echo 'semua OK ✅' || echo "$n masalah aktif ⚠️")"
  pdf="$(mktemp --suffix=.pdf)"
  if curl -fsS --max-time 60 -H "x-health-key: $key" -o "$pdf" "http://127.0.0.1:$PORT/api/health/closing.pdf?date=$CLOSE_DATE" \
    && send "${text}"$'\n'"${status}" \
    && send_doc "$pdf" "Laporan_Penutupan_${CLOSE_DATE}.pdf" "📄 Laporan penutupan ${CINEMA:+$CINEMA · }$CLOSE_DATE"; then
    echo "$CLOSE_DATE" > "$ST/closing"
  fi
  rm -f "$pdf"
}

install_timer() {
  cat > /etc/systemd/system/scanpesan-pantau.service <<EOF
[Unit]
Description=JustScan pemantau (amaran Telegram)

[Service]
Type=oneshot
Environment=APP=$APP
ExecStart=/bin/bash $APP/pasang/linux/pantau.sh
EOF
  cat > /etc/systemd/system/scanpesan-pantau.timer <<EOF
[Unit]
Description=JustScan pemantau setiap minit

[Timer]
OnCalendar=*-*-* *:*:30
AccuracySec=5s
Persistent=false

[Install]
WantedBy=timers.target
EOF
  systemctl daemon-reload
  systemctl enable --now scanpesan-pantau.timer > /dev/null 2>&1
}

case "${1:-}" in
  "") run ;;
  pasang)
    [ "$MODE" = telegram ] || { echo "Sediakan bot Telegram dahulu: sudo bash $APP/pasang/linux/backup-luar.sh telegram"; exit 1; }
    first=0; [ -f /etc/systemd/system/scanpesan-pantau.timer ] || first=1
    install_timer
    echo "Pemantauan Telegram aktif (setiap minit)."
    if [ "$first" -eq 1 ] || [ "${2:-}" != "--senyap" ]; then
      send "✅ Pemantauan JustScan dihidupkan. Bot ini akan beritahu bila sistem bermasalah, bila pulih, dan hantar laporan penutupan (teks + PDF) selepas operasi tutup setiap hari." || true
    fi ;;
  uji)
    collect
    n="$(grep -c . "$ISSUES" || true)"
    body="🧪 Ujian amaran JustScan${CINEMA:+ · $CINEMA}: bot berfungsi."$'\n\n'
    if [ "$n" -eq 0 ]; then body+="Keadaan sekarang: semua OK ✅"
    else body+="Masalah aktif:"$'\n'"$(while IFS='|' read -r l k t; do echo "$(icon "$l") $t"; done < "$ISSUES")"; fi
    [ -n "$SUMMARY" ] && body+=$'\n\n'"24 jam lepas:"$'\n'"$SUMMARY"
    send "$body" && echo "Mesej ujian dihantar." ;;
  status)
    collect
    if [ -s "$ISSUES" ]; then while IFS='|' read -r l k t; do echo "$(icon "$l") [$k] $t"; done < "$ISSUES"; else echo "Semua OK ✅"; fi
    [ -n "$SUMMARY" ] && printf '\n24 jam lepas:\n%s\n' "$SUMMARY"
    systemctl list-timers scanpesan-pantau.timer --no-pager 2>/dev/null | head -2 || true ;;
  senyap)
    m="${2:-60}"; echo $(( NOW + m * 60 )) > "$ST/senyap"; echo "Amaran disenyapkan $m minit." ;;
  buang)
    systemctl disable --now scanpesan-pantau.timer 2>/dev/null || true
    rm -f /etc/systemd/system/scanpesan-pantau.{service,timer}; systemctl daemon-reload
    echo "Pemantauan dihentikan." ;;
  *) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
