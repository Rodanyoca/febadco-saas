import { TerritoryPage } from "@/components/territory/territory-page"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <TerritoryPage kind="ligues" initialId={id} />
}
