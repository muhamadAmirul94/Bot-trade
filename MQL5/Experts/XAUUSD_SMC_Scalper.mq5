//+------------------------------------------------------------------+
//|                                          XAUUSD_SMC_Scalper.mq5  |
//|  Scalper XAUUSD: SMC ringkas (BOS + order block) di M6,          |
//|  trigger Stochastic M3, layering dalam zon, urus basket.         |
//+------------------------------------------------------------------+
#property copyright "Bot-trade"
#property version   "1.00"
#property description "SMC ringkas: Break of Structure + order block di M6, trigger Stochastic M3."
#property description "Layering dalam zon, SL = tepi zon + buffer, tutup basket ikut USD, had rugi basket %."

#include <Trade/Trade.mqh>

//--- Input ----------------------------------------------------------
input group "=== Umum ==="
input long   InpMagic   = 20261116;  // Magic number (beza dengan EA lain)
input string InpComment = "XAU_SMC"; // Komen order

input group "=== Struktur SMC ==="
input ENUM_TIMEFRAMES InpStructTF    = PERIOD_M6; // Timeframe struktur
input int             InpSwingLen    = 3;         // Bar kiri/kanan untuk swing high/low
input int             InpStructBars  = 150;       // Bilangan bar dianalisis
input int             InpOBLookback  = 10;        // Cari order block sejauh ini dari titik mula impuls
input int             InpZoneMaxBars = 40;        // Zon luput selepas N bar (timeframe struktur)

input group "=== Trigger entry (Stochastic) ==="
input ENUM_TIMEFRAMES InpEntryTF     = PERIOD_M3; // Timeframe entry
input int    InpStochK       = 5;    // Stochastic %K
input int    InpStochD       = 3;    // Stochastic %D
input int    InpStochSlowing = 3;    // Stochastic slowing
input double InpStochLow     = 20;   // Tahap oversold
input double InpStochHigh    = 80;   // Tahap overbought
input bool   InpStructStochConfirm = true; // Stochastic timeframe struktur mesti sehala

input group "=== Layering ==="
input double InpLotPerLayer      = 0.01; // Lot setiap layer
input int    InpLayers           = 5;    // Bilangan layer (2-10)
input double InpMinLayerGap      = 0.50; // Jarak minimum antara layer (USD harga)
input int    InpPendingExpiryMin = 90;   // Padam pending order selepas N minit

input group "=== SL / TP / Basket ==="
input double InpSLBuffer         = 3.0;  // SL = tepi zon +/- buffer ini (USD harga)
input double InpMinRR            = 1.0;  // TP minimum = RR x jarak SL (jika sasaran swing terlalu dekat)
input double InpBasketTP_USD     = 5.0;  // Tutup semua bila untung basket >= USD ini (0 = off)
input double InpMaxBasketLossPct = 10.0; // Had rugi basket (% baki): cutloss + had risiko semasa buka
input double InpMaxDailyLossPct  = 10.0; // Tiada trade baru jika rugi hari ini >= % ini (0 = off)
input double InpMaxSpread        = 0.40; // Spread maksimum (USD harga)

input group "=== Masa (waktu server broker) ==="
input bool InpUseSession   = true; // Hadkan masa trading
input int  InpStartHour    = 8;    // Jam mula (0-23)
input int  InpEndHour      = 20;   // Jam tamat (0-23)
input bool InpNoFridayLate = true; // Jangan buka trade lewat Jumaat
input int  InpFridayHour   = 18;   // Jam had Jumaat

//--- Global ---------------------------------------------------------
#define ZONE_OBJ "XAUSMC_zone"

CTrade   trade;
int      hStochEntry  = INVALID_HANDLE;
int      hStochStruct = INVALID_HANDLE;
datetime g_lastStructBar = 0;
datetime g_lastEntryBar  = 0;

int      g_zoneDir     = 0;     // 1 = buy zone, -1 = sell zone, 0 = tiada
double   g_zoneLow     = 0;
double   g_zoneHigh    = 0;
double   g_target      = 0;     // sasaran TP (hujung impuls)
datetime g_zoneStart   = 0;     // masa candle order block
datetime g_zoneCreated = 0;     // masa bar BOS
bool     g_zoneUsed    = false;
bool     g_hadPositions = false;

