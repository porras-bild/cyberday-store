'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';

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

interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
}

interface Order {
  orderId: string;
  userId: string;
  userEmail?: string;
  shippingAddress?: string;
  items?: OrderItem[];
  productId?: string;
  quantity?: number;
  price?: number;
  total?: number;
  status: string;
  createdAt: number;
}

interface RegisteredUser {
  userId: string;
  name: string;
  email: string;
  address?: string;
  createdAt?: number;
}

type ReportPeriod = 'day' | 'week' | 'month' | 'year';

const DEFAULT_CATEGORIES = [
  'Televisores',
  'Refrigeracion',
  'Lavado y Secado',
  'Climatizacion',
  'Cafeteras y Cocina',
  'Audio',
  'Computo',
  'Celulares',
  'Electrodomesticos',
  'Cocina',
];

export default function AdminDashboard() {
  const [adminKey, setAdminKey] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<'inventory' | 'orders' | 'users' | 'reports'>('inventory');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<RegisteredUser[]>([]);
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [currentTime, setCurrentTime] = useState<number>(0);

  // Estados para descuento por categoria
  const [discountCategory, setDiscountCategory] = useState<string>(DEFAULT_CATEGORIES[0]);
  const [discountPercent, setDiscountPercent] = useState<string>('15');
  const [applyingDiscount, setApplyingDiscount] = useState(false);

  // Estados para promocion por cantidad con seleccion de productos
  const [volMinQty, setVolMinQty] = useState<string>('2');
  const [volDiscountPct, setVolDiscountPct] = useState<string>('25');
  const [selectedPromoProducts, setSelectedPromoProducts] = useState<string[]>([]);
  const [savingVolPromo, setSavingVolPromo] = useState(false);

  const [newProd, setNewProd] = useState({
    productId: '',
    name: '',
    category: DEFAULT_CATEGORIES[0],
    cyberPrice: '',
    stock: '',
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  useEffect(() => {
    setCurrentTime(Date.now());
  }, []);

  const loadDashboardData = async (keyToUse: string) => {
    setLoading(true);
    setAuthError('');
    try {
      const [prodRes, ordRes, usersRes, volRes] = await Promise.all([
        fetch('/api/products', { cache: 'no-store' }),
        fetch('/api/admin/orders', {
          headers: { 'x-admin-key': keyToUse },
          cache: 'no-store',
        }),
        fetch('/api/admin/user', {
          headers: { 'x-admin-key': keyToUse },
          cache: 'no-store',
        }),
        fetch('/api/admin/volume-promo', { cache: 'no-store' }),
      ]);

      if (ordRes.status === 401) {
        setAuthError('Clave de administrador incorrecta.');
        setAuthenticated(false);
        return;
      }

      const prodData: Product[] = await prodRes.json();
      const ordData: Order[] = await ordRes.json();
      const usersData: RegisteredUser[] = usersRes.ok ? await usersRes.json() : [];

      if (volRes.ok) {
        const volData = await volRes.json();
        setVolMinQty(String(volData.minQty || 2));
        setVolDiscountPct(String(volData.discountPercent || 0));
        setSelectedPromoProducts(
          Array.isArray(volData.eligibleProductIds) ? volData.eligibleProductIds : []
        );
      }

      const sortedProds = Array.isArray(prodData)
        ? prodData.sort((a, b) => a.stock - b.stock)
        : [];

      const sortedUsers = Array.isArray(usersData)
        ? usersData.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        : [];

      setProducts(sortedProds);
      setOrders(Array.isArray(ordData) ? ordData : []);
      setUsers(sortedUsers);

      const drafts: Record<string, number> = {};
      sortedProds.forEach((p) => {
        drafts[p.productId] = p.stock;
      });
      setStockDrafts(drafts);
      setAuthenticated(true);
    } catch {
      setAuthError('Error de conexion con AWS.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    loadDashboardData(adminKey);
  };

  const handleApplyCategoryDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyingDiscount(true);
    setBanner(null);

    try {
      const res = await fetch('/api/admin/discount', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          category: discountCategory,
          discountPercent: Number(discountPercent),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: 'err', text: data.error || 'No se pudo aplicar el descuento.' });
      } else {
        setBanner({ type: 'ok', text: data.message });
        loadDashboardData(adminKey);
      }
    } catch {
      setBanner({ type: 'err', text: 'Error de red al aplicar descuento.' });
    } finally {
      setApplyingDiscount(false);
    }
  };

  const togglePromoProduct = (productId: string) => {
    setSelectedPromoProducts((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const handleSaveVolumePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVolPromo(true);
    setBanner(null);

    try {
      const res = await fetch('/api/admin/volume-promo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          minQty: Number(volMinQty),
          discountPercent: Number(volDiscountPct),
          eligibleProductIds: selectedPromoProducts,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: 'err', text: data.error || 'Error guardando promocion.' });
      } else {
        setBanner({ type: 'ok', text: data.message });
      }
    } catch {
      setBanner({ type: 'err', text: 'Error de red al guardar promocion.' });
    } finally {
      setSavingVolPromo(false);
    }
  };

  const handleSaveStock = async (productId: string) => {
    const nextStock = Number(stockDrafts[productId]);
    if (isNaN(nextStock) || nextStock < 0) return;

    setSavingId(productId);
    setBanner(null);
    try {
      const res = await fetch('/api/admin/inventory', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ productId, stock: nextStock }),
      });

      if (!res.ok) {
        setBanner({ type: 'err', text: 'No se pudo actualizar el stock.' });
      } else {
        setProducts((prev) =>
          prev.map((p) => (p.productId === productId ? { ...p, stock: nextStock } : p))
        );
        setBanner({ type: 'ok', text: `Stock de ${productId} actualizado a ${nextStock} unidades.` });
      }
    } catch {
      setBanner({ type: 'err', text: 'Error de red al guardar.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setImageFile(selected);
    if (selected) {
      setImagePreview(URL.createObjectURL(selected));
    } else {
      setImagePreview(null);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const formData = new FormData();
      formData.append('productId', newProd.productId);
      formData.append('name', newProd.name);
      formData.append('category', newProd.category);
      formData.append('cyberPrice', newProd.cyberPrice);
      formData.append('stock', newProd.stock);
      if (imageFile) {
        formData.append('image', imageFile);
      }

      const res = await fetch('/api/admin/inventory', {
        method: 'POST',
        headers: {
          'x-admin-key': adminKey,
        },
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        setBanner({ type: 'err', text: err.error || 'Error creando producto.' });
      } else {
        setBanner({ type: 'ok', text: `Producto "${newProd.name}" e imagen guardados correctamente.` });
        setNewProd({ productId: '', name: '', category: DEFAULT_CATEGORIES[0], cyberPrice: '', stock: '' });
        setImageFile(null);
        setImagePreview(null);
        loadDashboardData(adminKey);
      }
    } catch {
      setBanner({ type: 'err', text: 'Error de red.' });
    }
  };

  const availableCategories = useMemo(() => {
    const fromDb = products.map((p) => p.category);
    return Array.from(new Set([...DEFAULT_CATEGORIES, ...fromDb]));
  }, [products]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 5),
    [products]
  );

  const usersWithStats = useMemo(() => {
    const statsByEmail: Record<string, { count: number; spent: number }> = {};

    orders.forEach((ord) => {
      const emailKey = (ord.userEmail || '').trim().toLowerCase();
      if (!emailKey) return;
      const orderTotal =
        typeof ord.total === 'number'
          ? ord.total
          : (ord.price || 0) * (ord.quantity || 1);

      if (!statsByEmail[emailKey]) {
        statsByEmail[emailKey] = { count: 0, spent: 0 };
      }
      statsByEmail[emailKey].count += 1;
      statsByEmail[emailKey].spent += orderTotal;
    });

    return users.map((u) => {
      const st = statsByEmail[u.email.toLowerCase()] || { count: 0, spent: 0 };
      return {
        ...u,
        ordersCount: st.count,
        totalSpent: st.spent,
      };
    });
  }, [users, orders]);

  const reportData = useMemo(() => {
    if (!currentTime) {
      return { ordersCount: 0, totalRevenue: 0, totalUnits: 0, topProducts: [], filteredOrders: [] };
    }

    const now = new Date(currentTime);
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfDay - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();

    const threshold =
      period === 'day'
        ? startOfDay
        : period === 'week'
        ? startOfWeek
        : period === 'month'
        ? startOfMonth
        : startOfYear;

    const filtered = orders.filter((o) => (o.createdAt || 0) >= threshold);

    let totalRevenue = 0;
    let totalUnits = 0;
    const productBreakdown: Record<string, { name: string; units: number; revenue: number }> = {};

    filtered.forEach((order) => {
      const orderTotal =
        typeof order.total === 'number'
          ? order.total
          : (order.price || 0) * (order.quantity || 1);
      totalRevenue += orderTotal;

      if (Array.isArray(order.items) && order.items.length > 0) {
        order.items.forEach((it) => {
          totalUnits += it.quantity;
          if (!productBreakdown[it.productId]) {
            productBreakdown[it.productId] = { name: it.name, units: 0, revenue: 0 };
          }
          productBreakdown[it.productId].units += it.quantity;
          productBreakdown[it.productId].revenue += it.price * it.quantity;
        });
      } else if (order.productId) {
        const q = order.quantity || 1;
        const p = order.price || 0;
        totalUnits += q;
        if (!productBreakdown[order.productId]) {
          productBreakdown[order.productId] = { name: order.productId, units: 0, revenue: 0 };
        }
        productBreakdown[order.productId].units += q;
        productBreakdown[order.productId].revenue += p * q;
      }
    });

    const topProducts = Object.values(productBreakdown).sort((a, b) => b.revenue - a.revenue);

    return {
      ordersCount: filtered.length,
      totalRevenue,
      totalUnits,
      topProducts,
      filteredOrders: filtered,
    };
  }, [orders, period, currentTime]);

  const exportCSV = () => {
    const headers = ['OrderID', 'Fecha', 'Cliente', 'Direccion', 'Estado', 'Total_PEN'];
    const rows = reportData.filteredOrders.map((o) => [
      o.orderId,
      new Date(o.createdAt).toLocaleString('es-PE'),
      o.userEmail || o.userId,
      `"${(o.shippingAddress || '').replace(/"/g, '""')}"`,
      o.status,
      o.total ?? (o.price || 0) * (o.quantity || 1),
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `reporte_ventas_${period}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!authenticated) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-8 shadow-2xl">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Area Restringida
          </span>
          <h1 className="text-2xl font-extrabold mt-1 mb-2">Panel de Administracion</h1>
          <p className="text-sm text-slate-400 mb-6">
            Ingresa la clave maestra configurada en el servidor para gestionar inventario y reportes.
          </p>

          {authError && (
            <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-700 text-rose-300 text-sm">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="password"
              required
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
              placeholder="Clave de administrador"
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm focus:border-amber-400 outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-sm transition cursor-pointer"
            >
              {loading ? 'Verificando...' : 'Ingresar al Panel'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <Link href="/" className="text-xs text-slate-400 hover:text-cyan-400 underline">
              Volver a la tienda publica
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-8">
      <div className="max-w-6xl mx-auto">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-800 pb-6 mb-6 gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
              Backoffice AWS - us-east-2
            </span>
            <h1 className="text-3xl font-extrabold mt-1">Administracion Cyber Day</h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => loadDashboardData(adminKey)}
              className="px-4 py-2 text-sm bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg cursor-pointer"
            >
              Actualizar Datos
            </button>
            <Link
              href="/"
              className="px-4 py-2 text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg"
            >
              Ir a Tienda
            </Link>
          </div>
        </header>

        {banner && (
          <div
            className={`mb-6 p-4 rounded-lg border text-sm font-medium ${
              banner.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                : 'bg-rose-950/60 border-rose-700 text-rose-300'
            }`}
          >
            {banner.text}
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-8 border-b border-slate-800 pb-4">
          <button
            onClick={() => setActiveTab('inventory')}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition cursor-pointer ${
              activeTab === 'inventory'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Inventario y Stock ({products.length})
            {lowStockProducts.length > 0 && (
              <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-rose-600 text-white">
                {lowStockProducts.length} alerta
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Compras de Clientes ({orders.length})
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition cursor-pointer ${
              activeTab === 'users'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Usuarios Registrados ({users.length})
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Reportes de Ventas
          </button>
        </div>

        {activeTab === 'inventory' && (
          <div className="space-y-8">
            {/* Modulo 1: Descuento por Categoria */}
            <section className="bg-slate-900 border border-cyan-800/60 rounded-xl p-6">
              <div className="mb-4">
                <h2 className="text-lg font-bold text-cyan-300">
                  Generar Descuento Cyber por Categoria
                </h2>
                <p className="text-xs text-slate-400">
                  Aplica un porcentaje de descuento sobre el precio base de todos los productos de una categoria. Usa 0% para restaurar precios originales.
                </p>
              </div>

              <form
                onSubmit={handleApplyCategoryDiscount}
                className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Categoria</label>
                  <select
                    value={discountCategory}
                    onChange={(e) => setDiscountCategory(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-100"
                  >
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Porcentaje de descuento (%)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={90}
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                    placeholder="Ej. 20"
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={applyingDiscount}
                  className="py-2.5 px-4 bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 text-slate-950 font-bold rounded-lg text-sm transition cursor-pointer"
                >
                  {applyingDiscount ? 'Aplicando...' : `Aplicar ${discountPercent || 0}% Descuento`}
                </button>

                <button
                  type="button"
                  disabled={applyingDiscount}
                  onClick={() => setDiscountPercent('0')}
                  className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-lg text-xs transition cursor-pointer"
                >
                  Preparar Restauracion (0%)
                </button>
              </form>
            </section>

            {/* Modulo 2: Promocion por Cantidad con Seleccion de Productos */}
            <section className="bg-slate-900 border border-emerald-800/60 rounded-xl p-6">
              <div className="mb-4">
                <h2 className="text-lg font-bold text-emerald-300">
                  Promocion por Cantidad: Descuento en el Siguiente Producto
                </h2>
                <p className="text-xs text-slate-400">
                  Configura la cantidad minima, el % de descuento y marca que productos participan. Si un producto tiene descuento por categoria activo, no acumulara esta promocion.
                </p>
              </div>

              <form onSubmit={handleSaveVolumePromo} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Si compra esta cantidad de productos:
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={20}
                      value={volMinQty}
                      onChange={(e) => setVolMinQty(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      % de descuento en el siguiente producto:
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={90}
                      value={volDiscountPct}
                      onChange={(e) => setVolDiscountPct(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingVolPromo}
                    className="py-2.5 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg text-sm transition cursor-pointer"
                  >
                    {savingVolPromo
                      ? 'Guardando...'
                      : `Guardar Regla (${selectedPromoProducts.length} elegidos)`}
                  </button>
                </div>

                <div className="border-t border-slate-800 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-bold text-slate-300">
                      Selecciona los productos donde aplica la promocion:
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPromoProducts(
                            products
                              .filter((p) => !p.discountPercent || p.discountPercent <= 0)
                              .map((p) => p.productId)
                          )
                        }
                        className="text-xs text-cyan-400 hover:underline cursor-pointer"
                      >
                        Marcar sin dcto. categoria
                      </button>
                      <span className="text-slate-600">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedPromoProducts([])}
                        className="text-xs text-slate-400 hover:underline cursor-pointer"
                      >
                        Limpiar seleccion
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                    {products.map((prod) => {
                      const checked = selectedPromoProducts.includes(prod.productId);
                      const hasCatDiscount = (prod.discountPercent || 0) > 0;

                      return (
                        <label
                          key={prod.productId}
                          className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition ${
                            checked
                              ? 'bg-emerald-950/40 border-emerald-600 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePromoProduct(prod.productId)}
                            className="mt-0.5 accent-emerald-500 cursor-pointer"
                          />
                          <div className="leading-tight">
                            <p className="font-bold">{prod.name}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {prod.category} · S/ {prod.cyberPrice}
                            </p>
                            {hasCatDiscount && (
                              <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">
                                Tiene -{prod.discountPercent}% categoria (no acumula)
                              </span>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </form>
            </section>

            {lowStockProducts.length > 0 && (
              <section className="bg-rose-950/30 border border-rose-800/80 rounded-xl p-5">
                <h2 className="text-base font-bold text-rose-300 mb-3">
                  Productos que requieren actualizacion urgente (Agotados o Stock menor o igual a 5)
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {lowStockProducts.map((p) => (
                    <div
                      key={p.productId}
                      className="bg-slate-950/90 border border-rose-900/60 p-3.5 rounded-lg flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{p.name}</p>
                        <span className="text-xs text-rose-400 font-semibold">
                          {p.stock === 0 ? 'AGOTADO (0 unid.)' : `Quedan solo ${p.stock} unid.`}
                        </span>
                      </div>
                      <button
                        onClick={() =>
                          setStockDrafts((prev) => ({ ...prev, [p.productId]: p.stock + 10 }))
                        }
                        className="px-2.5 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded cursor-pointer"
                      >
                        +10 rapido
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-800">
                <h2 className="text-lg font-bold">Catalogo Completo en DynamoDB</h2>
                <p className="text-xs text-slate-400">
                  Ajusta las cantidades con los botones o escribe el valor y presiona Guardar.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950 text-slate-400 text-xs uppercase">
                    <tr>
                      <th className="p-4">Producto</th>
                      <th className="p-4">Categoria</th>
                      <th className="p-4">Precio Cyber</th>
                      <th className="p-4">Estado</th>
                      <th className="p-4">Modificar Stock</th>
                      <th className="p-4 text-right">Accion</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {products.map((prod) => {
                      const draft = stockDrafts[prod.productId] ?? prod.stock;
                      const changed = draft !== prod.stock;
                      const hasDiscount = (prod.discountPercent || 0) > 0 && prod.originalPrice;

                      return (
                        <tr key={prod.productId} className="hover:bg-slate-800/40">
                          <td className="p-4">
                            <p className="font-bold text-white">{prod.name}</p>
                            <p className="text-xs text-slate-500">{prod.productId}</p>
                          </td>
                          <td className="p-4 text-slate-300">{prod.category}</td>
                          <td className="p-4">
                            <span className="font-bold text-emerald-400">S/ {prod.cyberPrice}</span>
                            {hasDiscount && (
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-xs line-through text-slate-500">
                                  S/ {prod.originalPrice}
                                </span>
                                <span className="text-[11px] font-bold px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                                  -{prod.discountPercent}%
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="p-4">
                            {prod.stock === 0 ? (
                              <span className="px-2.5 py-1 text-xs font-bold rounded bg-rose-950 text-rose-400 border border-rose-800">
                                Agotado
                              </span>
                            ) : prod.stock <= 5 ? (
                              <span className="px-2.5 py-1 text-xs font-bold rounded bg-amber-950 text-amber-300 border border-amber-800">
                                Stock Bajo
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 text-xs font-bold rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
                                Disponible
                              </span>
                            )}
                          </td>
                          <td className="p-4">
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() =>
                                  setStockDrafts((prev) => ({
                                    ...prev,
                                    [prod.productId]: Math.max(0, draft - 1),
                                  }))
                                }
                                className="w-7 h-7 bg-slate-800 hover:bg-slate-700 rounded font-bold cursor-pointer"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={0}
                                value={draft}
                                onChange={(e) =>
                                  setStockDrafts((prev) => ({
                                    ...prev,
                                    [prod.productId]: Math.max(0, Number(e.target.value)),
                                  }))
                                }
                                className="w-16 text-center py-1 bg-slate-950 border border-slate-700 rounded font-bold"
                              />
                              <button
                                onClick={() =>
                                  setStockDrafts((prev) => ({
                                    ...prev,
                                    [prod.productId]: draft + 1,
                                  }))
                                }
                                className="w-7 h-7 bg-slate-800 hover:bg-slate-700 rounded font-bold cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => handleSaveStock(prod.productId)}
                              disabled={!changed || savingId === prod.productId}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                                changed
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {savingId === prod.productId ? 'Guardando...' : 'Guardar'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4">Agregar Nuevo Producto al Catalogo</h2>
              <form onSubmit={handleCreateProduct} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="ID (ej. microondas-lg)"
                    value={newProd.productId}
                    onChange={(e) => setNewProd({ ...newProd, productId: e.target.value })}
                    className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Nombre del producto"
                    value={newProd.name}
                    onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                    className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm"
                  />
                  <select
                    required
                    value={newProd.category}
                    onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}
                    className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-100"
                  >
                    {DEFAULT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="Precio (S/)"
                    value={newProd.cyberPrice}
                    onChange={(e) => setNewProd({ ...newProd, cyberPrice: e.target.value })}
                    className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm"
                  />
                  <input
                    type="number"
                    required
                    min={0}
                    placeholder="Stock"
                    value={newProd.stock}
                    onChange={(e) => setNewProd({ ...newProd, stock: e.target.value })}
                    className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-800">
                  <div className="flex items-center gap-4">
                    <label className="px-4 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-xs font-bold rounded-lg border border-cyan-500/50 cursor-pointer transition">
                      Seleccionar Imagen (JPG / PNG)
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                    {imagePreview ? (
                      <div className="flex items-center gap-2">
                        <img
                          src={imagePreview}
                          alt="Vista previa"
                          className="w-12 h-12 object-cover rounded-lg border border-slate-700"
                        />
                        <span className="text-xs text-emerald-400 font-medium">
                          {imageFile?.name}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Sin imagen seleccionada (usara respaldo por defecto)
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg text-sm cursor-pointer transition"
                  >
                    Crear Producto
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {activeTab === 'orders' && (
          <section className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-800">
              <h2 className="text-lg font-bold">Historial de Compras de Clientes</h2>
              <p className="text-xs text-slate-400">
                Ordenes procesadas desde SQS FIFO y registradas en CyberDay_Orders.
              </p>
            </div>

            {orders.length === 0 ? (
              <p className="p-8 text-center text-slate-400 text-sm">
                Aun no hay ordenes registradas en DynamoDB.
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {orders.map((ord) => {
                  const total =
                    typeof ord.total === 'number'
                      ? ord.total
                      : (ord.price || 0) * (ord.quantity || 1);

                  return (
                    <div key={ord.orderId} className="p-5 hover:bg-slate-800/30">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 mb-3">
                        <div>
                          <span className="text-xs font-mono text-slate-400">
                            Orden: {ord.orderId}
                          </span>
                          <p className="text-sm font-bold text-white mt-0.5">
                            Cliente: {ord.userEmail || ord.userId}
                          </p>
                          {ord.shippingAddress && (
                            <p className="text-xs text-cyan-300 mt-0.5">
                              Direccion: {ord.shippingAddress}
                            </p>
                          )}
                        </div>

                        <div className="text-left md:text-right">
                          <span className="px-2.5 py-1 text-xs font-bold rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
                            {ord.status}
                          </span>
                          <p className="text-lg font-extrabold text-emerald-400 mt-1">S/ {total}</p>
                          <p className="text-xs text-slate-500">
                            {ord.createdAt
                              ? new Date(ord.createdAt).toLocaleString('es-PE')
                              : 'Fecha no registrada'}
                          </p>
                        </div>
                      </div>

                      <div className="bg-slate-950 border border-slate-800/80 rounded-lg p-3 text-xs space-y-1">
                        {Array.isArray(ord.items) && ord.items.length > 0 ? (
                          ord.items.map((item, idx) => (
                            <div key={idx} className="flex justify-between text-slate-300">
                              <span>
                                {item.quantity}x {item.name}
                              </span>
                              <span className="font-semibold">S/ {item.price * item.quantity}</span>
                            </div>
                          ))
                        ) : (
                          <div className="flex justify-between text-slate-300">
                            <span>
                              {ord.quantity || 1}x {ord.productId}
                            </span>
                            <span className="font-semibold">S/ {total}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'users' && (
          <section className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-800">
              <h2 className="text-lg font-bold">Usuarios Registrados en DynamoDB</h2>
              <p className="text-xs text-slate-400">
                Cuentas creadas en la tabla CyberDay_Users y resumen de actividad.
              </p>
            </div>

            {usersWithStats.length === 0 ? (
              <p className="p-8 text-center text-slate-400 text-sm">
                Aun no hay usuarios registrados en CyberDay_Users.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950 text-slate-400 text-xs uppercase">
                    <tr>
                      <th className="p-4">Nombre</th>
                      <th className="p-4">Correo</th>
                      <th className="p-4">Direccion</th>
                      <th className="p-4 text-center">Compras</th>
                      <th className="p-4 text-right">Total Gastado</th>
                      <th className="p-4 text-right">Fecha Registro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {usersWithStats.map((u) => (
                      <tr key={u.email} className="hover:bg-slate-800/40">
                        <td className="p-4">
                          <p className="font-bold text-white">{u.name}</p>
                          <p className="text-xs font-mono text-slate-500">{u.userId.slice(0, 8)}...</p>
                        </td>
                        <td className="p-4 text-cyan-300 font-medium">{u.email}</td>
                        <td className="p-4 text-xs text-slate-300">
                          {u.address || 'Sin direccion'}
                        </td>
                        <td className="p-4 text-center">
                          <span className="px-2.5 py-1 text-xs font-bold rounded bg-slate-800 text-slate-200 border border-slate-700">
                            {u.ordersCount}
                          </span>
                        </td>
                        <td className="p-4 text-right font-bold text-emerald-400">
                          S/ {u.totalSpent.toLocaleString()}
                        </td>
                        <td className="p-4 text-right text-xs text-slate-400">
                          {u.createdAt
                            ? new Date(u.createdAt).toLocaleString('es-PE')
                            : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'reports' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 rounded-xl">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'day', label: 'Hoy (Dia)' },
                    { id: 'week', label: 'Ultimos 7 dias (Semana)' },
                    { id: 'month', label: 'Este Mes' },
                    { id: 'year', label: 'Este Ano' },
                  ] as { id: ReportPeriod; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setPeriod(tab.id)}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                      period === tab.id
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                onClick={exportCSV}
                disabled={reportData.ordersCount === 0}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold rounded-lg text-xs transition cursor-pointer"
              >
                Descargar Reporte CSV
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
                <span className="text-xs text-slate-400 uppercase font-bold">Ingresos Totales</span>
                <p className="text-3xl font-extrabold text-emerald-400 mt-2">
                  S/ {reportData.totalRevenue.toLocaleString()}
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
                <span className="text-xs text-slate-400 uppercase font-bold">
                  Ordenes Realizadas
                </span>
                <p className="text-3xl font-extrabold text-cyan-400 mt-2">
                  {reportData.ordersCount}
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
                <span className="text-xs text-slate-400 uppercase font-bold">
                  Unidades Vendidas
                </span>
                <p className="text-3xl font-extrabold text-amber-400 mt-2">
                  {reportData.totalUnits}
                </p>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-800">
                <h3 className="font-bold">Rendimiento por Producto en el Periodo Seleccionado</h3>
              </div>

              {reportData.topProducts.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-400">
                  No se registran ventas en este rango de tiempo.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950 text-slate-400 text-xs uppercase">
                    <tr>
                      <th className="p-4">Producto</th>
                      <th className="p-4">Unidades Vendidas</th>
                      <th className="p-4 text-right">Ingresos Generados</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {reportData.topProducts.map((item, i) => (
                      <tr key={i}>
                        <td className="p-4 font-bold text-white">{item.name}</td>
                        <td className="p-4 text-slate-300">{item.units} unid.</td>
                        <td className="p-4 text-right font-bold text-emerald-400">
                          S/ {item.revenue.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}