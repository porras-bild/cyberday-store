import { NextResponse } from 'next/server';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '@/lib/aws';

export async function GET(req: Request) {
  const secret = req.headers.get('x-admin-key');
  if (!secret || secret !== (process.env.ADMIN_PASSWORD || 'admin123')) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  try {
    const result = await ddb.send(
      new ScanCommand({
        TableName: 'CyberDay_Orders',
      })
    );

    const orders = (result.Items || []).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );

    return NextResponse.json(orders);
  } catch (error) {
    console.error('Error leyendo ordenes:', error);
    return NextResponse.json({ error: 'Error al consultar compras.' }, { status: 500 });
  }
}
