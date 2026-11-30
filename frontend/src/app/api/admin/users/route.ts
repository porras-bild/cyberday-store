import { NextResponse } from 'next/server';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '@/lib/aws';

export async function GET(req: Request) {
  try {
    const adminKey = req.headers.get('x-admin-key');
    if (!adminKey || adminKey !== process.env.ADMIN_SECRET_KEY) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const result = await ddb.send(
      new ScanCommand({
        TableName: 'CyberDay_Users',
      })
    );

    const users = (result.Items || []).map(({ passwordHash, ...safeUser }) => safeUser);

    return NextResponse.json(users);
  } catch (error) {
    console.error('Error listando usuarios:', error);
    return NextResponse.json({ error: 'Error obteniendo usuarios.' }, { status: 500 });
  }
}