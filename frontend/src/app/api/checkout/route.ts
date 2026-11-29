import { NextResponse } from 'next/server';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { SendMessageCommand } from '@aws-sdk/client-sqs';
import { ddb, sqs } from '@/lib/aws';
import { randomUUID } from 'crypto';

interface CartItemInput {
  productId: string;
  name: string;
  quantity: number;
  price: number;
}

export async function POST(req: Request) {
  try {
    const { userId, userEmail, shippingAddress, items } = (await req.json()) as {
      userId: string;
      userEmail?: string;
      shippingAddress?: string;
      items: CartItemInput[];
    };

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'El carrito esta vacio.' }, { status: 400 });
    }

    const orderId = randomUUID();
    const total = items.reduce((acc, item) => acc + item.price * item.quantity, 0);

    await ddb.send(new TransactWriteCommand({
      TransactItems: items.map((item) => ({
        Update: {
          TableName: 'CyberDay_Inventory',
          Key: { productId: item.productId },
          UpdateExpression: 'SET stock = stock - :qty',
          ConditionExpression: 'stock >= :qty',
          ExpressionAttributeValues: {
            ':qty': item.quantity,
          },
        },
      })),
    }));

    await sqs.send(new SendMessageCommand({
      QueueUrl: process.env.SQS_ORDERS_FIFO_URL,
      MessageGroupId: userId || 'guest-cart',
      MessageDeduplicationId: orderId,
      MessageBody: JSON.stringify({
        orderId,
        userId,
        userEmail: userEmail || 'invitado',
        shippingAddress: shippingAddress || 'No especificada',
        items,
        total,
        status: 'RESERVED',
        createdAt: Date.now(),
      }),
    }));

    return NextResponse.json(
      { orderId, status: 'RESERVED', total, message: 'Compra de carrito reservada con exito.' },
      { status: 202 }
    );
  } catch (error: unknown) {
    if (
      error &&
      typeof error === 'object' &&
      'name' in error &&
      error.name === 'TransactionCanceledException'
    ) {
      return NextResponse.json(
        { error: 'Uno o mas productos de tu carrito ya no tienen stock suficiente.' },
        { status: 409 }
      );
    }
    console.error('Error en checkout de carrito:', error);
    return NextResponse.json({ error: 'Error interno procesando el carrito.' }, { status: 500 });
  }
}
