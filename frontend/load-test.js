import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 50,
  duration: '20s',
};

const BASE_URL = 'https://main.d11psler28hc0m.amplifyapp.com';

export default function () {
  const resProducts = http.get(`${BASE_URL}/api/products`);
  check(resProducts, { 'products status 200': (r) => r.status === 200 });

  // Validación de rechazo controlado en checkout (sin descontar stock real)
  const resCheck = http.post(
    `${BASE_URL}/api/checkout`,
    JSON.stringify({ userId: '', items: [] }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(resCheck, { 'checkout sin error 5xx': (r) => r.status < 500 });

  sleep(0.5);
}