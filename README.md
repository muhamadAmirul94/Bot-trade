# Bot-trade: EA XAUUSD (MetaTrader 5)

Dua Expert Advisor untuk trade emas (XAUUSD) di MT5:

| EA | Gaya | Fail |
|---|---|---|
| **Trend RSI** | Swing/intraday H1, 1 posisi, risiko % | `MQL5/Experts/XAUUSD_TrendRSI.mq5` |
| **SMC Scalper** | Scalping M3/M6, layering, urus basket | `MQL5/Experts/XAUUSD_SMC_Scalper.mq5` |

Kedua-dua EA guna magic number berbeza, jadi boleh diuji berasingan.

---

## EA 1: Trend RSI

### Strategi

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

### Kawalan risiko

- Saiz lot dikira supaya rugi pada SL = **1% baki akaun** (atau guna lot tetap).
- Jika lot yang dikira lebih kecil daripada lot minimum broker, trade **dilangkau** (bukan dibundarkan ke atas).
- Tiada trade baru jika rugi hari ini (tutup + terapung) ≥ **3%**.
- Tidak trade jika spread > $0.50, di luar jam 08:00–20:00 (waktu server), atau Jumaat selepas 18:00.
- Maksimum 1 posisi serentak (boleh ubah).

## Cara pasang (kedua-dua EA)

1. Buka MT5 → **File → Open Data Folder**.
2. Salin fail `.mq5` ke dalam folder `MQL5/Experts/`.
3. Buka **MetaEditor** (F4), buka fail tersebut, tekan **Compile** (F7).
4. Di MT5, buka chart **XAUUSD** (nama simbol broker mungkin `XAUUSDm`, `GOLD`, dll.).
5. Seret EA dari Navigator ke chart, tandakan **Allow Algo Trading**, dan hidupkan butang **Algo Trading** di toolbar.

## Backtest dulu (wajib)

1. **View → Strategy Tester** (Ctrl+R).
2. Expert: pilih EA, Symbol: XAUUSD. Timeframe chart tidak penting (EA guna timeframe dalam setting).
3. Modelling: **Every tick based on real ticks** (paling tepat).
4. Uji sekurang-kurangnya 2–3 tahun data, kemudian uji di **akaun demo** beberapa minggu sebelum guna wang sebenar.

## Parameter penting (Trend RSI)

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

---

## EA 2: SMC Scalper

### Strategi
1. **Struktur (M6):** cari swing high/low. Bila harga tutup melepasi swing (**Break of Structure**), EA tandakan **order block**: candle berlawanan terakhir di titik mula impuls. Zon dilukis di chart (hijau = buy, merah = sell).
2. **Trigger (M3):** bila harga masuk zon dan tutup semula di dalam/atasnya, **Stochastic (5,3,3)** mesti cross keluar dari oversold (buy) / overbought (sell). Stochastic M6 mesti sehala.
3. **Layering:** layer 1 masuk terus (market), layer lain jadi **limit order** yang dijarakkan sehingga tepi jauh zon.
4. **SL** = tepi zon ± **$3 buffer** (sama untuk semua layer). **TP** = hujung impuls (sasaran thesis), atau minimum 1R.
5. Satu basket sahaja setiap zon. Tiada "force entry". Jika tiada setup, EA tunggu.

### Pengurusan basket
- **Tutup semua** bila untung basket ≥ `InpBasketTP_USD`.
- **Cutloss semua** bila rugi terapung ≥ `InpMaxBasketLossPct` % baki.
- Sebelum buka, EA kira rugi jika **semua layer kena SL**. Jika melebihi had, EA kurangkan layer. Jika 2 layer pun masih melebihi had, setup dilangkau.
- Pending order dipadam bila basket tamat atau selepas 90 minit.

### Default untuk modal bawah $500

| Input | Default | Prompt TikTok | Kenapa diubah |
|---|---|---|---|
| `InpLotPerLayer` | 0.01 | 0.10 | 0.10 × 10 layer = 1 lot, iaitu $100 setiap $1 pergerakan emas |
| `InpLayers` | 5 | 2–10 | Boleh naik ke 10, tapi had risiko tetap dikuatkuasakan |
| `InpBasketTP_USD` | 5 | 50–100 | Diskalakan ikut lot 0.01 |
| `InpMaxBasketLossPct` | 10 | 30 | Rugi 30% perlukan untung 43% untuk pulih |
| `InpSLBuffer` | 3.0 | $3 | Sama |
| `InpMaxSpread` | 0.40 | – | Scalping sangat sensitif pada spread |

Bila modal bertambah, naikkan `InpLotPerLayer` dan `InpBasketTP_USD` bersama-sama, contohnya 0.02 lot dengan $10.

## Amaran

Trading emas dengan leverage berisiko tinggi. Prestasi backtest tidak menjamin keuntungan masa depan.
Guna akaun demo dahulu dan jangan risikokan wang yang anda tidak mampu rugi.
