"use client"

import Link from "next/link"
import { useState } from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { useLastNavigationDisplay } from "@/components/auth/session-context"
import { DashboardNavigationProvider } from "./dashboard-navigation-context"
import { Header } from "./header"
import { Sidebar } from "./sidebar"

export type ServiceUnavailableProps = {
  navigationDisplay?: { readBlocks: readonly string[]; superAdmin: boolean } | null
  hasSession?: boolean
  returnTo?: string
  retry?: () => void
  description?: string
}

export function ServiceUnavailable({
  navigationDisplay,
  hasSession = false,
  returnTo = "/",
  retry,
  description,
}: ServiceUnavailableProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const lastDisplay = useLastNavigationDisplay()
  const effectiveNavigation =
    navigationDisplay !== undefined && navigationDisplay !== null
      ? navigationDisplay
      : hasSession
        ? lastDisplay
        : null
  const restrictToHomeOnly = !hasSession && !retry
  const message =
    description ||
    (hasSession
      ? "Votre session n’a pas été supprimée. Les données sont temporairement indisponibles. Réessayez dans quelques instants ou choisissez une autre rubrique dans la navigation."
      : "Le service de données est momentanément indisponible. Réessayez dans quelques instants ou revenez à la page de connexion.")

  return (
    <div className="flex min-h-dvh bg-background">
      <div className="sticky top-0 hidden h-dvh shrink-0 lg:block">
        <Sidebar navigationDisplay={effectiveNavigation} fallbackHome={restrictToHomeOnly} disablePrefetch />
      </div>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="w-64 max-w-[88vw] gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground [&_[data-slot=sheet-close]]:right-3 [&_[data-slot=sheet-close]]:top-5 [&_[data-slot=sheet-close]]:text-sidebar-foreground"
        >
          <SheetTitle className="sr-only">Navigation principale</SheetTitle>
          <SheetDescription className="sr-only">Choisissez une rubrique du tableau de bord FEBADCO</SheetDescription>
          <Sidebar
            collapsible={false}
            navigationDisplay={effectiveNavigation}
            fallbackHome={restrictToHomeOnly}
            disablePrefetch
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
        <DashboardNavigationProvider value={() => setMobileOpen(true)}>
          <main className="flex min-w-0 flex-1 flex-col">
            <Header title="Service indisponible" showLogout={hasSession} />
            <div className="flex flex-1 items-center justify-center p-4 sm:p-6">
              <Card role="alert" aria-labelledby="service-unavailable-title" className="w-full max-w-md border-border/80">
                <CardHeader className="text-center">
                  <AlertTriangle aria-hidden="true" className="mx-auto mb-2 size-10 text-brand-gold" />
                  <CardTitle id="service-unavailable-title">Service momentanément indisponible</CardTitle>
                  <CardDescription>{message}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-center gap-3">
                  {retry ? (
                    <Button onClick={retry} className="bg-brand-gold text-[#071c32] hover:bg-brand-gold/90">
                      <RefreshCw aria-hidden="true" className="mr-2 size-4" />
                      Réessayer
                    </Button>
                  ) : (
                    <Button asChild className="bg-brand-gold text-[#071c32] hover:bg-brand-gold/90">
                      <Link href={returnTo} prefetch={false}>
                        <RefreshCw aria-hidden="true" className="mr-2 size-4" />
                        Réessayer
                      </Link>
                    </Button>
                  )}
                  {!hasSession && !retry && (
                    <Button asChild variant="outline">
                      <Link href="/login" prefetch={false}>
                        Revenir à la connexion
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            </div>
          </main>
        </DashboardNavigationProvider>
      </Sheet>
    </div>
  )
}
