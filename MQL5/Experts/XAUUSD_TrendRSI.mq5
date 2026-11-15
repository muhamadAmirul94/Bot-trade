//+------------------------------------------------------------------+
//|                                             XAUUSD_TrendRSI.mq5  |
//|  EA XAUUSD: trend EMA 50/200 + pullback RSI, SL/TP berasaskan ATR|
//+------------------------------------------------------------------+
#property copyright "Bot-trade"
#property version   "1.00"
#property description "XAUUSD: ikut trend EMA 50/200, entry bila RSI pulih dari pullback."
#property description "SL/TP ikut ATR, saiz lot ikut % risiko, breakeven + trailing stop."

#include <Trade/Trade.mqh>

//--- Input ----------------------------------------------------------
input group "=== Umum ==="
input ENUM_TIMEFRAMES InpTimeframe = PERIOD_H1;      // Timeframe isyarat
input long            InpMagic     = 20261115;       // Magic number
input string          InpComment   = "XAU_TrendRSI"; // Komen order

input group "=== Strategi ==="
input int    InpFastEMA   = 50;    // EMA laju
input int    InpSlowEMA   = 200;   // EMA perlahan (penapis trend)
input int    InpRSIPeriod = 14;    // Tempoh RSI
input double InpRSIBuy    = 40.0;  // BUY: RSI naik semula melepasi tahap ini
input double InpRSISell   = 60.0;  // SELL: RSI turun semula melepasi tahap ini
input int    InpATRPeriod = 14;    // Tempoh ATR

input group "=== Risiko ==="
input double InpRiskPercent     = 1.0;  // Risiko per trade (% baki akaun)
input double InpFixedLot        = 0.0;  // Lot tetap (>0 = abaikan % risiko)
input double InpSL_ATR          = 1.5;  // Stop loss = ATR x nilai ini
input double InpTP_ATR          = 3.0;  // Take profit = ATR x nilai ini
input double InpMaxSpread       = 0.50; // Spread maksimum (dalam harga, cth 0.50 = $0.50)
input double InpMaxDailyLossPct = 3.0;  // Henti trade hari ini jika rugi >= % ini (0 = off)
input int    InpMaxPositions    = 1;    // Bilangan posisi maksimum serentak

input group "=== Pengurusan posisi ==="
input bool   InpUseBreakeven = true; // Guna breakeven
input double InpBE_ATR       = 1.0;  // Pindah SL ke harga masuk bila untung >= ATR x nilai ini
input bool   InpUseTrailing  = true; // Guna trailing stop
input double InpTrail_ATR    = 1.5;  // Jarak trailing = ATR x nilai ini

input group "=== Masa (waktu server broker) ==="
input bool InpUseSession   = true; // Hadkan masa trading
input int  InpStartHour    = 8;    // Jam mula (0-23)
input int  InpEndHour      = 20;   // Jam tamat (0-23)
input bool InpNoFridayLate = true; // Jangan buka trade lewat Jumaat
input int  InpFridayHour   = 18;   // Jam had Jumaat

//--- Global ---------------------------------------------------------
CTrade   trade;
int      hFast = INVALID_HANDLE, hSlow = INVALID_HANDLE;
int      hRSI  = INVALID_HANDLE, hATR  = INVALID_HANDLE;
datetime g_lastBar = 0;

