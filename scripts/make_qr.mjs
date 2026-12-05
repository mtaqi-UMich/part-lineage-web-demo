// QR code for the poster: node scripts/make_qr.mjs <url>
// Writes qr_part_lineage_demo.png (1200x1200, black on white, error correction H, quiet zone 4) and .svg
// to the folder above this project (the IOE 424-GM folder).
import QRCode from "qrcode";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync } from "node:fs";

const url = process.argv[2];
if (!url || !/^https:\/\//.test(url)) {
  console.error("usage: node scripts/make_qr.mjs https://<site>/?q=P-000010&present=1");
  process.exit(1);
}
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const opts = { errorCorrectionLevel: "H", margin: 4, color: { dark: "#000000", light: "#ffffff" } };
await QRCode.toFile(join(out, "qr_part_lineage_demo.png"), url, { ...opts, width: 1200, type: "png" });
writeFileSync(join(out, "qr_part_lineage_demo.svg"), await QRCode.toString(url, { ...opts, type: "svg" }));
console.log(`QR for ${url}\n -> ${join(out, "qr_part_lineage_demo.png")}\n -> ${join(out, "qr_part_lineage_demo.svg")}`);
