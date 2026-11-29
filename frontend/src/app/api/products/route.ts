import { NextResponse } from 'next/server';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '@/lib/aws';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await ddb.send(
      new ScanCommand({ TableName: 'CyberDay_Inventory' })
    );

    const products = (data.Items || []).filter(
      (item) =>
        !item.isSystemConfig &&
        typeof item.productId === 'string' &&
        !item.productId.startsWith('CONFIG_')
    );

    return NextResponse.json(products);
  } catch (error) {
    console.error('Error leyendo DynamoDB:', error);
    return NextResponse.json(
      { error: 'Error al cargar el catalogo' },
      { status: 500 }
    );
  }
}
