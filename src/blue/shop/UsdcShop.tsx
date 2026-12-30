import { useEffect, useRef } from 'react'
import { AlertTriangle, Lock, Store, X } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { usd } from '@/lib/chain'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { useWalletGate } from '@/hooks/useWalletGate'
import { drawItemIcon } from '../foodIcons'
import { SHOP_ITEMS, useShopBuy, useShopInventory, type Inventory, type ShopItem } from './shopLib'

export function ItemIcon({ id, size = 44 }: { id: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (!c) return
    c.clearRect(0, 0, size, size)
    drawItemIcon(c, id, size / 2, size / 2, size * 0.86)
  }, [id, size])
  return <canvas ref={ref} width={size} height={size} className="shrink-0" aria-hidden />
}

const owned = (inv: Inventory, item: ShopItem): number | boolean => {
  switch (item.key) {
    case 'health': return inv.health
    case 'ammo': return inv.ammo
    case 'bigammo': return inv.bigammo
    case 'shield': return inv.shield
    case 'damage': return inv.damage
    case 'speed': return inv.speed
    case 'doubleshot': return inv.doubleshot
    default: return inv.fastgun
  }
}

/** The USDC shop. TEST USDC only: every payment goes into the reward pool and purchases are saved onchain. */
export default function UsdcShop({ onClose }: { onClose?: () => void }) {
  const { isConnected, openConnect } = useWalletGate()
  const balance = useUsdcBalance()
  const { inventory } = useShopInventory()
  const { buy, busy } = useShopBuy()

  return (
    <section className="rounded-3xl p-3 text-white sm:p-4" style={{ background: 'linear-gradient(180deg,#12204a,#0b1431)', border: '1px solid rgba(126,241,255,0.28)' }} aria-label="Shop">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7ef1ff]">
            <Store size={13} /> Shop
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-lg font-bold">
            <TokenUSDC variant="branded" size={20} />
            {isConnected ? (
              balance === undefined ? 'Your balance: loading...' : `Your balance: ${usd(balance, 2)} USDC`
            ) : (
              'Connect your wallet to shop'
            )}
          </p>
        </div>
        {onClose && (
          <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white" onClick={onClose} aria-label="Close the shop">
            <X size={18} />
          </button>
        )}
      </div>
      <p className="mt-2 flex items-start gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#ffe27a]" style={{ background: 'rgba(255,226,122,0.10)' }}>
        <AlertTriangle size={14} className="mt-px shrink-0" />
        <span>Testnet only — test USDC has no real value. Every payment goes into the reward pool, and your items are saved onchain.</span>
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {SHOP_ITEMS.map((item) => {
          const have = owned(inventory, item)
          const unlocked = item.gun === true && have === true
          const broke = isConnected && balance !== undefined && balance < item.price
          const label = !isConnected ? 'Connect wallet' : unlocked ? 'Unlocked' : broke ? 'Not enough USDC' : busy === item.id ? 'Buying...' : 'Buy'
          return (
            <li key={item.id} className="flex items-center gap-3 rounded-2xl p-2.5" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)' }}>
              <ItemIcon id={item.key} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">
                  {item.name}
                  {item.gun ? (
                    unlocked ? <span className="ml-1.5 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[10px] text-emerald-300">Unlocked</span> : null
                  ) : (
                    <span className="ml-1.5 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-white/80">You have {Number(have)}</span>
                  )}
                </p>
                <p className="text-xs text-pretty text-white/65">{item.desc}</p>
              </div>
              <button
                type="button"
                disabled={isConnected && (unlocked || broke || busy !== null)}
                onClick={() => (isConnected ? void buy(item) : openConnect())}
                className="flex min-h-11 shrink-0 flex-col items-center justify-center rounded-xl px-3 text-xs font-bold disabled:cursor-not-allowed"
                style={{ background: broke || unlocked ? 'rgba(255,255,255,0.12)' : 'linear-gradient(90deg,#2f80ff,#a855f7)', color: broke || unlocked ? 'rgba(255,255,255,0.6)' : '#fff' }}
              >
                {unlocked && <Lock size={12} />}
                <span>{label}</span>
                {!unlocked && <span className="text-[10px] font-semibold opacity-85">{usd(item.price, 2)} USDC</span>}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-[11px] text-white/55">Health and ammo are used automatically when needed, or press 5 for Health and 6 for Ammo while playing. Guns work as soon as you unlock them.</p>
    </section>
  )
}