//+------------------------------------------------------------------+
int OnInit()
{
   if(InpLayers < 2 || InpLayers > 10)
   {
      Print("Input salah: bilangan layer mesti 2 hingga 10.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(InpSwingLen < 1 || InpStructBars < 4 * InpSwingLen + 10 || InpSLBuffer < 0 || InpMinLayerGap <= 0)
   {
      Print("Input salah: semak swing/struktur/buffer/jarak layer.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(NormalizeLot(InpLotPerLayer) <= 0)
   {
      PrintFormat("Lot per layer %.2f lebih kecil daripada lot minimum broker.", InpLotPerLayer);
      return INIT_PARAMETERS_INCORRECT;
   }

   string sym = _Symbol;
   StringToUpper(sym);
   if(StringFind(sym, "XAU") < 0 && StringFind(sym, "GOLD") < 0)
      Print("Amaran: EA ini direka untuk XAUUSD, tetapi chart ialah ", _Symbol);

   hStochEntry  = iStochastic(_Symbol, InpEntryTF,  InpStochK, InpStochD, InpStochSlowing, MODE_SMA, STO_LOWHIGH);
   hStochStruct = iStochastic(_Symbol, InpStructTF, InpStochK, InpStochD, InpStochSlowing, MODE_SMA, STO_LOWHIGH);
   if(hStochEntry == INVALID_HANDLE || hStochStruct == INVALID_HANDLE)
   {
      Print("Gagal mencipta indikator Stochastic. Ralat: ", GetLastError());
      return INIT_FAILED;
   }

   trade.SetExpertMagicNumber((ulong)InpMagic);
   trade.SetTypeFillingBySymbol(_Symbol);
   trade.SetDeviationInPoints(30);
   return INIT_SUCCEEDED;
}

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   if(hStochEntry  != INVALID_HANDLE) IndicatorRelease(hStochEntry);
   if(hStochStruct != INVALID_HANDLE) IndicatorRelease(hStochStruct);
   ObjectDelete(0, ZONE_OBJ);
}

//+------------------------------------------------------------------+
void OnTick()
{
   ManageBasket(); // setiap tick: TP basket, cutloss, bersihkan pending

   datetime sb = iTime(_Symbol, InpStructTF, 0);
   if(sb != 0 && sb != g_lastStructBar && UpdateStructure())
      g_lastStructBar = sb;

   datetime eb = iTime(_Symbol, InpEntryTF, 0);
   if(eb != 0 && eb != g_lastEntryBar)
   {
      g_lastEntryBar = eb;
      CheckEntry();
   }
}

//====================================================================
//  STRUKTUR SMC
//====================================================================
bool UpdateStructure()
{
   MqlRates r[];
   ArraySetAsSeries(r, true);
   int n = CopyRates(_Symbol, InpStructTF, 0, InpStructBars, r);
   int L = InpSwingLen;
   if(n < 4 * L + 10)
      return false;

   // Semak zon sedia ada: luput atau ditembusi
   if(g_zoneDir != 0)
   {
      int age = iBarShift(_Symbol, InpStructTF, g_zoneCreated);
      if(age > InpZoneMaxBars)
         ClearZone("luput");
      else if(g_zoneDir == 1 && r[1].close < g_zoneLow)
         ClearZone("ditembusi ke bawah");
      else if(g_zoneDir == -1 && r[1].close > g_zoneHigh)
         ClearZone("ditembusi ke atas");
   }

   int shIdx = FindSwing(r, n, L, true);
   int slIdx = FindSwing(r, n, L, false);

   if(shIdx > 0 && IsFreshBreak(r, shIdx, true))
      NewZone(r, n, shIdx, 1);
   else if(slIdx > 0 && IsFreshBreak(r, slIdx, false))
      NewZone(r, n, slIdx, -1);

   return true;
}

//+------------------------------------------------------------------+
// Swing terbaru yang sudah disahkan. Bar 1 tidak termasuk dalam tetingkap
// supaya bar yang memecahkan swing tidak membatalkan swing itu sendiri.
int FindSwing(const MqlRates &r[], const int n, const int L, const bool isHigh)
{
   for(int i = L + 2; i < n - L; i++)
   {
      bool ok = true;
      for(int j = 1; j <= L && ok; j++)
      {
         if(isHigh)
            ok = r[i - j].high < r[i].high && r[i + j].high <= r[i].high;
         else
            ok = r[i - j].low > r[i].low && r[i + j].low >= r[i].low;
      }
      if(ok) return i;
   }
   return -1;
}

//+------------------------------------------------------------------+
// BOS segar: bar 1 tutup melepasi swing, dan tiada bar sebelumnya
// (selepas swing) yang sudah tutup melepasinya.
bool IsFreshBreak(const MqlRates &r[], const int idx, const bool up)
{
   double level = up ? r[idx].high : r[idx].low;
   if(up ? r[1].close <= level : r[1].close >= level)
      return false;
   for(int k = 2; k < idx; k++)
      if(up ? r[k].close > level : r[k].close < level)
         return false;
   return true;
}

//+------------------------------------------------------------------+
void NewZone(const MqlRates &r[], const int n, const int swingIdx, const int dir)
{
   // Titik mula impuls: low terendah (buy) / high tertinggi (sell) antara bar 1 dan swing
   int m = 1;
   for(int k = 1; k <= swingIdx; k++)
      if(dir == 1 ? r[k].low < r[m].low : r[k].high > r[m].high)
         m = k;

   // Order block: candle berlawanan arah terakhir pada / sebelum titik mula impuls
   int ob = -1;
   for(int k = m; k <= m + InpOBLookback && k < n; k++)
   {
      bool bearish = r[k].close < r[k].open;
      bool bullish = r[k].close > r[k].open;
      if((dir == 1 && bearish) || (dir == -1 && bullish))
      {
         ob = k;
         break;
      }
   }
   if(ob < 0) return;

   // Sasaran: hujung impuls (high tertinggi / low terendah sejak titik mula)
   double target = dir == 1 ? r[1].high : r[1].low;
   for(int k = 1; k <= m; k++)
      target = dir == 1 ? MathMax(target, r[k].high) : MathMin(target, r[k].low);

   g_zoneDir     = dir;
   g_zoneLow     = r[ob].low;
   g_zoneHigh    = r[ob].high;
   g_target      = target;
   g_zoneStart   = r[ob].time;
   g_zoneCreated = r[1].time;
   g_zoneUsed    = false;

   PrintFormat("BOS %s. Zon order block %.2f - %.2f, sasaran %.2f",
               dir == 1 ? "BULLISH" : "BEARISH", g_zoneLow, g_zoneHigh, g_target);
   DrawZone();
}

//+------------------------------------------------------------------+
void ClearZone(const string reason)
{
   if(g_zoneDir != 0)
      PrintFormat("Zon %.2f - %.2f dibuang (%s)", g_zoneLow, g_zoneHigh, reason);
   g_zoneDir = 0;
   ObjectDelete(0, ZONE_OBJ);
}

//+------------------------------------------------------------------+
void DrawZone()
{
   ObjectDelete(0, ZONE_OBJ);
   datetime t2 = g_zoneCreated + PeriodSeconds(InpStructTF) * InpZoneMaxBars;
   if(!ObjectCreate(0, ZONE_OBJ, OBJ_RECTANGLE, 0, g_zoneStart, g_zoneHigh, t2, g_zoneLow))
      return;
   ObjectSetInteger(0, ZONE_OBJ, OBJPROP_COLOR, g_zoneDir == 1 ? clrSeaGreen : clrIndianRed);
   ObjectSetInteger(0, ZONE_OBJ, OBJPROP_FILL, true);
   ObjectSetInteger(0, ZONE_OBJ, OBJPROP_BACK, true);
   ObjectSetInteger(0, ZONE_OBJ, OBJPROP_SELECTABLE, false);
}

//====================================================================
//  ENTRY
//====================================================================
bool GetStoch(const int handle, double &k[], double &d[])
{
   ArraySetAsSeries(k, true);
   ArraySetAsSeries(d, true);
   return CopyBuffer(handle, 0, 0, 3, k) == 3 && CopyBuffer(handle, 1, 0, 3, d) == 3;
}

//+------------------------------------------------------------------+
void CheckEntry()
{
   if(g_zoneDir == 0 || g_zoneUsed) return;
   if(CountPositions() > 0 || CountPendings() > 0) return;
   if(!InTradingTime() || DailyLossReached()) return;

   MqlRates e[];
   ArraySetAsSeries(e, true);
   if(CopyRates(_Symbol, InpEntryTF, 0, 3, e) != 3) return;

   double k[], d[];
   if(!GetStoch(hStochEntry, k, d)) return;

   double k6[], d6[];
   bool confirm = true;
   if(InpStructStochConfirm)
   {
      if(!GetStoch(hStochStruct, k6, d6)) return;
      confirm = g_zoneDir == 1 ? (k6[1] > d6[1] || k6[1] < InpStochLow)
                               : (k6[1] < d6[1] || k6[1] > InpStochHigh);
   }

   bool touched, stochOk;
   if(g_zoneDir == 1)
   {
      touched = e[1].low <= g_zoneHigh && e[1].close >= g_zoneLow;           // sentuh zon & tutup di atas
      stochOk = k[2] <= d[2] && k[1] > d[1] && MathMin(k[2], d[2]) <= InpStochLow; // cross naik dari oversold
   }
   else
   {
      touched = e[1].high >= g_zoneLow && e[1].close <= g_zoneHigh;
      stochOk = k[2] >= d[2] && k[1] < d[1] && MathMax(k[2], d[2]) >= InpStochHigh;
   }

   if(touched && stochOk && confirm)
      OpenBasket(g_zoneDir);
}

//+------------------------------------------------------------------+
void OpenBasket(const int dir)
{
   MqlTick t;
   if(!SymbolInfoTick(_Symbol, t)) return;

   double spread = t.ask - t.bid;
   if(InpMaxSpread > 0 && spread > InpMaxSpread)
   {
      PrintFormat("Setup diabaikan: spread %.2f > had %.2f", spread, InpMaxSpread);
      return;
   }

   bool   buy     = (dir == 1);
   int    digits  = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double minDist = MinStopDistance();
   double entry   = buy ? t.ask : t.bid;
   double sl      = NormalizeDouble(buy ? g_zoneLow - InpSLBuffer : g_zoneHigh + InpSLBuffer, digits);
   double slDist  = buy ? entry - sl : sl - entry;
   if(slDist < minDist)
   {
      Print("Setup diabaikan: harga sudah melepasi paras SL.");
      return;
   }

   // TP ikut thesis (hujung impuls); jika terlalu dekat guna RR minimum
   double tp = g_target;
   double reward = buy ? tp - entry : entry - tp;
   if(reward < MathMax(minDist, InpMinRR * slDist))
      tp = buy ? entry + InpMinRR * slDist : entry - InpMinRR * slDist;
   tp = NormalizeDouble(tp, digits);

   // Harga setiap layer: dari harga semasa ke arah tepi jauh zon
   double far  = buy ? g_zoneLow : g_zoneHigh;
   double span = MathMax(0.0, buy ? entry - far : far - entry);
   double gap  = MathMax(span / (InpLayers - 1), InpMinLayerGap);

   double prices[];
   int count = 0;
   ArrayResize(prices, InpLayers);
   for(int i = 0; i < InpLayers; i++)
   {
      double p = NormalizeDouble(buy ? entry - i * gap : entry + i * gap, digits);
      if((buy ? p - sl : sl - p) < minDist) break;        // terlalu dekat SL
      if(i > 0 && (buy ? t.ask - p : p - t.bid) < minDist) continue; // pending terlalu dekat harga
      prices[count++] = p;
   }

   // Had risiko: jika semua layer kena SL, rugi tidak boleh melebihi had basket
   ENUM_ORDER_TYPE type = buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double lot     = NormalizeLot(InpLotPerLayer);
   double maxRisk = AccountInfoDouble(ACCOUNT_BALANCE) * InpMaxBasketLossPct / 100.0;
   double risk    = BasketRisk(type, lot, prices, count, sl);
   while(count > 2 && risk > maxRisk)
   {
      count--;
      risk = BasketRisk(type, lot, prices, count, sl);
   }
   if(count < 2)
   {
      Print("Setup diabaikan: zon tidak muat minimum 2 layer.");
      return;
   }
   if(risk < 0 || risk > maxRisk)
   {
      PrintFormat("Setup diabaikan: risiko 2 layer (%.2f USD) melebihi had basket (%.2f USD). Kecilkan lot.",
                  risk, maxRisk);
      return;
   }

   double margin = 0;
   if(OrderCalcMargin(type, _Symbol, lot * count, entry, margin) &&
      margin > AccountInfoDouble(ACCOUNT_MARGIN_FREE))
   {
      PrintFormat("Setup diabaikan: margin tidak cukup (perlu %.2f)", margin);
      return;
   }

   bool ok = buy ? trade.Buy(lot, _Symbol, entry, sl, tp, InpComment)
                 : trade.Sell(lot, _Symbol, entry, sl, tp, InpComment);
   uint rc = trade.ResultRetcode();
   if(!ok || (rc != TRADE_RETCODE_DONE && rc != TRADE_RETCODE_PLACED))
   {
      PrintFormat("Order layer 1 gagal: %u %s", rc, trade.ResultRetcodeDescription());
      return;
   }

   for(int i = 1; i < count; i++)
      PlacePending(buy, lot, prices[i], sl, tp);

   g_zoneUsed     = true;
   g_hadPositions = true;
   PrintFormat("Basket %s dibuka: %d layer x %.2f lot, SL %.2f, TP %.2f, risiko maks %.2f USD",
               buy ? "BUY" : "SELL", count, lot, sl, tp, risk);
}

//+------------------------------------------------------------------+
void PlacePending(const bool buy, const double lot, const double price, const double sl, const double tp)
{
   bool ok = buy ? trade.BuyLimit(lot, price, _Symbol, sl, tp, ORDER_TIME_GTC, 0, InpComment)
                 : trade.SellLimit(lot, price, _Symbol, sl, tp, ORDER_TIME_GTC, 0, InpComment);
   if(!ok && trade.ResultRetcode() == TRADE_RETCODE_INVALID_FILL)
   {
      // Sesetengah broker hanya terima mod RETURN untuk pending order
      trade.SetTypeFilling(ORDER_FILLING_RETURN);
      ok = buy ? trade.BuyLimit(lot, price, _Symbol, sl, tp, ORDER_TIME_GTC, 0, InpComment)
               : trade.SellLimit(lot, price, _Symbol, sl, tp, ORDER_TIME_GTC, 0, InpComment);
      trade.SetTypeFillingBySymbol(_Symbol);
   }
   if(!ok)
      PrintFormat("Pending layer @ %.2f gagal: %s", price, trade.ResultRetcodeDescription());
}

//+------------------------------------------------------------------+
double BasketRisk(const ENUM_ORDER_TYPE type, const double lot, const double &prices[],
                  const int count, const double sl)
{
   double total = 0;
   for(int i = 0; i < count; i++)
   {
      double pl = 0;
      if(!OrderCalcProfit(type, _Symbol, lot, prices[i], sl, pl))
         return -1;
      total += MathAbs(pl);
   }
   return total;
}

//====================================================================
//  PENGURUSAN BASKET
//====================================================================
void ManageBasket()
{
   int    pos = 0;
   double pl  = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(PositionGetTicket(i) == 0 || !IsOurPosition()) continue;
      pos++;
      pl += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
   }

   if(pos > 0)
   {
      g_hadPositions = true;
      if(InpBasketTP_USD > 0 && pl >= InpBasketTP_USD)
      {
         CloseAll(StringFormat("TP basket +%.2f USD", pl));
         return;
      }
      double maxLoss = AccountInfoDouble(ACCOUNT_BALANCE) * InpMaxBasketLossPct / 100.0;
      if(InpMaxBasketLossPct > 0 && pl <= -maxLoss)
      {
         CloseAll(StringFormat("Cutloss basket %.2f USD", pl));
         return;
      }
   }
   else if(g_hadPositions)
   {
      // Basket sudah tamat (SL/TP kena): buang layer yang belum terisi
      DeletePendings();
      g_hadPositions = false;
   }

   // Padam pending order yang terlalu lama
   datetime now = TimeCurrent();
   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0 || !IsOurOrder()) continue;
      if(now - (datetime)OrderGetInteger(ORDER_TIME_SETUP) > InpPendingExpiryMin * 60)
         trade.OrderDelete(ticket);
   }
}

