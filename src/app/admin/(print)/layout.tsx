import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import NextAuthProvider from '@/providers/NextAuthProvider'
import SessionGuard from '../(panel)/SessionGuard'

export default async function PrintLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await connection()
  const session = await getServerSession(authOptions)

  if (!session || session.error) {
    redirect('/admin/login')
  }

  return (
    <NextAuthProvider session={session}>
      <SessionGuard />
      {children}
    </NextAuthProvider>
  )
}
