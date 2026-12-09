import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  getAdminCookieConfig,
  verifyAdminCredentials,
} from '@/app/lib/adminAuth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier =
      typeof body?.identifier === 'string'
        ? body.identifier
        : typeof body?.email === 'string'
        ? body.email
        : typeof body?.phone === 'string'
        ? body.phone
        : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!identifier.trim() || !password) {
      return NextResponse.json(
        { error: 'Veuillez saisir votre email ou numéro de téléphone et votre mot de passe.' },
        { status: 400 }
      );
    }

    const admin = await verifyAdminCredentials(identifier, password);
    if (!admin) {
      return NextResponse.json(
        { error: 'Email, numéro de téléphone ou mot de passe incorrect.' },
        { status: 401 }
      );
    }

    const token = createSessionToken(admin);
    const res = NextResponse.json({ ok: true, admin, sessionToken: token });
    res.cookies.set({
      name: ADMIN_COOKIE_NAME,
      value: token,
      ...getAdminCookieConfig(req),
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error('[API /admin/login] error:', err);
    return NextResponse.json(
      { error: 'Erreur lors de la connexion.' },
      { status: 500 }
    );
  }
}
