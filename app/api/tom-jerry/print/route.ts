import { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth-session";
import { renderTomJerryPrintPdf, resolveTomJerryPrint } from "@/lib/tom-jerry-print-pdf";

export function GET(request: NextRequest) {
  if (!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) {
    return Response.json({ error: "Sesi login berakhir." }, { status: 401 });
  }
  const params = request.nextUrl.searchParams;
  const label = resolveTomJerryPrint(params.get("variant") ?? "", params.get("month") ?? "");
  if (!label) return Response.json({ error: "Pilih satu varian dan bulan yang valid." }, { status: 400 });
  return new Response(renderTomJerryPrintPdf(label.lines), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${label.filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
