"use client"

import { useState, useEffect, useRef } from "react";
import { ArrowUp, ArrowDown, AlertTriangle, CheckCircle2, Waves } from "lucide-react";

// --- SCALPER'S CONFIGURATION ---
const AGGREGATION_INTERVAL = 3000; // Calculate delta every 3 seconds
const DIVERGENCE_LOOKBACK = 10;
const VWAP_LOOKBACK = 288; // Use 24 hours of 5m candles for a stable daily VWAP

// --- API Helper ---
const fetchKlines = async (symbol: string, interval: string, limit: number) => {
  try {
    const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
    const response = await fetch(url);
    if (!response.ok) return [];
    const data = await response.json();
    return data.map((d: any) => ({
      high: parseFloat(d[2]), low: parseFloat(d[3]),
      close: parseFloat(d[4]), volume: parseFloat(d[5]),
    }));
  } catch (error) { console.error("Kline fetch error:", error); return []; }
};

// --- VWAP Calculator ---
const calculateVWAP = (candles: any[]) => {
    if (candles.length === 0) return 0;
    let cumulativeTPV = 0;
    let cumulativeVolume = 0;
    candles.forEach(c => {
        const typicalPrice = (c.high + c.low + c.close) / 3;
        cumulativeTPV += typicalPrice * c.volume;
        cumulativeVolume += c.volume;
    });
    return cumulativeVolume > 0 ? cumulativeTPV / cumulativeVolume : 0;
};

