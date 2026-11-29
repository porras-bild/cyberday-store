import { NextResponse } from 'next/server';
import { UpdateCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '@/lib/aws';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

function isAuthorized(req: Request) {
  const secret = req.headers.get('x-admin-key');
  return secret && secret === (process.env.ADMIN_PASSWORD || 'admin123');
}

export async function PATCH(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  try {
    const { productId, stock, cyberPrice, category } = await req.json();

    if (!productId || typeof stock !== 'number' || stock < 0) {
      return NextResponse.json({ error: 'Datos de inventario invalidos.' }, { status: 400 });
    }

    const setParts = ['stock = :stock'];
    const exprValues: Record<string, number | string> = { ':stock': stock };

    if (typeof cyberPrice === 'number' && cyberPrice > 0) {
      setParts.push('cyberPrice = :price');
      exprValues[':price'] = cyberPrice;
    }

    if (typeof category === 'string' && category.trim() !== '') {
      setParts.push('category = :cat');
      exprValues[':cat'] = category.trim();
    }

    await ddb.send(
      new UpdateCommand({
        TableName: 'CyberDay_Inventory',
        Key: { productId },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeValues: exprValues,
      })
    );

    return NextResponse.json({ ok: true, productId, stock, cyberPrice, category });
  } catch (error) {
    console.error('Error actualizando inventario:', error);
    return NextResponse.json({ error: 'Error al actualizar producto.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const productId = (formData.get('productId') as string)?.trim();
    const name = (formData.get('name') as string)?.trim();
    const category = (formData.get('category') as string)?.trim();
    const cyberPrice = Number(formData.get('cyberPrice'));
    const stock = Number(formData.get('stock'));
    const file = formData.get('image') as File | null;

    if (!productId || !name || !category || isNaN(cyberPrice) || isNaN(stock)) {
      return NextResponse.json({ error: 'Todos los campos son obligatorios.' }, { status: 400 });
    }

    let imageUrl = '/productos/no-image.jpg';

    if (file && file.size > 0) {
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      const ext = path.extname(file.name) || '.jpg';
      const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `${safeId}${ext}`;

      const uploadDir = path.join(process.cwd(), 'public', 'productos');
      await mkdir(uploadDir, { recursive: true });
      await writeFile(path.join(uploadDir, fileName), buffer);

      imageUrl = `/productos/${fileName}`;
    }

    await ddb.send(
      new PutCommand({
        TableName: 'CyberDay_Inventory',
        Item: {
          productId,
          name,
          category,
          cyberPrice,
          stock,
          imageUrl,
        },
      })
    );

    return NextResponse.json({ ok: true, imageUrl }, { status: 201 });
  } catch (error) {
    console.error('Error creando producto:', error);
    return NextResponse.json({ error: 'Error al crear producto.' }, { status: 500 });
  }
}