//+------------------------------------------------------------------+
void CloseAll(const string reason)
{
   Print("Tutup semua: ", reason);
   DeletePendings();
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !IsOurPosition()) continue;
      if(!trade.PositionClose(ticket))
         PrintFormat("Gagal tutup #%I64u: %s", ticket, trade.ResultRetcodeDescription());
   }
   g_hadPositions = (CountPositions() > 0);
}

//+------------------------------------------------------------------+
void DeletePendings()
{
   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0 || !IsOurOrder()) continue;
      if(!trade.OrderDelete(ticket))
         PrintFormat("Gagal padam order #%I64u: %s", ticket, trade.ResultRetcodeDescription());
   }
}

//====================================================================
//  UTILITI
//====================================================================
bool IsOurPosition()
{
   return PositionGetString(POSITION_SYMBOL) == _Symbol &&
          PositionGetInteger(POSITION_MAGIC) == InpMagic;
}

bool IsOurOrder()
{
   return OrderGetString(ORDER_SYMBOL) == _Symbol &&
          OrderGetInteger(ORDER_MAGIC) == InpMagic;
}

int CountPositions()
{
   int c = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
      if(PositionGetTicket(i) > 0 && IsOurPosition()) c++;
   return c;
}

int CountPendings()
{
   int c = 0;
   for(int i = OrdersTotal() - 1; i >= 0; i--)
      if(OrderGetTicket(i) > 0 && IsOurOrder()) c++;
   return c;
}

