import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  LogOut,
  ShoppingBag,
  X,
} from 'lucide-react';
import { TwiggyLogo } from '../components/auth/TwiggyLogo';
import { CartDrawer } from '../components/dashboard/CartDrawer';
import { DiscoverView } from '../components/dashboard/DiscoverView';
import { GenieChatView } from '../components/dashboard/GenieChatView';
import { GroupOrdersTabView } from '../components/dashboard/GroupOrdersTabView';
import { OrdersView } from '../components/dashboard/OrdersView';
import { ProfileView } from '../components/dashboard/ProfileView';
import { useAuth } from '../context/AuthContext';
import { apiRequest, subscribeOrderStream } from '../services/api';
import {
  CardBrand,
  CartState,
  DatasetStats,
  GenieMessage,
  Order,
  OrderPreview,
  PaymentSelectionInput,
  PreferredLanguage,
  Restaurant,
  ReviewAnalysis,
  SavedPaymentMethod,
} from '../types';
import { playStatusChime, playWarningChime } from '../utils/alertSound';

type TabKey = 'genie' | 'discover' | 'group' | 'orders' | 'profile';

const EMPTY_CART: CartState = {
  items: [],
  item_count: 0,
  subtotalInr: 0,
  deliveryFeeInr: 0,
  taxInr: 0,
  totalInr: 0,
  budget_limit_inr: 400,
  within_budget: true,
};

const STAGE_TOAST_LABELS: Record<Order['status'], string> = {
  placed: 'Order placed',
  accepted: 'Restaurant accepted your order',
  preparing: 'Kitchen is preparing your food',
  out_for_delivery: 'Order is out for delivery (simulated)',
  delivered: 'Order delivered!',
  cancelled: 'Order cancelled',
};

