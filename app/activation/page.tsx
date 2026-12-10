import { Header } from "@/components/dashboard/header"
import { PasswordForm } from "@/components/auth/password-form"
import { guardPage } from "@/lib/febadco/auth/server"
import { redirect } from "next/navigation"
export default async function ActivationPage() { if(!(await guardPage("/activation")).user.mustChangePassword)redirect("/mon-compte"); return <><Header title="Activer mon compte" /><main className="p-4 sm:p-6"><PasswordForm activation /></main></> }
