const BASE_URL = "https://main.d11psler28hc0m.amplifyapp.com"; // Cambia por tu dominio activo en Amplify si creaste uno nuevo
const PRODUCT_ID = "tv-oled-55";
const CONCURRENT_REQUESTS = 20;

async function runConcurrencyTest() {
  console.log(`=== INICIANDO PRUEBA CP-004: ${CONCURRENT_REQUESTS} COMPRAS SIMULTÁNEAS ===`);
  console.log(`Destino: ${BASE_URL}/api/checkout | Producto: ${PRODUCT_ID} (qty: 1)\n`);

  // Construimos las 20 promesas sin await para dispararlas todas al mismo milisegundo
  const requests = Array.from({ length: CONCURRENT_REQUESTS }, (_, index) => {
    const threadId = index + 1;
    const payload = {
      userId: `test-user-${threadId}`,
      userName: `Evaluador Concurrencia ${threadId}`,
      userEmail: `eval${threadId}@cyberday.test`,
      address: `Av. Prueba Concurrente #${threadId}`,
      items: [
        {
          productId: PRODUCT_ID,
          quantity: 1
        }
      ]
    };

    const start = Date.now();
    return fetch(`${BASE_URL}/api/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then(async (res) => {
        const elapsed = Date.now() - start;
        let data = {};
        try {
          data = await res.json();
        } catch (_) {}
        return { threadId, status: res.status, elapsed, data };
      })
      .catch((err) => ({
        threadId,
        status: "ERR",
        elapsed: Date.now() - start,
        data: { error: err.message }
      }));
  });

  // Disparo paralelo real con Promise.all
  const results = await Promise.all(requests);

  // Ordenar salida por hilo y mostrar detalle
  results.sort((a, b) => a.threadId - b.threadId);
  for (const r of results) {
    const tag = r.status === 200 ? "[ÉXITO 200]" : r.status === 409 ? "[BLOQUEADO 409]" : `[OTRO ${r.status}]`;
    const detail = r.status === 200 ? `orderId: ${r.data.orderId}` : (r.data.error || JSON.stringify(r.data));
    console.log(`Hilo #${String(r.threadId).padStart(2, "0")} -> ${tag} (${r.elapsed} ms) | ${detail}`);
  }

  // Resumen final
  const count200 = results.filter((r) => r.status === 200).length;
  const count409 = results.filter((r) => r.status === 409).length;
  const countOther = results.length - count200 - count409;

  console.log("\n=== RESUMEN DE EJECUCIÓN CP-004 ===");
  console.log(`Total de peticiones simultáneas : ${CONCURRENT_REQUESTS}`);
  console.log(`HTTP 200 OK (Órdenes aprobadas) : ${count200}`);
  console.log(`HTTP 409 Conflict (Rechazadas)  : ${count409}`);
  console.log(`Otros códigos / errores         : ${countOther}`);
  console.log(`Estado de aprobación CP-004     : ${count200 === 1 && count409 === 19 ? "APROBADO (CERO SOBREVENTA)" : "REVISAR"}`);
}

runConcurrencyTest();