interface DeltaState {
  barDelta: number;
  cumulativeDelta: number;
  signal: 'NONE' | 'BULLISH_DIVERGENCE_AT_VWAP' | 'BEARISH_DIVERGENCE_AT_VWAP';
  vwap: number | null;
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

export function PriceHeader() {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [analysis, setAnalysis] = useState<DeltaState>({
    barDelta: 0, cumulativeDelta: 0, signal: 'NONE', vwap: null, bias: 'NEUTRAL'
  });

  const [allSymbols, setAllSymbols] = useState<string[]>([]);
  const [searchInput, setSearchInput] = useState(symbol);
  const [filteredSymbols, setFilteredSymbols] = useState<string[]>([]);
  const [isInputFocused, setIsInputFocused] = useState(false);
  
  const barDeltaBucket = useRef(0);
  const cumulativeDeltaRef = useRef(0);
  const priceHistoryRef = useRef<number[]>([]);
  const cvdHistoryRef = useRef<number[]>([]);
  const lastPriceRef = useRef(0);

  // Effect to fetch all symbols on mount
  useEffect(() => {
    const fetchAllSymbols = async () => {
      try {
        const response = await fetch('https://api.binance.com/api/v3/exchangeInfo');
        const exchangeInfo = await response.json();
        const usdtSymbols = exchangeInfo.symbols
          .filter((s: any) => s.quoteAsset === 'USDT' && s.status === 'TRADING')
          .map((s: any) => s.symbol);
        setAllSymbols(usdtSymbols);
      } catch (error) { console.error("Failed to fetch exchange info:", error); }
    };
    fetchAllSymbols();
  }, []);

  // The single, authoritative useEffect for all symbol-related actions
  useEffect(() => {
    // 1. Immediate UI Feedback and State Reset
    setSearchInput(symbol);
    setAnalysis({ barDelta: 0, cumulativeDelta: 0, signal: 'NONE', vwap: null, bias: 'NEUTRAL' });
    
    // 2. Reset all real-time data to zero
    barDeltaBucket.current = 0;
    cumulativeDeltaRef.current = 0;
    priceHistoryRef.current = [];
    cvdHistoryRef.current = [];
    lastPriceRef.current = 0;

    // 3. Establish new connections
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@aggTrade`);
    ws.onopen = () => console.log(`Delta & VWAP feed connected for ${symbol}`);
    ws.onerror = (error) => console.error(`Feed error for ${symbol}: `, error);
    ws.onmessage = (event) => {
      const trade = JSON.parse(event.data);
      const quantity = parseFloat(trade.q);
      lastPriceRef.current = parseFloat(trade.p);
      if (trade.m) barDeltaBucket.current -= quantity;
      else barDeltaBucket.current += quantity;
    };
    
    const intervalId = setInterval(async () => {
      const klines = await fetchKlines(symbol, '5m', VWAP_LOOKBACK);
      if (klines.length < VWAP_LOOKBACK) return;

      const vwap = calculateVWAP(klines);
      const lastPrice = klines[klines.length - 1].close;

      const barDelta = barDeltaBucket.current;
      cumulativeDeltaRef.current += barDelta;
      barDeltaBucket.current = 0;
      priceHistoryRef.current.push(lastPrice);
      cvdHistoryRef.current.push(cumulativeDeltaRef.current);
      if (priceHistoryRef.current.length > DIVERGENCE_LOOKBACK) {
        priceHistoryRef.current.shift();
        cvdHistoryRef.current.shift();
      }

      let signal: DeltaState['signal'] = 'NONE';
      const isNearVWAP = Math.abs(lastPrice - vwap) / vwap < 0.001; // Is price within 0.1% of VWAP?

      if (priceHistoryRef.current.length === DIVERGENCE_LOOKBACK) {
        const priceHigh = Math.max(...priceHistoryRef.current);
        const priceLow = Math.min(...priceHistoryRef.current);
        const cvdHigh = Math.max(...cvdHistoryRef.current);
        const cvdLow = Math.min(...cvdHistoryRef.current);
        
        const isNewPriceHigh = lastPriceRef.current >= priceHigh;
        const isNewPriceLow = lastPriceRef.current <= priceLow;
        const isNewCvdHigh = cumulativeDeltaRef.current >= cvdHigh;
        const isNewCvdLow = cumulativeDeltaRef.current <= cvdLow;

        if (isNewPriceHigh && !isNewCvdHigh && isNearVWAP) {
          signal = 'BEARISH_DIVERGENCE_AT_VWAP';
        } else if (isNewPriceLow && !isNewCvdLow && isNearVWAP) {
          signal = 'BULLISH_DIVERGENCE_AT_VWAP';
        }
      }
      
      setAnalysis({
        barDelta,
        cumulativeDelta: cumulativeDeltaRef.current,
        signal,
        vwap,
        bias: lastPrice > vwap ? 'BULLISH' : 'BEARISH'
      });
    }, AGGREGATION_INTERVAL);

    // 4. The cleanup function
    return () => {
      ws.close();
      clearInterval(intervalId);
    };
  }, [symbol]);

  const formatPrice = (price: number | null) => {
      if (price === null) return 'N/A';
      if (symbol.includes('BTC') || symbol.includes('ETH')) return price.toFixed(2);
      return price.toFixed(4);
  }

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value.toUpperCase();
    setSearchInput(query);
    if (query) setFilteredSymbols(allSymbols.filter(s => s.startsWith(query)).slice(0, 5));
    else setFilteredSymbols([]);
  };

  const handleSymbolSelect = (selectedSymbol: string) => {
    setSymbol(selectedSymbol); // This is the only place the master symbol is changed
    setFilteredSymbols([]);
    setIsInputFocused(false);
  };

  return (
    <div className={`bg-card border-b border-border px-6 py-3 transition-all duration-500`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-8">
          <div className="relative">
            <input
              type="text" value={searchInput} onChange={handleSearchChange}
              onFocus={() => setIsInputFocused(true)} onBlur={() => setTimeout(() => setIsInputFocused(false), 150)}
              placeholder="Search coin..."
              className="border rounded px-2 py-1 text-lg bg-background border-border font-bold text-foreground focus:ring-2 focus:ring-blue-500 outline-none w-40"
            />
            {isInputFocused && filteredSymbols.length > 0 && (
              <ul className="absolute z-20 top-full mt-1 w-full bg-card border border-border rounded-md shadow-lg max-h-60 overflow-y-auto">
                {filteredSymbols.map(s => (
                  <li key={s} onMouseDown={() => handleSymbolSelect(s)} className="px-3 py-2 text-sm cursor-pointer hover:bg-muted">{s}</li>
                ))}
              </ul>
            )}
          </div>
          
          <div>
              <div className="text-xs text-muted-foreground">VWAP / Bias</div>
              <div className={`text-2xl font-bold font-mono transition-colors ${analysis.bias === 'BULLISH' ? 'text-green-400' : 'text-red-400'}`}>
                ${formatPrice(analysis.vwap)}
              </div>
          </div>
          
          <div>
              <div className="text-xs text-muted-foreground">Cumulative Delta</div>
              <div className={`text-lg font-mono ${analysis.cumulativeDelta >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                {analysis.cumulativeDelta >= 0 ? '+' : ''}{analysis.cumulativeDelta.toFixed(0)}
              </div>
          </div>
        </div>
        
        {analysis.signal === 'BULLISH_DIVERGENCE_AT_VWAP' && (
          <div className={`flex items-center gap-3 px-4 py-2 rounded-lg text-white font-bold text-base animate-pulse bg-green-600`}>
            <CheckCircle2 className="h-5 w-5" />
            <span>A+ BUY SIGNAL AT VWAP!</span>
          </div>
        )}
        {analysis.signal === 'BEARISH_DIVERGENCE_AT_VWAP' && (
          <div className={`flex items-center gap-3 px-4 py-2 rounded-lg text-white font-bold text-base animate-pulse bg-red-600`}>
            <AlertTriangle className="h-5 w-5" />
            <span>A+ SELL SIGNAL AT VWAP!</span>
          </div>
        )}
      </div>
    </div>
  )
}