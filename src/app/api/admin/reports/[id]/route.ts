import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/supabaseAdmin";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { error: "Geçersiz rapor kimliği." },
      { status: 400 }
    );
  }

  const { adminClient } = auth;
  const { error } = await adminClient
    .from("live_status_reports")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json(
      { error: `Rapor silinemedi: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, deletedReportId: id });
}
