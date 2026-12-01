import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Cormorant_Garamond, Plus_Jakarta_Sans } from 'next/font/google';
import { getAdminSession } from '@/app/lib/adminAuth';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';

const jakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-login-sans',
  display: 'swap',
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-login-serif',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Connexion Administration — Hôtel Le Pays',
  robots: 'noindex, nofollow',
};

export default async function AdminLoginPage() {
  const session = await getAdminSession();
  if (session) {
    redirect('/lepays-dsb/');
  }

  return (
    <div className={`${jakartaSans.variable} ${cormorant.variable}`}>
      <LoginForm />
    </div>
  );
}
