"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { Eye, EyeOff, LoaderCircle, LockKeyhole } from "lucide-react"
import { clearNavigationDisplayCache } from "@/components/auth/session-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  formatLoginFailureMessage,
  loginResponseFailure,
  normalizeLoginDestination,
  validateLoginFields,
  type LoginClientFailure,
  type LoginFieldErrors,
} from "@/lib/febadco/auth/login-contract"

type SubmissionPhase = "idle" | "request" | "redirect"

export function LoginForm() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [phase, setPhase] = useState<SubmissionPhase>("idle")
  const [error, setError] = useState<LoginClientFailure | null>(null)
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({})
  const emailInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)
  const submissionLocked = useRef(false)
  const loading = phase !== "idle"

  useEffect(() => {
    clearNavigationDisplayCache()
  }, [])

  function changeField(field: "email" | "password", value: string) {
    if (field === "email") setEmail(value)
    else setPassword(value)
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    setError(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submissionLocked.current) return

    const validation = validateLoginFields(email, password)
    setFieldErrors(validation)
    if (validation.email || validation.password) {
      setError(null)
      requestAnimationFrame(() => (validation.email ? emailInput : passwordInput).current?.focus())
      return
    }

    submissionLocked.current = true
    setPhase("request")
    let departing = false

    try {
      let response: Response
      try {
        response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email, password }),
          signal: AbortSignal.timeout(30000),
        })
      } catch {
        setError({ kind: "network" })
        return
      }

      let payload: unknown
      try {
        payload = await response.json()
      } catch (cause) {
        setError({ kind: cause instanceof TypeError ? "network" : "service" })
        return
      }

      if (!response.ok) {
        const result = loginResponseFailure(response.status, payload, response.headers.get("Retry-After"))
        setFieldErrors(result.fields)
        if (result.fields.email || result.fields.password) {
          setError(null)
          requestAnimationFrame(() => (result.fields.email ? emailInput : passwordInput).current?.focus())
        } else {
          setError(result.failure)
        }
        return
      }

      const data = payload && typeof payload === "object" ? (payload as { ok?: unknown; redirectTo?: unknown }) : null
      const destination = data?.ok === true ? normalizeLoginDestination(data.redirectTo) : null
      if (!destination) {
        setError({ kind: "service" })
        return
      }

      departing = true
      setPhase("redirect")
      window.location.replace(destination)
    } catch {
      setError({ kind: "service" })
    } finally {
      if (!departing) {
        submissionLocked.current = false
        setPhase("idle")
      }
    }
  }

  const statusText =
    phase === "redirect" ? "Redirection en cours…" : loading ? "Connexion en cours…" : ""

  return (
    <main className="febadco-login-page">
      <section className="febadco-login-hero" aria-label="Fédération de Badminton du Congo">
        <div className="febadco-login-hero-inner">
          <div className="febadco-login-brand-lockup">
            <div className="febadco-login-brand-logo">
              <Image
                src="/Image%201.png"
                alt="Logo de la Fédération de Badminton du Congo"
                fill
                priority
                unoptimized
                sizes="(max-width: 1023px) 240px, (max-width: 1440px) 48vw, 600px"
                className="febadco-login-brand-logo-image"
              />
            </div>
            <p className="febadco-login-brand-sigle">FEBADCO</p>
          </div>
          <div className="febadco-login-hero-content">
            <p className="febadco-login-eyebrow">Fédération sportive nationale</p>
            <h2>Ensemble, portons plus haut les couleurs de la RDC.</h2>
            <p className="febadco-login-introduction">
              Une plateforme fédérale dédiée aux structures, aux acteurs et au développement du badminton congolais.
            </p>
          </div>
        </div>
        <div className="febadco-login-national-line" aria-hidden="true" />
      </section>

      <aside className="febadco-login-panel" aria-labelledby="login-title">
        <div className="febadco-login-panel-content">
          <div className="febadco-login-mobile-brand">
            <Image
              src="/Image%201.png"
              alt="Logo de la Fédération de Badminton du Congo"
              width={240}
              height={240}
              priority
              unoptimized
              className="febadco-login-mobile-logo"
            />
          </div>

          <div className="febadco-login-welcome">
            <p className="febadco-login-panel-eyebrow">Fédération de Badminton du Congo</p>
            <h1 id="login-title">Espace institutionnel</h1>
          </div>

          <form
            method="post"
            noValidate
            onSubmit={handleSubmit}
            className="febadco-login-form"
            aria-busy={loading}
          >
            <div className="febadco-login-field">
              <Label htmlFor="login-email">Adresse e-mail</Label>
              <div className="febadco-login-input-wrap">
                <Input
                  ref={emailInput}
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={(event) => changeField("email", event.target.value)}
                  disabled={loading}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                  required
                />
              </div>
              {fieldErrors.email && (
                <p id="login-email-error" role="alert" className="febadco-login-error">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="febadco-login-field">
              <Label htmlFor="login-password">Mot de passe</Label>
              <div className="febadco-login-input-wrap">
                <Input
                  ref={passwordInput}
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => changeField("password", event.target.value)}
                  disabled={loading}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
                  required
                />
                <button
                  type="button"
                  className="febadco-login-password-toggle"
                  disabled={loading}
                  aria-controls="login-password"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="login-password-error" role="alert" className="febadco-login-error">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div className="febadco-login-message-slot">
              {error && (
                <p
                  id="login-error"
                  className="febadco-login-error"
                  style={{ visibility: loading ? "hidden" : "visible" }}
                  role={loading ? undefined : "alert"}
                  aria-hidden={loading}
                >
                  {formatLoginFailureMessage(error)}
                </p>
              )}
            </div>

            <Button type="submit" className="febadco-login-submit" disabled={loading}>
              {loading && <LoaderCircle className="febadco-login-spinner" aria-hidden="true" />}
              {!loading && <LockKeyhole aria-hidden="true" />}
              {phase === "redirect" ? "Redirection en cours…" : loading ? "Connexion en cours…" : "Se connecter"}
            </Button>
          </form>

          <span className="febadco-login-sr-only" role="status">
            {statusText}
          </span>

          <nav aria-label="Informations institutionnelles" className="febadco-login-legal-links">
            <Link prefetch={false} href="/confidentialite">
              Politique de confidentialité
            </Link>
            <Link prefetch={false} href="/conditions-utilisation">
              Conditions d’utilisation
            </Link>
          </nav>

          <p className="febadco-login-platform-label">
            Plateforme du standard national de données sportives congolais
          </p>

          <p className="febadco-login-signature" aria-label="Design par DS Concept">
            <span>Design by</span>
            <strong>DS Concept</strong>
          </p>
        </div>
      </aside>
    </main>
  )
}
