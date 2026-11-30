import { NextResponse } from 'next/server';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({ region: process.env.AWS_REGION || 'us-east-2' });
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = 'CyberDay_Inventory';
const CONFIG_ID = 'CONFIG_VOLUME_PROMO';

export async function GET() {
  try {
    const res = await docClient.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { productId: CONFIG_ID },
      })
    );

    if (!res.Item) {
      return NextResponse.json({
        active: false,
        minQty: 2,
        discountPercent: 0,
        eligibleProductIds: [],
      });
    }

    const eligibleProductIds = Array.isArray(res.Item.eligibleProductIds)
      ? res.Item.eligibleProductIds
      : [];

    return NextResponse.json({
      active: Number(res.Item.discountPercent) > 0 && eligibleProductIds.length > 0,
      minQty: Number(res.Item.minQty || 2),
      discountPercent: Number(res.Item.discountPercent || 0),
      eligibleProductIds,
    });
  } catch (error) {
    console.error('Error leyendo config de promo por volumen:', error);
    return NextResponse.json({
      active: false,
      minQty: 2,
      discountPercent: 0,
      eligibleProductIds: [],
    });
  }
}

export async function POST(req: Request) {
  const adminKey = req.headers.get('x-admin-key');
  const expectedKey = process.env.ADMIN_PASSWORD || 'admin123';

  if (adminKey !== expectedKey) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const { minQty, discountPercent, eligibleProductIds } = await req.json();
    const qty = Number(minQty);
    const pct = Number(discountPercent);
    const selectedIds: string[] = Array.isArray(eligibleProductIds)
      ? eligibleProductIds
      : [];

    if (isNaN(qty) || qty < 1 || isNaN(pct) || pct < 0 || pct > 90) {
      return NextResponse.json(
        { error: 'Cantidad minima (>= 1) o porcentaje (0% - 90%) invalidos.' },
        { status: 400 }
      );
    }

    if (pct > 0 && selectedIds.length === 0) {
      return NextResponse.json(
        { error: 'Selecciona al menos un producto para aplicar la promocion.' },
        { status: 400 }
      );
    }

    await docClient.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: {
          productId: CONFIG_ID,
          isSystemConfig: true,
          minQty: qty,
          discountPercent: pct,
          eligibleProductIds: selectedIds,
          updatedAt: Date.now(),
        },
      })
    );

    return NextResponse.json({
      message:
        pct === 0
          ? 'Promocion por cantidad desactivada.'
          : `Promocion activada en ${selectedIds.length} producto(s): al llevar ${qty}, el siguiente tiene ${pct}% OFF.`,
    });
  } catch (error) {
    console.error('Error guardando promo por volumen:', error);
    return NextResponse.json(
      { error: 'Error interno al guardar la promocion.' },
      { status: 500 }
    );
  }
}