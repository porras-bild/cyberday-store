'use client';

import { useEffect, useState } from 'react';
import { calculateVolumeDiscount, VolumePromoConfig } from '@/lib/volumePromo';

interface Product {
  productId: string;
  name: string;
  category: string;
  cyberPrice: number;
  originalPrice?: number;
  discountPercent?: number;
  stock: number;
  imageUrl?: string;
}

interface UserSession {
  userId: string;
  name: string;
  email: string;
  address: string;
}

interface CartItem {
  productId: string;
  name: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  quantity: number;
  maxStock: number;
}

const PRODUCT_IMAGES: Record<string, string> = {
  'tv-oled-55': '/productos/tv_oled_55.jpg',
  'refri-side-600': '/productos/refri.jpg',
  'lavaseca-15kg': '/productos/lavadora.jpg',
  'aire-split-12000': '/productos/aire_acondicionado.jpg',
  'cafetera-espresso-pro': '/productos/cafetera.jpg',
  'audifonos-pro-x': '/productos/audifonos.jpg',
};

const FALLBACK_IMAGE = '/productos/no-image.jpg';

export default function CyberDayStore() {
  const [products, setProducts] = useState<Product[]>([]);
  const [volumePromo, setVolumePromo] = useState<VolumePromoConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [user, setUser] = useState<UserSession | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', address: '', password: '' });
  const [authLoading, setAuthLoading] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);

  const fetchProducts = async () => {
    try {
      const [res, promoRes] = await Promise.all([
        fetch('/api/products', { cache: 'no-store' }),
        fetch('/api/admin/volume-promo', { cache: 'no-store' }),
      ]);

      const data = await res.json();
      if (Array.isArray(data)) {
        setProducts(data.sort((a, b) => a.name.localeCompare(b.name)));
      }

      if (promoRes.ok) {
        setVolumePromo(await promoRes.json());
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error cargando el inventario desde DynamoDB.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
    const savedUser = localStorage.getItem('cyberday_user');
    const savedCart = localStorage.getItem('cyberday_cart');
    if (savedUser) setUser(JSON.parse(savedUser));
    if (savedCart) setCart(JSON.parse(savedCart));
  }, []);

  useEffect(() => {
    localStorage.setItem('cyberday_cart', JSON.stringify(cart));
  }, [cart]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: authMode, ...authForm }),
      });
      const data = await res.json();

      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Error de autenticacion.' });
      } else {
        setUser(data);
        localStorage.setItem('cyberday_user', JSON.stringify(data));
        setShowAuthModal(false);
        setAuthForm({ name: '', email: '', address: '', password: '' });
        setFeedback({ type: 'ok', text: `Bienvenido, ${data.name}. Ya puedes comprar.` });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de red al conectar con el servidor.' });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('cyberday_user');
    setFeedback({ type: 'ok', text: 'Sesion cerrada.' });
  };

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.productId);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((item) =>
          item.productId === product.productId
            ? {
                ...item,
                price: product.cyberPrice,
                originalPrice: product.originalPrice,
                discountPercent: product.discountPercent,
                quantity: item.quantity + 1,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          productId: product.productId,
          name: product.name,
          price: product.cyberPrice,
          originalPrice: product.originalPrice,
          discountPercent: product.discountPercent,
          quantity: 1,
          maxStock: product.stock,
        },
      ];
    });
    setShowCart(true);
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty > item.maxStock) return item;
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleCheckoutCart = async () => {
    if (!user) {
      setShowCart(false);
      setAuthMode('login');
      setShowAuthModal(true);
      setFeedback({ type: 'err', text: 'Inicia sesion o crea una cuenta para finalizar tu compra.' });
      return;
    }

    setCheckingOut(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.userId,
          userEmail: user.email,
          shippingAddress: user.address,
          items: cart,
        }),
      });

      const result = await res.json();

      if (!res.ok) {
        setFeedback({ type: 'err', text: result.error || 'Error al procesar el carrito.' });
      } else {
        setFeedback({
          type: 'ok',
          text: `Orden ${result.orderId.slice(0, 8)}... confirmada por S/ ${result.total}. Envio a: ${user.address}`,
        });
        setCart([]);
        localStorage.removeItem('cyberday_cart');
        setShowCart(false);
        fetchProducts();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de red en el checkout.' });
    } finally {
      setCheckingOut(false);
    }
  };

  const discountedCategories = Array.from(
    products
      .reduce((map, p) => {
        const pct = p.discountPercent || 0;
        if (pct > 0) {
          const currentMax = map.get(p.category) || 0;
          if (pct > currentMax) {
            map.set(p.category, pct);
          }
        }
        return map;
      }, new Map<string, number>())
      .entries()
  );

  const categories = ['Todas', ...Array.from(new Set(products.map((p) => p.category)))];
  const filteredProducts =
    selectedCategory === 'Todas'
      ? products
      : products.filter((p) => p.category === selectedCategory);

  const totalItems = cart.reduce((sum, i) => sum + i.quantity, 0);
  const {
    subtotal,
    volumeDiscountAmount,
    discountedUnits,
    finalTotal,
    unitsNeededForPromo,
    hasEligibleItems,
    hasExcludedCategoryItems,
  } = calculateVolumeDiscount(cart, volumePromo);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      {/* Banner superior Black Friday en ingles */}
      {discountedCategories.length > 0 && (
        <div className="bg-gradient-to-r from-rose-700 via-red-600 to-amber-600 text-white px-4 py-3 border-b border-rose-400/30 shadow-lg">
          <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-center md:text-left">
              <span className="px-2.5 py-0.5 text-xs font-black uppercase tracking-wider bg-slate-950 text-amber-400 rounded-md shadow">
                ÚLTIMOS DÍAS
              </span>
              <p className="text-sm font-bold">
                Ofertas activas en las siguientes categorías:
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {discountedCategories.map(([cat, pct]) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  title={`Filter products in ${cat}`}
                  className="px-3 py-1 rounded-full text-xs font-extrabold bg-slate-950/90 hover:bg-slate-900 text-white border border-white/20 transition cursor-pointer flex items-center gap-1.5"
                >
                  <span>{cat}</span>
                  <span className="text-amber-400">-{pct}%</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto p-6 md:p-8">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-800 pb-6 mb-8 gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-cyan-400">
              AWS Serverless - us-east-2
            </span>
            <h1 className="text-3xl font-extrabold mt-1">Cyber Day Electrodomesticos</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={fetchProducts}
              className="px-3.5 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 rounded-lg border border-slate-700 transition cursor-pointer"
            >
              Sincronizar Stock
            </button>

            {user ? (
              <div className="flex items-center gap-3 bg-slate-900 border border-slate-800 px-3.5 py-1.5 rounded-lg">
                <span className="text-sm text-cyan-300 font-medium">Hola, {user.name}</span>
                <button
                  onClick={handleLogout}
                  className="text-xs text-slate-400 hover:text-rose-400 underline cursor-pointer"
                >
                  Salir
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setAuthMode('login');
                  setShowAuthModal(true);
                }}
                className="px-4 py-2 text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg border border-slate-700 transition cursor-pointer"
              >
                Iniciar Sesion / Crear Cuenta
              </button>
            )}

            <button
              onClick={() => setShowCart(true)}
              className="relative px-4 py-2 text-sm font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg transition cursor-pointer"
            >
              Carrito ({totalItems})
            </button>
          </div>
        </header>

        {feedback && (
          <div
            className={`mb-6 p-4 rounded-lg border text-sm font-medium ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                : 'bg-rose-950/60 border-rose-700 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <p className="text-slate-400">Consultando inventario en DynamoDB...</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 mb-6">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((item) => {
                const soldOut = item.stock <= 0;
                const inCart = cart.find((c) => c.productId === item.productId);
                const reachedMax = inCart ? inCart.quantity >= item.stock : false;
                const imgUrl = item.imageUrl || PRODUCT_IMAGES[item.productId] || FALLBACK_IMAGE;
                const hasDiscount =
                  (item.discountPercent || 0) > 0 &&
                  typeof item.originalPrice === 'number' &&
                  item.originalPrice > item.cyberPrice;

                const isEligibleForVolumePromo =
                  volumePromo?.active &&
                  volumePromo.eligibleProductIds.includes(item.productId) &&
                  !hasDiscount;

                return (
                  <div
                    key={item.productId}
                    className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between shadow-lg"
                  >
                    <div>
                      <div className="relative h-48 w-full bg-slate-800 overflow-hidden">
                        <img
                          src={imgUrl}
                          alt={item.name}
                          className={`w-full h-full object-cover transition duration-300 ${
                            soldOut ? 'grayscale opacity-50' : 'hover:scale-105'
                          }`}
                        />
                        <span className="absolute top-3 left-3 text-xs font-semibold px-2.5 py-1 rounded bg-slate-950/80 backdrop-blur text-cyan-300 border border-slate-800">
                          {item.category}
                        </span>

                        {hasDiscount && (
                          <span className="absolute top-3 right-3 text-xs font-extrabold px-2.5 py-1 rounded bg-rose-600 text-white shadow-md">
                            -{item.discountPercent}% OFF
                          </span>
                        )}
                      </div>

                      <div className="p-6 pb-0">
                        <h2 className="text-lg font-bold text-white leading-snug">{item.name}</h2>

                        {isEligibleForVolumePromo && (
                          <span className="inline-block mt-1.5 text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/70">
                            Lleva {volumePromo.minQty} y obten -{volumePromo.discountPercent}% en el siguiente
                          </span>
                        )}

                        {hasDiscount ? (
                          <div className="mt-3 space-y-0.5">
                            <p className="text-xs text-slate-400">
                              Antes:{' '}
                              <span className="line-through font-medium">
                                S/ {item.originalPrice}
                              </span>
                            </p>
                            <div className="flex items-baseline gap-2">
                              <span className="text-xs font-bold uppercase text-emerald-400">
                                Ahora:
                              </span>
                              <p className="text-3xl font-extrabold text-emerald-400">
                                S/ {item.cyberPrice}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-3xl font-extrabold text-emerald-400 mt-3">
                            S/ {item.cyberPrice}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-6 pt-4 mt-4 border-t border-slate-800/80">
                      <div className="flex items-center justify-between text-sm mb-4">
                        <span className="text-slate-400">Stock disponible:</span>
                        <span className={`font-bold ${soldOut ? 'text-rose-400' : 'text-slate-200'}`}>
                          {item.stock} unidades
                        </span>
                      </div>

                      <button
                        onClick={() => addToCart(item)}
                        disabled={soldOut || reachedMax}
                        className={`w-full py-2.5 px-4 rounded-lg font-semibold text-sm transition ${
                          soldOut || reachedMax
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 cursor-pointer'
                        }`}
                      >
                        {soldOut
                          ? 'Agotado'
                          : reachedMax
                          ? 'Limite en carrito'
                          : inCart
                          ? `Agregar otro (${inCart.quantity} en carrito)`
                          : 'Agregar al Carrito'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {showAuthModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">
                {authMode === 'login' ? 'Iniciar Sesion' : 'Crear Cuenta Nueva'}
              </h2>
              <button
                onClick={() => setShowAuthModal(false)}
                className="text-slate-400 hover:text-white text-lg cursor-pointer"
              >
                X
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Nombre completo</label>
                    <input
                      type="text"
                      required
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm focus:border-cyan-400 outline-none"
                      placeholder="Ej. Fernanda Perez"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Direccion de envio</label>
                    <input
                      type="text"
                      required
                      value={authForm.address}
                      onChange={(e) => setAuthForm({ ...authForm, address: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm focus:border-cyan-400 outline-none"
                      placeholder="Ej. Av. Javier Prado 1234, Lima"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs text-slate-400 mb-1">Correo electronico</label>
                <input
                  type="email"
                  required
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm focus:border-cyan-400 outline-none"
                  placeholder="correo@ejemplo.com"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Contrasena</label>
                <input
                  type="password"
                  required
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm focus:border-cyan-400 outline-none"
                  placeholder="********"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-lg text-sm transition cursor-pointer"
              >
                {authLoading
                  ? 'Procesando...'
                  : authMode === 'login'
                  ? 'Entrar'
                  : 'Registrarme y Entrar'}
              </button>
            </form>

            <p className="text-xs text-center text-slate-400 mt-4">
              {authMode === 'login' ? 'No tienes cuenta? ' : 'Ya tienes cuenta? '}
              <button
                type="button"
                onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                className="text-cyan-400 hover:underline font-semibold cursor-pointer"
              >
                {authMode === 'login' ? 'Registrate aqui' : 'Inicia sesion'}
              </button>
            </p>
          </div>
        </div>
      )}

      {showCart && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-end z-50">
          <div className="bg-slate-900 border-l border-slate-800 w-full max-w-md h-full flex flex-col justify-between p-6 shadow-2xl">
            <div>
              <div className="flex justify-between items-center border-b border-slate-800 pb-4 mb-4">
                <h2 className="text-xl font-bold">Tu Carrito ({totalItems})</h2>
                <button
                  onClick={() => setShowCart(false)}
                  className="text-slate-400 hover:text-white text-sm px-2 py-1 bg-slate-800 rounded cursor-pointer"
                >
                  Cerrar
                </button>
              </div>

              {cart.length === 0 ? (
                <p className="text-slate-400 text-sm mt-8 text-center">
                  Aun no has agregado productos a tu carrito.
                </p>
              ) : (
                <div className="space-y-4 overflow-y-auto max-h-[50vh] pr-1">
                  {cart.map((item) => {
                    const itemHasDiscount =
                      (item.discountPercent || 0) > 0 &&
                      typeof item.originalPrice === 'number' &&
                      item.originalPrice > item.price;

                    return (
                      <div
                        key={item.productId}
                        className="flex items-center justify-between bg-slate-950 border border-slate-800 p-3.5 rounded-xl"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-sm text-white">{item.name}</p>
                            {itemHasDiscount && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                                -{item.discountPercent}%
                              </span>
                            )}
                          </div>

                          {itemHasDiscount ? (
                            <div className="text-xs mt-1 space-x-2">
                              <span className="text-slate-500 line-through">
                                Antes: S/ {item.originalPrice}
                              </span>
                              <span className="text-emerald-400 font-bold">
                                Ahora: S/ {item.price} c/u
                              </span>
                            </div>
                          ) : (
                            <p className="text-xs text-emerald-400 font-bold mt-1">
                              S/ {item.price} c/u
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => updateCartQty(item.productId, -1)}
                            className="w-7 h-7 rounded bg-slate-800 hover:bg-slate-700 font-bold cursor-pointer"
                          >
                            -
                          </button>
                          <span className="text-sm font-bold w-5 text-center">{item.quantity}</span>
                          <button
                            onClick={() => updateCartQty(item.productId, 1)}
                            disabled={item.quantity >= item.maxStock}
                            className="w-7 h-7 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-slate-800 pt-4">
                {volumePromo?.active && hasEligibleItems && (
                  <div className="mb-3 p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-700/70 text-xs space-y-1">
                    {volumeDiscountAmount > 0 ? (
                      <p className="text-emerald-300 font-bold">
                        Promo aplicada: -{volumePromo.discountPercent}% en {discountedUnits} producto(s) adicional(es) (-S/ {volumeDiscountAmount})
                      </p>
                    ) : (
                      <p className="text-cyan-300">
                        Lleva {volumePromo.minQty} producto(s) elegibles y obten{' '}
                        <span className="font-bold">{volumePromo.discountPercent}% OFF</span> en el siguiente
                        {unitsNeededForPromo > 0 && ` (te falta ${unitsNeededForPromo} unidad)`}.
                      </p>
                    )}

                    {hasExcludedCategoryItems && (
                      <p className="text-[11px] text-amber-300/90">
                        * No acumulable: los productos con descuento por categoria mantienen su oferta individual.
                      </p>
                    )}
                  </div>
                )}

                {volumeDiscountAmount > 0 && (
                  <div className="space-y-1 mb-2 text-xs">
                    <div className="flex justify-between text-slate-400">
                      <span>Subtotal:</span>
                      <span>S/ {subtotal}</span>
                    </div>
                    <div className="flex justify-between text-emerald-400 font-bold">
                      <span>Descuento por cantidad (-{volumePromo?.discountPercent}%):</span>
                      <span>- S/ {volumeDiscountAmount}</span>
                    </div>
                  </div>
                )}

                {user && (
                  <div className="mb-3 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                    <span className="text-slate-400 block">Enviar a:</span>
                    <span className="text-slate-200 font-medium">{user.address}</span>
                  </div>
                )}

                <div className="flex justify-between items-center mb-4">
                  <span className="text-slate-400 text-sm">Total a pagar:</span>
                  <span className="text-2xl font-extrabold text-emerald-400">S/ {finalTotal}</span>
                </div>

                <button
                  onClick={handleCheckoutCart}
                  disabled={checkingOut}
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-xl text-sm transition cursor-pointer"
                >
                  {checkingOut
                    ? 'Procesando transaccion...'
                    : user
                    ? 'Confirmar Compra del Carrito'
                    : 'Iniciar Sesion para Pagar'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}