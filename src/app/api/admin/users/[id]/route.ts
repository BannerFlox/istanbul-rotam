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
      { error: "Geçersiz kullanıcı kimliği." },
      { status: 400 }
    );
  }

  // Admin kendi kendini silemesin
  if (id === auth.userId) {
    return NextResponse.json(
      { error: "Güvenlik kuralı: Yönetici kendi hesabını silemez." },
      { status: 400 }
    );
  }

  const { adminClient } = auth;

  // Önce auth.users içinden tamamen sil
  const { error: authDelErr } = await adminClient.auth.admin.deleteUser(id);
  if (authDelErr) {
    return NextResponse.json(
      { error: `Kullanıcı auth.users'tan silinemedi: ${authDelErr.message}` },
      { status: 500 }
    );
  }

  // profiles tablosundan temizle (CASCADE yoksa diye güvence)
  await adminClient.from("profiles").delete().eq("id", id);

  return NextResponse.json({ ok: true, deletedUserId: id });
}
