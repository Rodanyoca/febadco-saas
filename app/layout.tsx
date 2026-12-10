import type { Metadata } from 'next'
import localFont from 'next/font/local'

import './globals.css'
import { Toaster } from "@/components/ui/sonner"
import { cookies, headers } from "next/headers"
import { guardPage, SESSION_COOKIE } from "@/lib/febadco/auth/server"
import { authConfiguration } from "@/lib/febadco/auth/config"
import { publicUser } from "@/lib/febadco/auth/authorization"
import { NAVIGATION_COOKIE, readNavigationSnapshot } from "@/lib/febadco/navigation-snapshot"
import { SessionProvider } from "@/components/auth/session-context"

const geist = localFont({
  src: './fonts/geist-latin.woff2',
  variable: '--font-geist-sans',
  display: 'swap',
  weight: '100 900',
})

const geistMono = localFont({
  src: './fonts/geist-mono-latin.woff2',
  variable: '--font-geist-mono',
  display: 'swap',
  weight: '100 900',
})

export const metadata: Metadata = {
  title: 'Système de gestion de la FEBADCO',
  description: 'Système de gestion de la FEBADCO',
  generator: 'DS Concept',
  icons: {
    icon: [{ url: '/Image%201.png', type: 'image/png' }],
    shortcut: '/Image%201.png',
    apple: '/Image%201.png',
  },
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const path = (await headers()).get("x-febadco-path") || "/"
  const principal = ["/login", "/confidentialite", "/conditions-utilisation", "/service-indisponible"].includes(path) ? null : await guardPage(path)
  let needsNavigationCookie = false
  if (principal) {
    try {
      const jar = await cookies()
      const sessionToken = jar.get(SESSION_COOKIE)?.value
      const navCookie = jar.get(NAVIGATION_COOKIE)?.value
      const { secret } = authConfiguration()
      needsNavigationCookie = !readNavigationSnapshot({ value: navCookie, sessionToken, secret })
    } catch {
      needsNavigationCookie = false
    }
  }
  return (
    <html lang="fr">
      <body className={`${geist.variable} ${geistMono.variable} font-sans antialiased`}>
        <SessionProvider user={principal ? publicUser(principal) : null} needsNavigationCookie={needsNavigationCookie}>{children}</SessionProvider>
        <Toaster />
        
      </body>
    </html>
  )
}
