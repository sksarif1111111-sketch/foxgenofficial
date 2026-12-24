import type { ProductPriceLine, PriceExportScope } from "./product-price-export";

/** Canvas preserves Unicode product names and INR glyphs without remote fonts. */
export async function productPricePdf(rows: ProductPriceLine[], scope: PriceExportScope): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const canvas = document.createElement("canvas");
  canvas.width = 1190; canvas.height = 1684;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare PDF on this browser.");
  const margin = 64, bottom = 1580, nameWidth = 660;
  let y = 0, page = 0;
  const date = new Date().toLocaleString("en-GB", { timeZone: "Asia/Kolkata" });
  const finish = () => {
    ctx.fillStyle = "#555555"; ctx.font = "20px sans-serif";
    ctx.fillText(`Page ${page} · ${rows.length} products`, margin, 1626);
    ctx.fillText("INR (auto) = store conversion when no separate INR price is set.", margin, 1654);
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 595.28, 841.89, `prices-page-${page}`);
  };
  const start = () => {
    if (page) { finish(); pdf.addPage(); }
    page++;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#111111"; ctx.font = "bold 34px sans-serif";
    ctx.fillText("FOXY AI HUB · Product prices", margin, 95);
    ctx.font = "22px sans-serif";
    ctx.fillText(scope === "published" ? "All published products (including out of stock)" : "In-stock published products", margin, 136);
    ctx.fillText(`Prepared: ${date} IST`, margin, 171);
    ctx.fillStyle = "#eeeeee"; ctx.fillRect(margin, 196, 1062, 52);
    ctx.fillStyle = "#111111"; ctx.font = "bold 23px sans-serif";
    ctx.fillText("Product name", margin + 12, 230);
    ctx.fillText("USDT", 760, 230); ctx.fillText("INR", 950, 230);
    y = 268;
  };
  start();
  ctx.font = "23px sans-serif";
  for (const row of rows) {
    // Break even a single long token without truncating the name.
    const lines: string[] = []; let line = "";
    for (const char of row.name.replace(/\s+/g, " ")) {
      if (line && ctx.measureText(line + char).width > nameWidth) { lines.push(line); line = ""; }
      line += char;
    }
    lines.push(line);
    let first = true;
    for (const text of lines) {
      if (y + 36 > bottom) start();
      ctx.font = "23px sans-serif"; ctx.fillStyle = "#111111";
      ctx.fillText(text, margin + 12, y);
      if (first) {
        for (const [value, x] of [[row.usdt, 760], [row.inr, 950]] as const) {
          let size = 23;
          while (size > 12 && ctx.measureText(value).width > 174) ctx.font = `${--size}px sans-serif`;
          ctx.fillText(value, x, y);
          ctx.font = "23px sans-serif";
        }
        first = false;
      }
      y += 32;
    }
    ctx.strokeStyle = "#dddddd"; ctx.beginPath(); ctx.moveTo(margin, y - 12); ctx.lineTo(1126, y - 12); ctx.stroke();
    y += 20;
  }
  finish();
  return pdf.output("blob");
}