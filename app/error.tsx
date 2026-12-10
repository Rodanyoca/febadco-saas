"use client"

import { ServiceUnavailable } from "@/components/dashboard/service-unavailable"

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ServiceUnavailable
      retry={reset}
      description="Les données de cette page sont temporairement indisponibles. Aucune donnée fictive n’est affichée. Réessayez dans quelques instants ou choisissez une autre rubrique dans la navigation."
    />
  )
}
