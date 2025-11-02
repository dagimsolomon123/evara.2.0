"use client"

import { CandlestickChart } from "@/components/candlestick-chart"
import { FootprintChart } from "@/components/footprint-chart"
import { PriceHeader } from "@/components/price-header"

export default function TradingDashboard() {
  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      <div className="flex-1 flex flex-col overflow-hidden">
        
        <PriceHeader />

        <div className="flex-1 grid grid-cols-2 grid-rows-2 gap-[1px] bg-border p-[1px] overflow-hidden">
          
          {/* --- THE FIX: Added a unique `key` to each chart instance --- */}

          <ChartContainer>
            <CandlestickChart key="candlestick-main" coin="BTCUSDT" />
          </ChartContainer>

          <ChartContainer>
            <FootprintChart key="footprint-main" coin="BTCUSDT" />
          </ChartContainer>

          <ChartContainer>
            <CandlestickChart key="candlestick-secondary" coin="ETHUSDT" />
          </ChartContainer>

          <ChartContainer>
            <FootprintChart key="footprint-secondary" coin="ETHUSDT" />
          </ChartContainer>
        </div>
      </div>
    </div>
  )
}

function ChartContainer({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-card p-2 rounded-lg flex flex-col overflow-hidden min-h-0">
      {children}
    </div>
  )
}