export function DashboardPage({ initialTab = 'genie' }: { initialTab?: TabKey }) {
  const { user, logout, updateProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [datasetStats, setDatasetStats] = useState<DatasetStats | null>(null);
  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartPreview, setCartPreview] = useState<OrderPreview | null>(null);
  const [genieMessages, setGenieMessages] = useState<GenieMessage[]>([]);
  const [genieSending, setGenieSending] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState<SavedPaymentMethod[]>([]);
  const [language, setLanguage] = useState<PreferredLanguage>(user?.preferredLanguage ?? 'auto');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((type: 'success' | 'warning' | 'error', text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, type === 'warning' ? 6500 : 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (user?.preferredLanguage) {
      setLanguage(user.preferredLanguage);
    }
  }, [user?.preferredLanguage]);

  const refreshData = useCallback(async () => {
    try {
      const [restRes, cartRes, ordersRes, histRes, pmRes] = await Promise.all([
        apiRequest<{ restaurants: Restaurant[]; stats: DatasetStats }>('/api/restaurants'),
        apiRequest<CartState>('/api/cart'),
        apiRequest<{ orders: Order[] }>('/api/orders'),
        apiRequest<{ messages: GenieMessage[] }>('/api/genie/history'),
        apiRequest<{ methods: SavedPaymentMethod[] }>('/api/payments/methods'),
      ]);
      setRestaurants(restRes.restaurants);
      setDatasetStats(restRes.stats);
      setCart(cartRes);
      setOrders(ordersRes.orders);
      setGenieMessages(histRes.messages);
      setPaymentMethods(pmRes.methods);
    } catch {
      // Keep UI responsive
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Real-time Server-Sent Events (SSE) order tracking stream
  useEffect(() => {
    if (!user?.id) return;
    const unsubscribe = subscribeOrderStream({
      onConnectionChange: (connected) => {
        setSseConnected(connected);
      },
      onSnapshot: (incoming) => {
        setOrders(incoming as Order[]);
      },
      onOrderUpdate: ({ order: rawOrder, reason }) => {
        const updated = rawOrder as Order;
        setOrders((prev) => {
          const exists = prev.some((o) => o.orderId === updated.orderId);
          if (!exists) return [updated, ...prev];
          return prev.map((o) => (o.orderId === updated.orderId ? updated : o));
        });

        if (reason === 'stage_changed') {
          showToast('success', `${updated.orderId}: ${STAGE_TOAST_LABELS[updated.status]}`);
          if (soundEnabledRef.current) playStatusChime();
        } else if (reason === 'cancelled') {
          showToast('error', `${updated.orderId}: Order cancelled.`);
        }
      },
    });
    return () => unsubscribe();
  }, [user?.id, showToast]);

  if (!user) return null;

  const notifyReviewWarning = (warning?: ReviewAnalysis | null) => {
    if (!warning || warning.severity === 'none') return;
    showToast(
      'warning',
      `${warning.severity === 'high' ? 'High-risk' : 'Caution'} review alert for ${warning.restaurantName}: ${warning.headline}`
    );
    if (soundEnabledRef.current) {
      playWarningChime();
    }
  };

  const handleLanguageChange = async (nextLang: PreferredLanguage) => {
    setLanguage(nextLang);
    try {
      await updateProfile({ preferredLanguage: nextLang });
    } catch {
      // Keep local choice active even if background sync fails
    }
  };

  const handleAddOrSetItem = async (
    menuItemId: string,
    quantity: number,
    mode: 'add' | 'set' = 'set'
  ) => {
    try {
      await apiRequest('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ menuItemId, quantity, mode }),
      });
      const updatedCart = await apiRequest<CartState>('/api/cart');
      setCart(updatedCart);
      setCartPreview(null);
      showToast('success', quantity === 0 ? 'Item removed from cart.' : 'Cart updated safely.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Item blocked by safety guardrails.');
    }
  };

  const handleGeneratePreview = async () => {
    const res = await apiRequest<{ preview: OrderPreview }>('/api/orders/preview', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setCartPreview(res.preview);
    notifyReviewWarning(res.preview.reviewWarning);
  };

  const handlePlaceOrder = async (
    previewId: string,
    confirmation: string,
    confirmHighValue = false,
    stayInChat = false,
    payment?: PaymentSelectionInput
  ): Promise<Order> => {
    const res = await apiRequest<{ order: Order }>('/api/orders/place', {
      method: 'POST',
      body: JSON.stringify({ previewId, confirmation, confirmHighValue, payment }),
    });
    setCartPreview(null);
    setCartOpen(false);
    setCart({ ...EMPTY_CART, budget_limit_inr: user.defaultBudget });
    setOrders((prev) => {
      const filtered = prev.filter((o) => o.orderId !== res.order.orderId);
      return [res.order, ...filtered];
    });
    setSelectedOrderId(res.order.orderId);
    if (!stayInChat) {
      setActiveTab('orders');
    }
    showToast('success', `Order ${res.order.orderId} confirmed!`);
    if (soundEnabledRef.current) playStatusChime();
    return res.order;
  };

  const handleGenieSend = async (text: string) => {
    setGenieSending(true);
    setGenieMessages((prev) => [
      ...prev,
      { id: `tmp-${Date.now()}`, role: 'user', text, timestamp: new Date().toISOString() },
    ]);
    try {
      const res = await apiRequest<{
        reply: GenieMessage;
        messages: GenieMessage[];
        cart: CartState;
        orders: Order[];
        preferredLanguage?: PreferredLanguage;
      }>('/api/genie/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text, language }),
      });
      setGenieMessages(res.messages);
      setCart(res.cart);
      setOrders(res.orders);
      setCartPreview(null);

      if (res.preferredLanguage) {
        setLanguage(res.preferredLanguage);
      }

      const warning = res.reply?.reviewWarning ?? res.reply?.preview?.reviewWarning;
      if (warning) {
        notifyReviewWarning(warning);
      }

      if (res.reply?.order) {
        setSelectedOrderId(res.reply.order.orderId);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Genie could not complete that turn.');
      const hist = await apiRequest<{ messages: GenieMessage[] }>('/api/genie/history').catch(() => null);
      if (hist) setGenieMessages(hist.messages);
    } finally {
      setGenieSending(false);
    }
  };

  const handleClearGenie = async () => {
    await apiRequest('/api/genie/history', { method: 'DELETE' });
    setGenieMessages([]);
    showToast('success', 'Genie conversation cleared.');
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await apiRequest<{ order: Order }>(`/api/orders/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled from Order Tracker' }),
      });
      setOrders((prev) => prev.map((o) => (o.orderId === orderId ? res.order : o)));
      showToast('success', `Order ${orderId} cancelled.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Cannot cancel this order.');
    }
  };

  const handleAdvanceOrder = async (orderId: string) => {
    try {
      const res = await apiRequest<{ order: Order }>(`/api/orders/${orderId}/advance`, {
        method: 'POST',
      });
      setOrders((prev) => prev.map((o) => (o.orderId === orderId ? res.order : o)));
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to advance order.');
    }
  };

  const handleConfirmDelivery = async (orderId: string) => {
    try {
      const res = await apiRequest<{ order: Order }>(`/api/orders/${orderId}/confirm-delivery`, {
        method: 'POST',
      });
      setOrders((prev) => prev.map((o) => (o.orderId === orderId ? res.order : o)));
      showToast('success', `Order ${orderId} marked as delivered!`);
      if (soundEnabledRef.current) playStatusChime();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to confirm delivery.');
    }
  };

  const handleAddPaymentMethod = async (payload: {
    type: 'upi' | 'card' | 'netbanking' | 'wallet';
    label?: string;
    upiId?: string;
    cardBrand?: CardBrand;
    cardLast4?: string;
    cardHolder?: string;
    cardExpiry?: string;
    bankName?: string;
    walletProvider?: string;
    isDefault?: boolean;
  }) => {
    const res = await apiRequest<{ methods: SavedPaymentMethod[] }>('/api/payments/methods', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setPaymentMethods(res.methods);
    showToast('success', 'Payment method saved safely.');
  };

  const handleSetDefaultPaymentMethod = async (methodId: string) => {
    try {
      const res = await apiRequest<{ methods: SavedPaymentMethod[] }>(
        `/api/payments/methods/${methodId}/default`,
        { method: 'PUT' }
      );
      setPaymentMethods(res.methods);
      showToast('success', 'Default payment method updated.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to update default method.');
    }
  };

  const handleDeletePaymentMethod = async (methodId: string) => {
    try {
      const res = await apiRequest<{ methods: SavedPaymentMethod[] }>(
        `/api/payments/methods/${methodId}`,
        { method: 'DELETE' }
      );
      setPaymentMethods(res.methods);
      showToast('success', 'Payment method removed.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to remove payment method.');
    }
  };

  const navItems: Array<{ key: TabKey; label: string }> = [
    { key: 'genie', label: 'Genie AI' },
    { key: 'discover', label: 'Discover' },
    { key: 'group', label: 'Group Orders' },
    { key: 'orders', label: 'Orders' },
    { key: 'profile', label: 'Profile' },
  ];

  return (
    <div className="min-h-screen bg-[#0f1117] text-white flex flex-col">
      {/* Top Bar: brand — 4 clean nav links — cart & sign out */}
      <header className="sticky top-0 z-30 bg-[#0f1117]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('genie')}
            className="cursor-pointer shrink-0"
          >
            <TwiggyLogo variant="dark" compact />
          </button>

          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-1 border-b-2 ${
                  activeTab === item.key
                    ? 'text-white border-[#f96c06]'
                    : 'text-white/60 hover:text-white border-transparent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] px-4 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Cart ({cart.item_count})</span>
            </button>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-2 rounded-xl text-white/55 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Compact mobile navigation row */}
        <div className="md:hidden flex items-center gap-1 overflow-x-auto px-4 pb-2.5">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === item.key
                  ? 'bg-[#f96c06] text-white'
                  : 'text-white/65 bg-white/[0.04]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {activeTab === 'genie' && (
          <GenieChatView
            user={user}
            language={language}
            onLanguageChange={handleLanguageChange}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((prev) => !prev)}
            messages={genieMessages}
            liveOrders={orders}
            savedPaymentMethods={paymentMethods}
            sseConnected={sseConnected}
            sending={genieSending}
            onSendMessage={handleGenieSend}
            onClearHistory={handleClearGenie}
            onConfirmPreviewYes={async (preview, confirmHighValue, payment) => {
              const placed = await handlePlaceOrder(preview.previewId, 'YES', confirmHighValue, true, payment);
              setGenieMessages((prev) => [
                ...prev,
                {
                  id: `order-${placed.orderId}-${Date.now()}`,
                  role: 'assistant',
                  text: `Order ${placed.orderId} is confirmed! Live tracking is active below (simulated delivery movement).`,
                  timestamp: new Date().toISOString(),
                  order: placed,
                },
              ]);
            }}
            onAdvanceOrder={handleAdvanceOrder}
            onConfirmDelivery={handleConfirmDelivery}
            onCancelOrder={handleCancelOrder}
          />
        )}

        {activeTab === 'discover' && (
          <DiscoverView
            user={user}
            restaurants={restaurants}
            datasetStats={datasetStats}
            cart={cart}
            onAddOrSetItem={handleAddOrSetItem}
            onOpenCart={() => setCartOpen(true)}
          />
        )}

        {activeTab === 'group' && (
          <GroupOrdersTabView
            user={user}
            restaurants={restaurants}
            onToast={showToast}
            onMergedToCart={async () => {
              const updatedCart = await apiRequest<CartState>('/api/cart');
              setCart(updatedCart);
              setCartPreview(null);
              setCartOpen(true);
            }}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersView
            orders={orders}
            selectedOrderId={selectedOrderId}
            sseConnected={sseConnected}
            onSelectOrder={setSelectedOrderId}
            onCancelOrder={handleCancelOrder}
            onAdvanceOrder={handleAdvanceOrder}
            onConfirmDelivery={handleConfirmDelivery}
            onGoGenie={() => setActiveTab('genie')}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            onToast={showToast}
            isFirstRun={!user.profileCompleted}
            paymentMethods={paymentMethods}
            onAddPaymentMethod={handleAddPaymentMethod}
            onSetDefaultPaymentMethod={handleSetDefaultPaymentMethod}
            onDeletePaymentMethod={handleDeletePaymentMethod}
          />
        )}
      </main>

      {/* Cart & Checkout Slide-over */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        preview={cartPreview}
        savedPaymentMethods={paymentMethods}
        onUpdateQty={(id, qty) => handleAddOrSetItem(id, qty, 'set')}
        onGeneratePreview={handleGeneratePreview}
        onPlaceOrder={async (previewId, confirmation, confirmHighValue, payment) => {
          await handlePlaceOrder(previewId, confirmation, confirmHighValue, false, payment);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role={toast.type === 'warning' || toast.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 max-w-md flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium shadow-2xl border ${
            toast.type === 'error'
              ? 'bg-[#2a1518] border-rose-500/45 text-rose-100'
              : toast.type === 'warning'
              ? 'bg-[#2d210f] border-amber-400/55 text-amber-100'
              : 'bg-[#12261e] border-emerald-500/45 text-emerald-100'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-400" />
          ) : toast.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
          ) : (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-white/50 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
