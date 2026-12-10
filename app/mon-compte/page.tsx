import { Header } from "@/components/dashboard/header"
import { PasswordForm } from "@/components/auth/password-form"
import { guardPage } from "@/lib/febadco/auth/server"
export default async function AccountPage() { const principal = await guardPage("/mon-compte"); return <><Header title="Mon compte" /><main className="space-y-6 p-4 sm:p-6"><div><p className="font-semibold">{principal.user.name}</p><p className="text-sm text-muted-foreground">{principal.user.email}</p></div><PasswordForm activation={false} /></main></> }
