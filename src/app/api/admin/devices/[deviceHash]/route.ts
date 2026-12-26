import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/supabaseAdmin";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ deviceHash: string }> }
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  const { deviceHash } = await context.params;
  const decodedHash = decodeURIComponent(deviceHash || "").trim();

  if (!decodedHash) {
    return NextResponse.json(
      { error: "Geçersiz cihaz izi (deviceHash)." },
      { status: 400 }
    );
  }

  const { adminClient } = auth;
  const { error } = await adminClient
    .from("banned_devices")
    .delete()
    .eq("device_hash", decodedHash);

  if (error) {
    console.warn("[DELETE /api/admin/devices/:hash] Cihaz banı kaldırılamadı:", {
      adminId: auth.userId,
      code: error.code ?? null,
      error: error.message,
    });
    return NextResponse.json(
      { error: `Cihaz banı kaldırılamadı: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, deletedDeviceHash: decodedHash });
}
