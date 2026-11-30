import { NextResponse } from 'next/server';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({ region: process.env.AWS_REGION || 'us-east-2' });
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = 'CyberDay_Inventory';

export async function POST(req: Request) {
  const adminKey = req.headers.get('x-admin-key');
  const expectedKey = process.env.ADMIN_PASSWORD || 'admin123';

  if (adminKey !== expectedKey) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const { category, discountPercent } = await req.json();
    const pct = Number(discountPercent);

    if (!category || isNaN(pct) || pct < 0 || pct > 90) {
      return NextResponse.json(
        { error: 'Categoria invalida o porcentaje fuera de rango (0% - 90%).' },
        { status: 400 }
      );
    }

    const scanRes = await docClient.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        FilterExpression: 'category = :cat',
        ExpressionAttributeValues: { ':cat': category },
      })
    );

    const items = scanRes.Items || [];
    if (items.length === 0) {
      return NextResponse.json(
        { error: `No hay productos registrados en la categoria "${category}".` },
        { status: 404 }
      );
    }

    await Promise.all(
      items.map((item) => {
        const basePrice = Number(item.originalPrice ?? item.cyberPrice);
        const newCyberPrice =
          pct === 0 ? basePrice : Math.round(basePrice * (1 - pct / 100));

        return docClient.send(
          new UpdateCommand({
            TableName: TABLE_NAME,
            Key: { productId: item.productId },
            UpdateExpression:
              'SET cyberPrice = :cp, originalPrice = :op, discountPercent = :dp',
            ExpressionAttributeValues: {
              ':cp': newCyberPrice,
              ':op': basePrice,
              ':dp': pct,
            },
          })
        );
      })
    );

    return NextResponse.json({
      message:
        pct === 0
          ? `Se restauro el precio original en ${items.length} producto(s) de ${category}.`
          : `Descuento del ${pct}% aplicado a ${items.length} producto(s) de ${category}.`,
      updatedCount: items.length,
    });
  } catch (error) {
    console.error('Error aplicando descuento por categoria:', error);
    return NextResponse.json(
      { error: 'Error interno al aplicar el descuento.' },
      { status: 500 }
    );
  }
}