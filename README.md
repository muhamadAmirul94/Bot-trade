# Bot-trade: EA XAUUSD (MetaTrader 5)

Expert Advisor `MQL5/Experts/XAUUSD_TrendRSI.mq5`: bot untuk trade emas (XAUUSD) di MT5.

## Strategi

Isyarat dikira **sekali setiap bar baru**, menggunakan bar yang sudah tutup (default H1).

| | BUY | SELL |
|---|---|---|
| Trend | Harga tutup > EMA200 **dan** EMA50 > EMA200 | Harga tutup < EMA200 **dan** EMA50 < EMA200 |
| Entry | RSI(14) naik semula melepasi **40** (selepas pullback) | RSI(14) turun semula melepasi **60** |
| Stop loss | 1.5 × ATR(14) | 1.5 × ATR(14) |
| Take profit | 3.0 × ATR(14) (nisbah 1:2) | 3.0 × ATR(14) |

Pengurusan posisi:
- **Breakeven**: SL dipindah ke harga masuk bila untung ≥ 1 × ATR.
- **Trailing stop**: SL mengikut harga pada jarak 1.5 × ATR.

## Kawalan risiko

- Saiz lot dikira supaya rugi pada SL = **1% baki akaun** (atau guna lot tetap).
- Jika lot yang dikira lebih kecil daripada lot minimum broker, trade **dilangkau** (bukan dibundarkan ke atas).
- Tiada trade baru jika rugi hari ini (tutup + terapung) ≥ **3%**.
- Tidak trade jika spread > $0.50, di luar jam 08:00–20:00 (waktu server), atau Jumaat selepas 18:00.
- Maksimum 1 posisi serentak (boleh ubah).

## Cara pasang

1. Buka MT5 → **File → Open Data Folder**.
2. Salin `XAUUSD_TrendRSI.mq5` ke dalam folder `MQL5/Experts/`.
3. Buka **MetaEditor** (F4), buka fail tersebut, tekan **Compile** (F7).
4. Di MT5, buka chart **XAUUSD** (nama simbol broker mungkin `XAUUSDm`, `GOLD`, dll.).
5. Seret EA dari Navigator ke chart, tandakan **Allow Algo Trading**, dan hidupkan butang **Algo Trading** di toolbar.

## Backtest dulu (wajib)

1. **View → Strategy Tester** (Ctrl+R).
2. Expert: `XAUUSD_TrendRSI`, Symbol: XAUUSD, Timeframe: H1.
3. Modelling: **Every tick based on real ticks** (paling tepat).
4. Uji sekurang-kurangnya 2–3 tahun data, kemudian uji di **akaun demo** beberapa minggu sebelum guna wang sebenar.

## Parameter penting

| Input | Default | Maksud |
|---|---|---|
| `InpTimeframe` | H1 | Timeframe isyarat (tidak bergantung pada timeframe chart) |
| `InpRiskPercent` | 1.0 | % baki akaun dirisikokan setiap trade |
| `InpFixedLot` | 0 | Jika > 0, guna lot tetap dan abaikan % risiko |
| `InpSL_ATR` / `InpTP_ATR` | 1.5 / 3.0 | Jarak SL/TP dalam gandaan ATR |
| `InpMaxSpread` | 0.50 | Spread maksimum dalam harga (USD) |
| `InpMaxDailyLossPct` | 3.0 | Had rugi harian (%), 0 = off |
| `InpStartHour` / `InpEndHour` | 8 / 20 | Jam trading (waktu **server broker**, bukan waktu Malaysia) |
| `InpMagic` | 20261115 | Tukar jika guna EA ini pada lebih dari satu chart |

## Amaran

Trading emas dengan leverage berisiko tinggi. Prestasi backtest tidak menjamin keuntungan masa depan.
Guna akaun demo dahulu dan jangan risikokan wang yang anda tidak mampu rugi.
