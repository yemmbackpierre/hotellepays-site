import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAdminSession } from '@/app/lib/adminAuth';
import { isValidHexTicket } from '@/app/lib/dolibarrSso.server';
import { getSiteContent } from '@/app/lib/siteContent';
import AdminDashboard from './AdminDashboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Dashboard CMS — Hôtel Le Pays (/lepays-dsb)',
  robots: 'noindex, nofollow',
};

interface AdminDashboardPageProps {
  searchParams?: Promise<{ ticket?: string | string[] }>;
}

export default async function AdminDashboardPage({ searchParams }: AdminDashboardPageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const rawTicket = Array.isArray(resolvedParams?.ticket)
    ? resolvedParams?.ticket[0]
    : resolvedParams?.ticket;

  if (isValidHexTicket(rawTicket)) {
    redirect(`/lepays-dsb/sso-login/?ticket=${encodeURIComponent(rawTicket.trim())}`);
  }

  const session = await getAdminSession();
  if (!session) {
    redirect('/lepays-dsb/login/');
  }

  const initialContent = await getSiteContent();

  return <AdminDashboard initialContent={initialContent} admin={session} />;
}
