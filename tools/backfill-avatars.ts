// tools/backfill-avatars.ts - capture every player's avatar BYTES into
// PlayerImage (Frank 2026-12-08: the avatar lives in our database). DUPR's
// image URLs are CloudFront-signed and expire within ~2 hours, so the picture
// must be captured through a FRESH fetch - fetchDuprRating now does exactly
// that. Rerunnable: rows that already have bytes are skipped.
import fs from "fs";
import path from "path";
for (const line of fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/);
  if (m && process.env[m[1]] === undefined) {
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
}

(async () => {
  const { prisma } = await import("../prisma/client");
  const actions = await import("../app/actions");
  const players = await prisma.player.findMany({
    where: { imageUrl: { not: null } },
    select: { id: true, name: true },
    orderBy: { createdAt: "asc" },
  });
  console.log(`players with a known image: ${players.length}`);
  let captured = 0, skipped = 0, failed = 0;
  for (const p of players) {
    const have = await prisma.playerImage.findUnique({ where: { playerId: p.id } });
    if (have) { skipped++; continue; }
    const res: any = await actions.fetchDuprRating(p.id);
    const after = await prisma.playerImage.findUnique({ where: { playerId: p.id } });
    if (after) {
      captured++;
      console.log(`  ok  ${p.name} - ${Math.round(after.bytes.length / 1024)}KB ${after.mime}`);
    } else {
      failed++;
      console.log(`  --  ${p.name} - ${res?.success ? "fetched but no image" : res?.error || "fetch failed"}`);
    }
    await new Promise((r) => setTimeout(r, 900));
  }
  console.log(`done: ${captured} captured, ${skipped} already had bytes, ${failed} without`);
  await prisma.$disconnect();
})();
