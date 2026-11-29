import { SQSClient, ReceiveMessageCommand, DeleteMessageCommand } from '@aws-sdk/client-sqs';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { readFileSync } from 'fs';

// Cargar variables desde .env.local sin dependencias externas
const envFile = readFileSync('.env.local', 'utf-8');
for (const line of envFile.split('\n')) {
  const [key, ...rest] = line.trim().split('=');
  if (key && rest.length > 0 && !key.startsWith('#')) {
    process.env[key] = rest.join('=').trim();
  }
}

const region = process.env.AWS_REGION || 'us-east-2';
const queueUrl = process.env.SQS_ORDERS_FIFO_URL;

const sqs = new SQSClient({ region });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));

async function processPayment(order) {
  // Simula validaci?n con pasarela de pagos (300ms)
  await new Promise((resolve) => setTimeout(resolve, 300));
  return {
    transactionId: `TXN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    approved: true,
  };
}

async function pollQueue() {
  console.log(`Worker activo escuchando cola SQS FIFO en ${region}...`);

  while (true) {
    try {
      const response = await sqs.send(
        new ReceiveMessageCommand({
          QueueUrl: queueUrl,
          MaxNumberOfMessages: 10,
          WaitTimeSeconds: 20, // Long Polling: reduce costos y latencia
          AttributeNames: ['MessageGroupId'],
        })
      );

      if (!response.Messages || response.Messages.length === 0) {
        continue;
      }

      for (const message of response.Messages) {
        const order = JSON.parse(message.Body);
        console.log(`Procesando orden ${order.orderId} | Producto: ${order.productId} | Total: $${order.total}`);

        const payment = await processPayment(order);

        if (payment.approved) {
          // 1. Guardar orden confirmada en DynamoDB
          await ddb.send(
            new PutCommand({
              TableName: 'CyberDay_Orders',
              Item: {
                ...order,
                status: 'PAID',
                transactionId: payment.transactionId,
                paidAt: new Date().toISOString(),
              },
            })
          );

          // 2. Eliminar mensaje de SQS FIFO para confirmar procesamiento
          await sqs.send(
            new DeleteMessageCommand({
              QueueUrl: queueUrl,
              ReceiptHandle: message.ReceiptHandle,
            })
          );

          console.log(`Pago confirmado (${payment.transactionId}) y mensaje eliminado de la cola.`);
        }
      }
    } catch (error) {
      console.error('Error procesando lote de SQS:', error);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

pollQueue();
