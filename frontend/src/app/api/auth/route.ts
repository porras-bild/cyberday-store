import { NextResponse } from 'next/server';
import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '@/lib/aws';
import { createHash, randomUUID } from 'crypto';

function hashPassword(password: string) {
  return createHash('sha256').update(password).digest('hex');
}

export async function POST(req: Request) {
  try {
    const { action, name, email, address, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json({ error: 'Correo y contrasena requeridos.' }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (action === 'register') {
      if (!name || !address) {
        return NextResponse.json(
          { error: 'Nombre y direccion son obligatorios para registrarse.' },
          { status: 400 }
        );
      }

      const existing = await ddb.send(new GetCommand({
        TableName: 'CyberDay_Users',
        Key: { email: normalizedEmail },
      }));

      if (existing.Item) {
        return NextResponse.json({ error: 'Este correo ya esta registrado.' }, { status: 409 });
      }

      const userId = randomUUID();
      const newUser = {
        email: normalizedEmail,
        userId,
        name: name.trim(),
        address: address.trim(),
        passwordHash: hashPassword(password),
        createdAt: Date.now(),
      };

      await ddb.send(new PutCommand({
        TableName: 'CyberDay_Users',
        Item: newUser,
      }));

      return NextResponse.json(
        { userId, name: newUser.name, email: normalizedEmail, address: newUser.address },
        { status: 201 }
      );
    }

    // Modo Login
    const result = await ddb.send(new GetCommand({
      TableName: 'CyberDay_Users',
      Key: { email: normalizedEmail },
    }));

    if (!result.Item || result.Item.passwordHash !== hashPassword(password)) {
      return NextResponse.json({ error: 'Credenciales invalidas.' }, { status: 401 });
    }

    return NextResponse.json({
      userId: result.Item.userId,
      name: result.Item.name,
      email: result.Item.email,
      address: result.Item.address || 'Sin direccion registrada',
    });
  } catch (error) {
    console.error('Error en auth:', error);
    return NextResponse.json({ error: 'Error interno de autenticacion.' }, { status: 500 });
  }
}