double MinStopDistance()
{
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   long   level = SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL);
   return (double)(level + 1) * point;
}

double NormalizeLot(const double lots)
{
   double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double step   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(step <= 0) step = minLot;
   if(step <= 0) return 0;

   double v = MathFloor(lots / step + 1e-9) * step;
   if(v < minLot) return 0;
   v = MathMin(v, maxLot);
   int volDigits = (int)MathMax(0, MathRound(-MathLog10(step)));
   return NormalizeDouble(v, volDigits);
}

//+------------------------------------------------------------------+
bool InTradingTime()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);

   if(dt.day_of_week == 0 || dt.day_of_week == 6) return false;
   if(InpNoFridayLate && dt.day_of_week == 5 && dt.hour >= InpFridayHour) return false;
   if(!InpUseSession) return true;

   if(InpStartHour <= InpEndHour)
      return dt.hour >= InpStartHour && dt.hour < InpEndHour;
   return dt.hour >= InpStartHour || dt.hour < InpEndHour;
}

//+------------------------------------------------------------------+
bool DailyLossReached()
{
   if(InpMaxDailyLossPct <= 0) return false;

   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   dt.hour = 0; dt.min = 0; dt.sec = 0;
   datetime dayStart = StructToTime(dt);

   double closedPL = 0;
   if(HistorySelect(dayStart, TimeCurrent() + 60))
   {
      for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
      {
         ulong deal = HistoryDealGetTicket(i);
         if(deal == 0) continue;
         if(HistoryDealGetInteger(deal, DEAL_MAGIC) != InpMagic) continue;
         if(HistoryDealGetString(deal, DEAL_SYMBOL) != _Symbol) continue;
         closedPL += HistoryDealGetDouble(deal, DEAL_PROFIT)
                   + HistoryDealGetDouble(deal, DEAL_SWAP)
                   + HistoryDealGetDouble(deal, DEAL_COMMISSION);
      }
   }

   double startBalance = AccountInfoDouble(ACCOUNT_BALANCE) - closedPL;
   if(closedPL <= -startBalance * InpMaxDailyLossPct / 100.0)
   {
      PrintFormat("Had rugi harian dicapai (%.2f USD). Tiada trade baru hari ini.", closedPL);
      return true;
   }
   return false;
}
//+------------------------------------------------------------------+
