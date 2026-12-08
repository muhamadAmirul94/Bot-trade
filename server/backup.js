// Backup pangkalan data: satu fail sehari (ditulis semula setiap jam), simpan N hari terakhir.
// BACKUP_DIR boleh dihalakan ke folder Google Drive / OneDrive supaya salinan keluar dari laptop.
const fs = require('fs');
const path = require('path');
const { localDateString } = require('./logic');

async function runBackup(db, dir, keepDays = 14, now = new Date()) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `app-${localDateString(now)}.db`);
  const tmp = `${file}.tmp`;
  await db.backup(tmp);
  fs.renameSync(tmp, file);
  const old = fs.readdirSync(dir).filter((f) => /^app-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().reverse().slice(keepDays);
  for (const f of old) fs.unlinkSync(path.join(dir, f));
  return file;
}

function scheduleBackups(db, dir, keepDays) {
  const run = () =>
    runBackup(db, dir, keepDays)
      .then((f) => console.log(`Backup disimpan: ${f}`))
      .catch((e) => console.error('Backup gagal:', e.message));
  run();
  return setInterval(run, 60 * 60 * 1000).unref();
}

module.exports = { runBackup, scheduleBackups };
