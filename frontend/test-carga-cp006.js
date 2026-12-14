import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

// Métricas separadas por endpoint para verificar los umbrales de CP-006
const latenciaProducts = new Trend('latencia_api_products', true);
const latenciaCheckout = new Trend('latencia_api_checkout', true);
const tasaError5xx = new Rate('errores_http_5xx');

export const options = {
  vus: 50,
  duration: '20s',
  thresholds: {
    'latencia_api_products': ['avg<=500'],
    'latencia_api_checkout': ['avg<=1500'],
    'errores_http_5xx': ['rate<0.01'],
  },
};

const BASE_URL = 'https://main.d11psler28hc0m.amplifyapp.com'; // Reemplaza por tu dominio activo en Amplify si creaste uno nuevo
const PRODUCT_ID = 'cafetera-espresso-pro';

export default function () {
  // 1. Consulta del catálogo (/api/products)
  const resProducts = http.get(`${BASE_URL}/api/products`);
  latenciaProducts.add(resProducts.timings.duration);
  tasaError5xx.add(resProducts.status >= 500);

  check(resProducts, {
    'GET /api/products -> HTTP 200': (r) => r.status === 200,
  });

  // 2. Transacción de compra (/api/checkout)
  const payload = JSON.stringify({
    userId: `k6-vu-${__VU}`,
    userName: `Usuario Carga VU ${__VU}`,
    userEmail: `vu${__VU}@cyberday.test`,
    address: `Av. Prueba Carga #${__VU}`,
    items: [{ productId: PRODUCT_ID, quantity: 1 }],
  });

  const resCheckout = http.post(`${BASE_URL}/api/checkout`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });
  latenciaCheckout.add(resCheckout.timings.duration);
  tasaError5xx.add(resCheckout.status >= 500);

  check(resCheckout, {
    'POST /api/checkout -> HTTP 200': (r) => r.status === 200,
  });

  sleep(0.5);
}
