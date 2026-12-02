import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAdminSession } from '@/app/lib/adminAuth';
import { isValidHexTicket } from '@/app/lib/dolibarrSso.server';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Connexion Administration — Hôtel Le Pays',
  robots: 'noindex, nofollow',
};

interface AdminLoginPageProps {
  searchParams?: Promise<{ ticket?: string | string[] }>;
}

export default async function AdminLoginPage({ searchParams }: AdminLoginPageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const rawTicket = Array.isArray(resolvedParams?.ticket)
    ? resolvedParams?.ticket[0]
    : resolvedParams?.ticket;

  if (isValidHexTicket(rawTicket)) {
    redirect(`/lepays-dsb/sso-login/?ticket=${encodeURIComponent(rawTicket.trim())}`);
  }

  const session = await getAdminSession();
  if (session) {
    redirect('/lepays-dsb/');
  }

  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <LoginForm />
    </div>
  );
}
