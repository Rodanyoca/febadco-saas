export type NavigationIcon =
  | "dashboard"
  | "territory"
  | "league"
  | "entente"
  | "club"
  | "actors"
  | "athlete"
  | "coach"
  | "doctor"
  | "referee"
  | "official"
  | "other-actor"
  | "movement"
  | "license"
  | "competition"
  | "national-team"
  | "activity"
  | "document"
  | "settings"
  | "website"

export type NavigationItem = {
  name: string
  href?: string
  exact?: boolean
  icon?: NavigationIcon
  comingSoon?: boolean
  children?: readonly NavigationItem[]
}

export const dashboardNavigation: readonly NavigationItem[] = [
  { name: "Tableau de bord", href: "/", icon: "dashboard" },
  { name: "Structure territoriale", icon: "territory", children: [
    { name: "Ligues", href: "/ligues", icon: "league" },
    { name: "Ententes", href: "/ententes", icon: "entente", comingSoon: true },
    { name: "Clubs", href: "/clubs", icon: "club", comingSoon: true },
  ] },
  { name: "Acteurs", children: [
    { name: "Athlètes", href: "/athletes", icon: "athlete" },
    { name: "Entraîneurs", href: "/coachs", icon: "coach" },
    { name: "Arbitres", href: "/arbitres", icon: "referee" },
    { name: "Médecins", href: "/medecins", icon: "doctor" },
    { name: "Officiels", href: "/officiels", icon: "official" },
    { name: "Autres acteurs", href: "/autres-acteurs", icon: "other-actor" },
  ] },
  { name: "Compétitions", children: [
    { name: "Compétitions", href: "/competitions", icon: "competition", comingSoon: true },
  ] },
  { name: "Administration", children: [
    { name: "Activités", href: "/activites", icon: "activity", comingSoon: true },
    { name: "Documents", href: "/documents", icon: "document", comingSoon: true },
  ] },
  { name: "Site web", children: [
    { name: "Site web", icon: "website", comingSoon: true },
  ] },
] as const

export function isNavigationItemActive(item: NavigationItem, pathname: string): boolean {
  if (item.children?.some((child) => isNavigationItemActive(child, pathname))) return true
  if (!item.href) return false
  if (item.href === "/" || item.exact) return pathname === item.href
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}

/**
 * `usePathname` can expose a different URL during server rendering and the
 * browser's first render (notably after a rewrite or a prefetched transition).
 * The navigation therefore waits until hydration before marking a link active.
 */
export function hydrationSafePathname(pathname: string, hydrated: boolean): string {
  return hydrated ? pathname : ""
}
