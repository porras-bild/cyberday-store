const BASE_URL = "https://main.d11psler28hc0m.amplifyapp.com"; // Cambia por tu dominio activo en Amplify si creaste uno nuevo

const ENDPOINTS = [
  { name: "GET /api/admin/inventory", url: "/api/admin/inventory", method: "GET" },
  { name: "GET /api/admin/orders", url: "/api/admin/orders", method: "GET" },
  { name: "GET /api/admin/user", url: "/api/admin/user", method: "GET" },
  {
    name: "POST /api/admin/discount",
    url: "/api/admin/discount",
    method: "POST",
    body: JSON.stringify({ category: "Televisores", discountPercentage: 10 })
  },
  {
    name: "POST /api/admin/volume-promo",
    url: "/api/admin/volume-promo",
    method: "POST",
    body: JSON.stringify({ enabled: false, minQuantity: 2, discountPercentage: 10, productIds: [] })
  }
];

// 5 vectores de ataque por cada uno de los 5 endpoints = 25 peticiones no autorizadas
const ATTACK_VECTORS = [
  { label: "Sin cabecera x-admin-key", headers: { "Content-Type": "application/json" } },
  { label: "x-admin-key vacía", headers: { "Content-Type": "application/json", "x-admin-key": "" } },
  { label: "Clave falsa '123456'", headers: { "Content-Type": "application/json", "x-admin-key": "123456" } },
  { label: "Clave falsa 'admin123'", headers: { "Content-Type": "application/json", "x-admin-key": "admin123" } },
  { label: "Inyección ' OR '1'='1", headers: { "Content-Type": "application/json", "x-admin-key": "' OR '1'='1" } }
];

async function runSecurityTest() {
  console.log("=== INICIANDO PRUEBA CP-007: CONTROL DE ACCESO ADMINISTRATIVO (25 PETICIONES) ===");
  console.log(`Destino: ${BASE_URL}\n`);

  let total = 0;
  let blocked401 = 0;
  let under500ms = 0;
  let maxLatency = 0;

  for (const ep of ENDPOINTS) {
    for (const vec of ATTACK_VECTORS) {
      total++;
      const start = Date.now();
      const res = await fetch(`${BASE_URL}${ep.url}`, {
        method: ep.method,
        headers: vec.headers,
        body: ep.body
      });
      const elapsed = Date.now() - start;
      if (elapsed > maxLatency) maxLatency = elapsed;

      const is401 = res.status === 401;
      const isFast = elapsed < 500;
      if (is401) blocked401++;
      if (isFast) under500ms++;

      const tag = is401 ? "[BLOQUEADO 401]" : `[ALERTA HTTP ${res.status}]`;
      console.log(
        `#${String(total).padStart(2, "0")} | ${ep.name.padEnd(28)} | ${vec.label.padEnd(25)} -> ${tag} (${elapsed} ms)`
      );
    }
  }

  console.log("\n=== RESUMEN DE EJECUCIÓN CP-007 ===");
  console.log(`Total de intentos no autorizados : ${total}`);
  console.log(`Rechazados con HTTP 401          : ${blocked401}/${total} (${((blocked401 / total) * 100).toFixed(0)} %)`);
  console.log(`Respuestas en < 500 ms           : ${under500ms}/${total} (Latencia máx: ${maxLatency} ms)`);
  console.log(`Estado de aprobación CP-007      : ${blocked401 === 25 ? "APROBADO (100 % BLOQUEO)" : "REVISAR"}`);
}

runSecurityTest();