//+------------------------------------------------------------------+
int OnInit()
{
   if(InpFastEMA <= 0 || InpSlowEMA <= InpFastEMA)
   {
      Print("Input salah: EMA perlahan mesti lebih besar daripada EMA laju.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(InpSL_ATR <= 0 || InpTP_ATR <= 0 || (InpFixedLot <= 0 && InpRiskPercent <= 0))
   {
      Print("Input salah: SL/TP ATR dan risiko mesti > 0.");
      return INIT_PARAMETERS_INCORRECT;
   }

   string sym = _Symbol;
   StringToUpper(sym);
   if(StringFind(sym, "XAU") < 0 && StringFind(sym, "GOLD") < 0)
      Print("Amaran: EA ini direka untuk XAUUSD, tetapi chart ialah ", _Symbol);

   hFast = iMA(_Symbol, InpTimeframe, InpFastEMA, 0, MODE_EMA, PRICE_CLOSE);
   hSlow = iMA(_Symbol, InpTimeframe, InpSlowEMA, 0, MODE_EMA, PRICE_CLOSE);
   hRSI  = iRSI(_Symbol, InpTimeframe, InpRSIPeriod, PRICE_CLOSE);
   hATR  = iATR(_Symbol, InpTimeframe, InpATRPeriod);
   if(hFast == INVALID_HANDLE || hSlow == INVALID_HANDLE ||
      hRSI == INVALID_HANDLE  || hATR == INVALID_HANDLE)
   {
      Print("Gagal mencipta indikator. Ralat: ", GetLastError());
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
   if(hFast != INVALID_HANDLE) IndicatorRelease(hFast);
   if(hSlow != INVALID_HANDLE) IndicatorRelease(hSlow);
   if(hRSI  != INVALID_HANDLE) IndicatorRelease(hRSI);
   if(hATR  != INVALID_HANDLE) IndicatorRelease(hATR);
}

//+------------------------------------------------------------------+
void OnTick()
{
   // Proses sekali sahaja setiap bar baru (isyarat guna bar yang sudah tutup)
   datetime barTime = iTime(_Symbol, InpTimeframe, 0);
   if(barTime == 0 || barTime == g_lastBar)
      return;

   double fast[], slow[], rsi[], atr[], close[];
   if(!GetBuffer(hFast, 3, fast) || !GetBuffer(hSlow, 3, slow) ||
      !GetBuffer(hRSI, 3, rsi)   || !GetBuffer(hATR, 3, atr))
      return; // indikator belum siap, cuba lagi tick seterusnya

   ArraySetAsSeries(close, true);
   if(CopyClose(_Symbol, InpTimeframe, 0, 3, close) != 3)
      return;

   g_lastBar = barTime;

   ManagePositions(atr[1]);

   if(CountPositions() >= InpMaxPositions) return;
   if(!InTradingTime())                    return;
   if(DailyLossReached())                  return;

   // Index 1 = bar terakhir yang tutup, index 2 = bar sebelumnya
   bool upTrend   = close[1] > slow[1] && fast[1] > slow[1];
   bool downTrend = close[1] < slow[1] && fast[1] < slow[1];

   bool buySignal  = upTrend   && rsi[2] < InpRSIBuy  && rsi[1] >= InpRSIBuy;
   bool sellSignal = downTrend && rsi[2] > InpRSISell && rsi[1] <= InpRSISell;

   if(buySignal)       OpenTrade(ORDER_TYPE_BUY,  atr[1]);
   else if(sellSignal) OpenTrade(ORDER_TYPE_SELL, atr[1]);
}

//+------------------------------------------------------------------+
bool GetBuffer(const int handle, const int count, double &buf[])
{
   ArraySetAsSeries(buf, true);
   return CopyBuffer(handle, 0, 0, count, buf) == count;
}

//+------------------------------------------------------------------+
double MinStopDistance()
{
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   long   level = SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL);
   return (double)(level + 1) * point;
}

//+------------------------------------------------------------------+
void OpenTrade(const ENUM_ORDER_TYPE type, const double atrValue)
{
   MqlTick tick;
   if(!SymbolInfoTick(_Symbol, tick)) return;

   double spread = tick.ask - tick.bid;
   if(InpMaxSpread > 0 && spread > InpMaxSpread)
   {
      PrintFormat("Isyarat diabaikan: spread %.2f > had %.2f", spread, InpMaxSpread);
      return;
   }

   int    digits  = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double minDist = MinStopDistance();
   double slDist  = MathMax(atrValue * InpSL_ATR, minDist);
   double tpDist  = MathMax(atrValue * InpTP_ATR, minDist);

   bool   isBuy = (type == ORDER_TYPE_BUY);
   double price = isBuy ? tick.ask : tick.bid;
   double sl    = NormalizeDouble(isBuy ? price - slDist : price + slDist, digits);
   double tp    = NormalizeDouble(isBuy ? price + tpDist : price - tpDist, digits);

   double lots = CalcLots(type, price, sl);
   if(lots <= 0) return;

   double margin = 0;
   if(OrderCalcMargin(type, _Symbol, lots, price, margin) &&
      margin > AccountInfoDouble(ACCOUNT_MARGIN_FREE))
   {
      PrintFormat("Margin tidak cukup untuk %.2f lot (perlu %.2f)", lots, margin);
      return;
   }

   bool ok = isBuy ? trade.Buy(lots, _Symbol, price, sl, tp, InpComment)
                   : trade.Sell(lots, _Symbol, price, sl, tp, InpComment);
   uint rc = trade.ResultRetcode();
   if(!ok || (rc != TRADE_RETCODE_DONE && rc != TRADE_RETCODE_PLACED))
      PrintFormat("Order gagal: %u %s", rc, trade.ResultRetcodeDescription());
   else
      PrintFormat("%s %.2f lot @ %.2f  SL %.2f  TP %.2f",
                  isBuy ? "BUY" : "SELL", lots, price, sl, tp);
}

//+------------------------------------------------------------------+
double CalcLots(const ENUM_ORDER_TYPE type, const double price, const double sl)
{
   double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double step   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(step <= 0) step = minLot;

   double lots;
   if(InpFixedLot > 0)
      lots = InpFixedLot;
   else
   {
      double riskMoney  = AccountInfoDouble(ACCOUNT_BALANCE) * InpRiskPercent / 100.0;
      double lossPerLot = 0;
      if(!OrderCalcProfit(type, _Symbol, 1.0, price, sl, lossPerLot) || lossPerLot >= 0)
      {
         Print("Gagal mengira nilai risiko per lot.");
         return 0;
      }
      lots = riskMoney / MathAbs(lossPerLot);
   }

   lots = MathFloor(lots / step + 1e-9) * step;
   if(lots < minLot)
   {
      PrintFormat("Lot dikira (%.4f) < lot minimum (%.2f). Trade dilangkau supaya risiko tidak melebihi had.",
                  lots, minLot);
      return 0;
   }
   lots = MathMin(lots, maxLot);

   int volDigits = (int)MathMax(0, MathRound(-MathLog10(step)));
   return NormalizeDouble(lots, volDigits);
}

//+------------------------------------------------------------------+
bool IsOurPosition()
{
   return PositionGetString(POSITION_SYMBOL) == _Symbol &&
          PositionGetInteger(POSITION_MAGIC) == InpMagic;
}

//+------------------------------------------------------------------+
int CountPositions()
{
   int count = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
      if(PositionGetTicket(i) > 0 && IsOurPosition())
         count++;
   return count;
}

//+------------------------------------------------------------------+
void ManagePositions(const double atrValue)
{
   if(!InpUseBreakeven && !InpUseTrailing) return;

   double point   = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   int    digits  = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double minDist = MinStopDistance();
   double bid     = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask     = SymbolInfoDouble(_Symbol, SYMBOL_ASK);

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !IsOurPosition()) continue;

      double open = PositionGetDouble(POSITION_PRICE_OPEN);
      double sl   = PositionGetDouble(POSITION_SL);
      double tp   = PositionGetDouble(POSITION_TP);
      bool   isBuy = PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY;

      if(isBuy)
      {
         double profitDist = bid - open;
         double newSL = sl;
         if(InpUseBreakeven && profitDist >= atrValue * InpBE_ATR && newSL < open)
            newSL = open;
         if(InpUseTrailing && profitDist >= atrValue * InpTrail_ATR)
            newSL = MathMax(newSL, bid - atrValue * InpTrail_ATR);
         newSL = NormalizeDouble(newSL, digits);

         if(newSL > sl + point && bid - newSL >= minDist)
            if(!trade.PositionModify(ticket, newSL, tp))
               PrintFormat("Gagal ubah SL #%I64u: %s", ticket, trade.ResultRetcodeDescription());
      }
      else
      {
         double profitDist = open - ask;
         double curSL = (sl == 0) ? DBL_MAX : sl;
         double newSL = curSL;
         if(InpUseBreakeven && profitDist >= atrValue * InpBE_ATR && newSL > open)
            newSL = open;
         if(InpUseTrailing && profitDist >= atrValue * InpTrail_ATR)
            newSL = MathMin(newSL, ask + atrValue * InpTrail_ATR);
         if(newSL == DBL_MAX) continue;
         newSL = NormalizeDouble(newSL, digits);

         if(newSL < curSL - point && newSL - ask >= minDist)
            if(!trade.PositionModify(ticket, newSL, tp))
               PrintFormat("Gagal ubah SL #%I64u: %s", ticket, trade.ResultRetcodeDescription());
      }
   }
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
   return dt.hour >= InpStartHour || dt.hour < InpEndHour; // sesi melepasi tengah malam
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

   double floatingPL = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
      if(PositionGetTicket(i) > 0 && IsOurPosition())
         floatingPL += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);

   double startBalance = AccountInfoDouble(ACCOUNT_BALANCE) - closedPL;
   double limit        = startBalance * InpMaxDailyLossPct / 100.0;
   if(closedPL + floatingPL <= -limit)
   {
      PrintFormat("Had rugi harian dicapai (%.2f). Tiada trade baru hari ini.", closedPL + floatingPL);
      return true;
   }
   return false;
}
//+------------------------------------------------------------------+
