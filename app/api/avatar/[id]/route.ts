// The avatars live HERE (Frank 2026-12-08: "maybe the avatar can live in our
// database") - the bytes are captured at fetch time and served from us,
// because DUPR's signed image URLs expire within ~2 hours.
import { prisma } from "@/prisma/client";

// DUPR's CDN serves some pictures as application/octet-stream (and 'image/jpg'
// is not a real mime) - the magic numbers decide, so every avatar renders.
function sniffMime(b: Uint8Array, fallback: string): string {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return "image/webp";
  return fallback;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const img = await prisma.playerImage.findUnique({ where: { playerId: id } });
  if (img) {
    const bytes = new Uint8Array(img.bytes);
    return new Response(bytes, {
      headers: {
        "Content-Type": sniffMime(bytes, img.mime),
        "Cache-Control": "public, max-age=86400",
      },
    });
  }
  // not captured yet - fall back to whatever URL we last saw
  const p = await prisma.player.findUnique({ where: { id }, select: { imageUrl: true } });
  if (p?.imageUrl) return Response.redirect(p.imageUrl, 302);
  return new Response(null, { status: 404 });
}
