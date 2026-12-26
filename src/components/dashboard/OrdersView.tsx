import { Bike } from 'lucide-react';
import { Order } from '../../types';
import { LiveOrderTrackerCard } from './LiveOrderTrackerCard';

interface OrdersViewProps {
  orders: Order[];
  selectedOrderId: string | null;
  sseConnected: boolean;
  onSelectOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => Promise<void>;
  onAdvanceOrder: (orderId: string) => Promise<void>;
  onConfirmDelivery: (orderId: string) => Promise<void>;
  onGoGenie: () => void;
}

export function OrdersView({
  orders,
  selectedOrderId,
  sseConnected,
  onSelectOrder,
  onCancelOrder,
  onAdvanceOrder,
  onConfirmDelivery,
  onGoGenie,
}: OrdersViewProps) {
  const activeOrder = orders.find((o) => o.orderId === selectedOrderId) ?? orders[0] ?? null;

  if (!activeOrder) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-[#161922] border border-white/[0.08] py-16 px-6 text-center space-y-4">
        <Bike className="w-12 h-12 text-[#f96c06]/60 mx-auto" />
        <div>
          <h2 className="font-display text-xl font-bold text-white">No orders yet</h2>
          <p className="mt-1 text-sm text-white/60">
            Once you confirm YES on an order, live real-time tracking will appear right here and inside the Genie chat.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoGenie}
          className="px-5 py-2.5 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] text-sm font-bold text-white transition-colors cursor-pointer"
        >
          Open Genie Chat
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-5">
      <aside className="space-y-3">
        <h2 className="font-display text-lg font-bold text-white">Your Orders</h2>
        <div className="space-y-2.5">
          {orders.map((order) => (
            <button
              key={order.orderId}
              type="button"
              onClick={() => onSelectOrder(order.orderId)}
              className={`w-full text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
                order.orderId === activeOrder.orderId
                  ? 'bg-[#1a1e29] border-[#f96c06]'
                  : 'bg-[#161922] border-white/[0.08] hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold text-white">{order.orderId}</span>
                <span className="font-mono text-sm font-bold text-[#ff9b42] tabular-nums">
                  ₹{order.totalInr}
                </span>
              </div>
              <p className="mt-1 text-xs text-white/60 truncate">
                {order.restaurantNames.join(', ')}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span
                  className={
                    order.status === 'cancelled'
                      ? 'text-rose-400 font-semibold'
                      : order.status === 'delivered'
                      ? 'text-emerald-400 font-semibold'
                      : 'text-[#ff9b42] font-semibold'
                  }
                >
                  {order.status.toUpperCase()}
                </span>
                <span className="text-white/45 tabular-nums">
                  {order.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                </span>
              </div>
            </button>
          ))}
        </div>
      </aside>

      <section>
        <LiveOrderTrackerCard
          order={activeOrder}
          sseConnected={sseConnected}
          onAdvanceOrder={onAdvanceOrder}
          onConfirmDelivery={onConfirmDelivery}
          onCancelOrder={onCancelOrder}
        />
      </section>
    </div>
  );
}
