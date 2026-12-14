const BASE_URL = "https://main.d11psler28hc0m.amplifyapp.com"; // Cambia si usas el nuevo dominio
const PRODUCT_ID = "refri-side-600"; // Asegúrate de que tenga stock >= 10
const TOTAL_ORDERS = 10;

async function runSqsFifoTest() {
  console.log(`=== INICIANDO PRUEBA CP-005: ${TOTAL_ORDERS} ÓRDENES CONSECUTIVAS EN SQS FIFO ===`);
  console.log(`Destino: ${BASE_URL}/api/checkout | Producto: ${PRODUCT_ID}\n`);

  const orderIds = new Set();

  for (let i = 1; i <= TOTAL_ORDERS; i++) {
    const payload = {
      userId: `fifo-eval-${i}`,
      userName: `Cliente FIFO #${i}`,
      userEmail: `fifo${i}@cyberday.test`,
      address: `Calle Prueba FIFO ${i}`,
      items: [{ productId: PRODUCT_ID, quantity: 1 }]
    };

    const start = Date.now();
    const res = await fetch(`${BASE_URL}/api/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const elapsed = Date.now() - start;
    const data = await res.json();

    if (res.status === 200 && data.orderId) {
      orderIds.add(data.orderId);
      console.log(`Orden #${String(i).padStart(2, "0")} -> [HTTP 200 OK] (${elapsed} ms) | orderId: ${data.orderId}`);
    } else {
      console.log(`Orden #${String(i).padStart(2, "0")} -> [ERROR ${res.status}] (${elapsed} ms) | ${JSON.stringify(data)}`);
    }
  }

  console.log("\n=== RESUMEN PASO 1 (CP-005) ===");
  console.log(`Órdenes enviadas      : ${TOTAL_ORDERS}`);
  console.log(`Respuestas HTTP 200   : ${orderIds.size}`);
  console.log(`OrderIDs únicos       : ${orderIds.size === TOTAL_ORDERS ? "10/10 ÚNICOS (OK)" : "REVISAR"}`);
}

runSqsFifoTest();
