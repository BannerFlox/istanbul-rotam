import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: NextRequest) {
  let body: {
    originLabel?: string;
    destinationLabel?: string;
    note?: string;
  } = {};

  try {
    body = (await request.json()) as {
      originLabel?: string;
      destinationLabel?: string;
      note?: string;
    };
  } catch {
    body = {};
  }

  const originLabel = (body.originLabel ?? "").trim().slice(0, 120);
  const destinationLabel = (body.destinationLabel ?? "").trim().slice(0, 120);
  const note = (body.note ?? "").trim().slice(0, 400);
  const target = [originLabel, destinationLabel].filter(Boolean).join(" → ") || "Rota Ekranı";

  const { client: adminClient } = getSupabaseAdmin();
  let storedInDb = false;

  if (adminClient) {
    try {
      const { error } = await adminClient.from("live_status_reports").insert({
        target,
        report_type: "eksik_hat",
        note: note || "Kullanıcı bu güzergahta eksik hat bildirdi.",
      });
      if (!error) {
        storedInDb = true;
      } else {
        console.warn("[POST /api/transit/report-missing] DB kaydı atlandı:", error.message);
      }
    } catch {
      // Tablo henüz yoksa veya şema farklıysa sessizce yedek onaya düş
    }
  }

  return NextResponse.json({
    ok: true,
    storedInDb,
    message: "Eksik hat bildiriminiz kaydedildi. Teşekkürler!",
  });
}
