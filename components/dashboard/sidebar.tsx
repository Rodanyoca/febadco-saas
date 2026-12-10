"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ComponentType } from "react"
import { useEffect, useState } from "react"
import { ArrowRightLeft, BadgeCheck, Building2, Calendar, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CreditCard, FileText, Flag, Globe, LayoutDashboard, MapPin, Settings, Shield, Stethoscope, Trophy, UserCog, Users } from "lucide-react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { dashboardNavigation, hydrationSafePathname, isNavigationItemActive, type NavigationIcon, type NavigationItem } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import { useSessionUser } from "@/components/auth/session-context"

const SIDEBAR_STORAGE_KEY = "feaco:sidebar-collapsed"

const icons: Record<NavigationIcon, ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard, territory: Building2, league: MapPin, entente: Building2, club: Shield,
  actors: Users, athlete: Users, coach: UserCog, doctor: Stethoscope, referee: Flag, official: BadgeCheck, "other-actor": Users,
  movement: ArrowRightLeft, competition: Trophy, "national-team": Flag, activity: Calendar, document: FileText,
  license: CreditCard,
  settings: Settings,
  website: Globe,
}

type SidebarNavigationDisplay = { readBlocks: readonly string[]; superAdmin: boolean }
type SidebarProps = {
  onNavigate?: () => void
  collapsible?: boolean
  navigationDisplay?: SidebarNavigationDisplay | null
  fallbackHome?: boolean
  disablePrefetch?: boolean
}

