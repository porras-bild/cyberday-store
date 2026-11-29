import { NextResponse } from 'next/server';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '@/lib/aws';

export async function GET() {
  try {
    const data = await ddb.send(new ScanCommand({
      TableName: 'CyberDay_Inventory',
    }));
    return NextResponse.json(data.Items || []);
  } catch (error) {
    console.error('Error leyendo DynamoDB:', error);
    return NextResponse.json({ error: 'Error al cargar el catalogo' }, { status: 500 });
  }
}
