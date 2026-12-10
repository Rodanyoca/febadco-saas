import Link from "next/link"
import { Header } from "@/components/dashboard/header"
import { Button } from "@/components/ui/button"
export default function AccessDeniedPage() { return <><Header title="Accès refusé" /><main className="space-y-4 p-6"><p>Votre compte ne dispose pas des autorisations nécessaires pour cette section.</p><Button asChild variant="outline"><Link href="/mon-compte" prefetch={false}>Mon compte</Link></Button></main></> }
