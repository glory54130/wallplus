import { redirect } from "next/navigation";

export default async function ShortWallRedirectPage({
  params,
}: {
  params: Promise<{ wallId: string }>;
}) {
  const { wallId } = await params;
  const cleaned = decodeURIComponent(wallId).trim();
  const normalized = /^wp[a-z0-9]{4}$/i.test(cleaned)
    ? cleaned.toUpperCase()
    : cleaned;
  redirect(`/wall/${encodeURIComponent(normalized)}`);
}