function NavLink({ item, collapsed, pathname, onNavigate, disablePrefetch }: { item: NavigationItem; collapsed: boolean; pathname: string; onNavigate?: () => void; disablePrefetch?: boolean }) {
  if (!item.icon) return null
  const Icon = icons[item.icon]
  if (item.comingSoon) return (
    <div
      role="link"
      tabIndex={0}
      aria-label={`${item.name} — Bientôt disponible`}
      aria-disabled="true"
      title={collapsed ? `${item.name} — Bientôt disponible` : undefined}
      className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-muted opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
    >
      <Icon className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
      {!collapsed && <span className="min-w-0"><span className="block truncate">{item.name}</span><span className="block text-[10px] font-normal">Bientôt disponible</span></span>}
    </div>
  )
  if (!item.href) return null
  const active = isNavigationItemActive(item, pathname)
  const link = (
    <Link href={item.href} prefetch={disablePrefetch ? false : undefined} onClick={() => { onNavigate?.(); window.dispatchEvent(new CustomEvent("feaco:navigate", { detail: item.href })) }} aria-current={active ? "page" : undefined} aria-label={collapsed ? item.name : undefined} className={cn("flex min-h-10 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar", active ? "bg-brand-gold text-[#071525]" : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground", collapsed && "justify-center px-2")}>
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {!collapsed && <span className="truncate">{item.name}</span>}
    </Link>
  )
  if (!collapsed) return link
  return <Tooltip><TooltipTrigger asChild>{link}</TooltipTrigger><TooltipContent side="right" sideOffset={10}>{item.name}</TooltipContent></Tooltip>
}

function NavGroup({ item, collapsed, pathname, open, setOpen, onNavigate, disablePrefetch }: { item: NavigationItem; collapsed: boolean; pathname: string; open: boolean; setOpen: (open: boolean) => void; onNavigate?: () => void; disablePrefetch?: boolean }) {
  if (!item.children) return null
  if (collapsed) return <>{item.children.map((child) => <NavLink key={child.name} item={child} collapsed pathname={pathname} onNavigate={onNavigate} disablePrefetch={disablePrefetch} />)}</>
  const groupId = `navigation-group-${item.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-").toLowerCase()}`
  return <div className="space-y-1">
    <button type="button" onClick={() => setOpen(!open)} className="flex min-h-9 w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wide text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring" aria-expanded={open} aria-controls={groupId}>
      <span className="truncate">{item.name}</span>{open ? <ChevronUp className="size-4 shrink-0" aria-hidden="true" /> : <ChevronDown className="size-4 shrink-0" aria-hidden="true" />}
    </button>
    <div id={groupId} hidden={!open} className="space-y-1 pl-2">
      {item.children.map((child) => <NavLink key={child.name} item={child} collapsed={false} pathname={pathname} onNavigate={onNavigate} disablePrefetch={disablePrefetch} />)}
    </div>
  </div>
}

export function Sidebar({ onNavigate, collapsible = true, navigationDisplay, fallbackHome = false, disablePrefetch = true }: SidebarProps = {}) {
  const sessionUser = useSessionUser()
  const display = navigationDisplay !== undefined
    ? navigationDisplay
    : sessionUser
      ? { readBlocks: sessionUser.readBlocks, superAdmin: sessionUser.superAdmin }
      : null
  const permitted = (item: NavigationItem) => {
    if (item.href === "/") return true
    if (!display) return !fallbackHome
    if (display.superAdmin || item.comingSoon || !item.href) return true
    if (/^\/(?:activites|documents)(?:\/|$)/.test(item.href)) return display.readBlocks.includes("AUT-ADM")
    return display.readBlocks.includes("AUT-SPT")
  }
  const navigation = dashboardNavigation.map(item => item.children ? { ...item, children: item.children.filter(permitted) } : item).filter(item => item.children ? item.children.length > 0 : permitted(item))
  const routedPathname = usePathname()
  const [hydrated, setHydrated] = useState(false)
  const pathname = hydrationSafePathname(routedPathname, hydrated)
  const [collapsed, setCollapsed] = useState(false)
  const [openGroups, setOpenGroups] = useState<string[]>(() => dashboardNavigation.filter((item) => item.children).map((item) => item.name))
  const compact = collapsible && collapsed

  useEffect(() => {
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (collapsible) setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true")
  }, [collapsible])

  useEffect(() => {
    const activeGroups = dashboardNavigation.filter((item) => item.children && isNavigationItemActive(item, pathname)).map((item) => item.name)
    if (activeGroups.length) setOpenGroups((current) => [...new Set([...current, ...activeGroups])])
  }, [pathname])

  const toggleCollapsed = () => setCollapsed((current) => {
    const next = !current
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
    return next
  })
  const setGroup = (name: string, open: boolean) => setOpenGroups((current) => open ? [...new Set([...current, name])] : current.filter((item) => item !== name))

  return <aside className={cn("relative z-40 flex h-full min-h-0 flex-col border-r border-sidebar-border bg-sidebar font-sans text-sidebar-foreground shadow-[16px_0_40px_rgba(1,10,20,0.22)] transition-[width] duration-300", compact ? "w-16" : "w-64")}>
    <div className="relative flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-4 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-gradient-to-r after:from-[#1188c7] after:via-[#f6c515] after:to-[#e23b52]">
      <Link href="/" prefetch={disablePrefetch ? false : undefined} onClick={onNavigate} aria-label="FEBADCO — Tableau de bord" className={cn("flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring", compact && "mx-auto")}>
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white"><Image src="/Image%201.png" alt="Logo FEBADCO" width={40} height={40} className="size-full object-contain" priority /></span>
        {!compact && <span className="truncate text-lg font-black tracking-[0.12em]">FEBADCO</span>}
      </Link>
    </div>
    {collapsible && <button type="button" onClick={toggleCollapsed} className="absolute -right-3 top-20 z-50 flex size-6 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-muted shadow-md transition-colors hover:border-sidebar-primary/60 hover:bg-sidebar-accent hover:text-sidebar-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring" aria-label={compact ? "Déployer la navigation" : "Réduire la navigation"} aria-expanded={!compact}>{compact ? <ChevronRight className="size-4" aria-hidden="true" /> : <ChevronLeft className="size-4" aria-hidden="true" />}</button>}
    <nav aria-label="Navigation principale" className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-2 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {navigation.map((item) => item.children ? <NavGroup key={item.name} item={item} collapsed={compact} pathname={pathname} open={openGroups.includes(item.name)} setOpen={(open) => setGroup(item.name, open)} onNavigate={onNavigate} disablePrefetch={disablePrefetch} /> : <NavLink key={item.name} item={item} collapsed={compact} pathname={pathname} onNavigate={onNavigate} disablePrefetch={disablePrefetch} />)}
    </nav>
  </aside>
}
