import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { calculateVolumeDiscount, VolumePromoConfig } from '@/lib/volumePromo';

const region = process.env.AWS_REGION || 'us-east-2';
const ddbClient = new DynamoDBClient({ region });
const docClient = DynamoDBDocumentClient.from(ddbClient, {
  marshallOptions: { removeUndefinedValues: true },
});
const sqsClient = new SQSClient({ region });

const INVENTORY_TABLE = 'CyberDay_Inventory';
const ORDERS_TABLE = 'CyberDay_Orders';
const SQS_QUEUE_URL = process.env.AWS_SQS_QUEUE_URL || '';

export async function POST(req: Request) {
  try {
    const { userId, userEmail, shippingAddress, items } = await req.json();
    if (!userId || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Datos de compra incompletos o carrito vacio.' }, { status: 400 });
    }

    const [promoRes, ...productSnapshots] = await Promise.all([
      docClient.send(new GetCommand({ TableName: INVENTORY_TABLE, Key: { productId: 'CONFIG_VOLUME_PROMO' } })),
      ...items.map((it: { productId: string }) =>
        docClient.send(new GetCommand({ TableName: INVENTORY_TABLE, Key: { productId: it.productId } }))
      ),
    ]);

    const promoItem = promoRes.Item;
    const promoConfig: VolumePromoConfig | null = promoItem
      ? {
          active:
            Number(promoItem.discountPercent) > 0 &&
            Array.isArray(promoItem.eligibleProductIds) &&
            promoItem.eligibleProductIds.length > 0,
          minQty: Number(promoItem.minQty || 2),
          discountPercent: Number(promoItem.discountPercent || 0),
          eligibleProductIds: promoItem.eligibleProductIds || [],
        }
      : null;

    const verifiedItems = [];
    for (let i = 0; i < items.length; i++) {
      const reqItem = items[i];
      const dbItem = productSnapshots[i].Item;
      const qty = Number(reqItem.quantity);

      if (!dbItem || isNaN(qty) || qty <= 0) {
        return NextResponse.json({ error: `Producto invalido: ${reqItem.productId}` }, { status: 400 });
      }
      if (Number(dbItem.stock) < qty) {
        return NextResponse.json(
          { error: `Stock insuficiente para "${dbItem.name}". Disponible: ${dbItem.stock}.` },
          { status: 409 }
        );
      }

      verifiedItems.push({
        productId: dbItem.productId,
        name: dbItem.name,
        price: Number(dbItem.cyberPrice),
        ...(dbItem.originalPrice !== undefined ? { originalPrice: Number(dbItem.originalPrice) } : {}),
        discountPercent: dbItem.discountPercent ? Number(dbItem.discountPercent) : 0,
        quantity: qty,
      });
    }

    const { subtotal, volumeDiscountAmount, finalTotal } = calculateVolumeDiscount(verifiedItems, promoConfig);

    await docClient.send(
      new TransactWriteCommand({
        TransactItems: verifiedItems.map((item) => ({
          Update: {
            TableName: INVENTORY_TABLE,
            Key: { productId: item.productId },
            UpdateExpression: 'SET stock = stock - :qty',
            ConditionExpression: 'stock >= :qty',
            ExpressionAttributeValues: { ':qty': item.quantity },
          },
        })),
      })
    );

    const orderId = randomUUID();
    const orderPayload = {
      orderId,
      userId,
      userEmail: userEmail || 'sin-correo',
      shippingAddress: shippingAddress || 'Sin direccion',
      items: verifiedItems,
      subtotal,
      volumeDiscount: volumeDiscountAmount,
      total: finalTotal,
      status: 'CONFIRMED',
      createdAt: Date.now(),
    };

    await docClient.send(new PutCommand({ TableName: ORDERS_TABLE, Item: orderPayload }));

    if (SQS_QUEUE_URL) {
      try {
        await sqsClient.send(
          new SendMessageCommand({
            QueueUrl: SQS_QUEUE_URL,
            MessageBody: JSON.stringify(orderPayload),
            MessageGroupId: 'cyberday-orders',
            MessageDeduplicationId: orderId,
          })
        );
      } catch (sqsErr) {
        console.warn('Advertencia SQS FIFO (orden ya guardada en DynamoDB):', sqsErr);
      }
    }

    return NextResponse.json({
      orderId,
      subtotal,
      volumeDiscount: volumeDiscountAmount,
      total: finalTotal,
      status: 'CONFIRMED',
    });
  } catch (error: unknown) {
    const errObj = error as { name?: string; message?: string };
    if (errObj?.name === 'TransactionCanceledException') {
      return NextResponse.json(
        { error: 'Uno de los productos se agoto justo antes de confirmar tu compra.' },
        { status: 409 }
      );
    }
    console.error('Error detallado en checkout:', error);
    return NextResponse.json(
      { error: `Error AWS (${errObj?.name || 'Error'}): ${errObj?.message || 'Error interno procesando la compra.'}` },
      { status: 500 }
    );
  }
} 