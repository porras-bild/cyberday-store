import { NextResponse } from 'next/server';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '@/lib/aws';

export async function GET(req: Request) {
  const secret = req.headers.get('x-admin-key');
  const expectedKey = process.env.ADMIN_PASSWORD || process.env.ADMIN_SECRET_KEY || 'admin123';

  if (!secret || secret !== expectedKey) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  try {
    const result = await ddb.send(
      new ScanCommand({
        TableName: 'CyberDay_Users',
      })
    );

    const users = (result.Items || [])
      .map(({ passwordHash, ...safeUser }) => safeUser)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    return NextResponse.json(users);
  } catch (error) {
    console.error('Error leyendo usuarios:', error);
    return NextResponse.json({ error: 'Error al consultar usuarios.' }, { status: 500 });
  }
}
