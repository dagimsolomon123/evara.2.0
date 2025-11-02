"use client"

import { ScrollArea } from "@/components/ui/scroll-area"

const generateOrders = (type: "buy" | "sell") => {
  return Array.from({ length: 15 }, (_, i) => ({
    price: type === "buy" ? 67000 - i * 50 : 67000 + i * 50,
    amount: (Math.random() * 2).toFixed(4),
    total: (Math.random() * 100000).toFixed(2),
  }))
}

interface OrderBookProps {
  coin: string
}

export function OrderBook({ coin }: OrderBookProps) {
  const buyOrders = generateOrders("buy")
  const sellOrders = generateOrders("sell")

  return (
    <div className="h-full flex flex-col">
      <div className="p-3 border-b border-border">
        <h3 className="text-sm font-semibold text-foreground">Order Book</h3>
      </div>
      <div className="flex-1 overflow-hidden">
        <div className="grid grid-cols-3 gap-2 px-3 py-2 text-xs text-muted-foreground border-b border-border">
          <div>Price (USDT)</div>
          <div className="text-right">Amount</div>
          <div className="text-right">Total</div>
        </div>
        <ScrollArea className="h-[calc(50%-2rem)]">
          <div className="px-3">
            {sellOrders.reverse().map((order, i) => (
              <div key={i} className="grid grid-cols-3 gap-2 py-1 text-xs font-mono relative">
                <div className="absolute inset-0 bg-destructive/10" style={{ width: `${Math.random() * 100}%` }} />
                <div className="text-destructive relative z-10">{order.price.toFixed(2)}</div>
                <div className="text-right text-foreground relative z-10">{order.amount}</div>
                <div className="text-right text-muted-foreground relative z-10">{order.total}</div>
              </div>
            ))}
          </div>
        </ScrollArea>
        <div className="px-3 py-2 text-center border-y border-border">
          <div className="text-lg font-bold font-mono text-success">67,234.50</div>
          <div className="text-xs text-muted-foreground">Last Price</div>
        </div>
        <ScrollArea className="h-[calc(50%-2rem)]">
          <div className="px-3">
            {buyOrders.map((order, i) => (
              <div key={i} className="grid grid-cols-3 gap-2 py-1 text-xs font-mono relative">
                <div className="absolute inset-0 bg-success/10" style={{ width: `${Math.random() * 100}%` }} />
                <div className="text-success relative z-10">{order.price.toFixed(2)}</div>
                <div className="text-right text-foreground relative z-10">{order.amount}</div>
                <div className="text-right text-muted-foreground relative z-10">{order.total}</div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}
