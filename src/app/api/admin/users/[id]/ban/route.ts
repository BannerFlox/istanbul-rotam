import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/supabaseAdmin";

export async function POST(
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

  if (id === auth.userId) {
    return NextResponse.json(
      { error: "Güvenlik kuralı: Yönetici kendi hesabını banlayamaz." },
      { status: 400 }
    );
  }

  let body: { reason?: string; banDevice?: boolean } = {};
  try {
    body = (await request.json()) as { reason?: string; banDevice?: boolean };
  } catch {
    body = {};
  }

  const reason =
    typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
  const banDevice = body.banDevice !== false;
  const nowIso = new Date().toISOString();

  const { adminClient } = auth;

  // 1) profiles tablosunda soft-ban işaretle
  const { error: profileErr } = await adminClient
    .from("profiles")
    .update({
      is_banned: true,
      banned_at: nowIso,
      banned_reason: reason || null,
      banned_by: auth.userId,
    })
    .eq("id", id);

  if (profileErr) {
    console.warn("[POST /api/admin/users/:id/ban] profiles güncellenemedi:", {
      targetUserId: id,
      adminId: auth.userId,
      code: profileErr.code ?? null,
      error: profileErr.message,
    });
    return NextResponse.json(
      { error: `Kullanıcı profili banlanamadı: ${profileErr.message}` },
      { status: 500 }
    );
  }

  // 2) Supabase Auth üzerinde girişi kilitle
  const { error: authErr } = await adminClient.auth.admin.updateUserById(id, {
    ban_duration: "876000h",
  });

  if (authErr) {
    console.warn("[POST /api/admin/users/:id/ban] Auth ban başarısız:", {
      targetUserId: id,
      adminId: auth.userId,
      error: authErr.message,
    });
    return NextResponse.json(
      { error: `Auth giriş kilidi uygulanamadı: ${authErr.message}` },
      { status: 500 }
    );
  }

  // 3) İsteğe bağlı olarak kullanıcının tüm cihaz izlerini banned_devices tablosuna ekle
  let bannedDeviceCount = 0;
  if (banDevice) {
    const { data: devices, error: devReadErr } = await adminClient
      .from("user_devices")
      .select("device_hash")
      .eq("user_id", id);

    if (devReadErr) {
      console.warn(
        "[POST /api/admin/users/:id/ban] user_devices okunamadı:",
        devReadErr.message
      );
    } else if (Array.isArray(devices) && devices.length > 0) {
      const uniqueHashes = Array.from(
        new Set(
          devices
            .map((d) => String(d.device_hash ?? "").trim())
            .filter((h) => h.length > 0)
        )
      );

      if (uniqueHashes.length > 0) {
        const rows = uniqueHashes.map((hash) => ({
          device_hash: hash,
          user_id: id,
          reason: reason || "Kullanıcı hesabı banlandı",
          banned_by: auth.userId,
          created_at: nowIso,
        }));

        const { error: banDevErr } = await adminClient
          .from("banned_devices")
          .upsert(rows, { onConflict: "device_hash" });

        if (banDevErr) {
          console.warn(
            "[POST /api/admin/users/:id/ban] banned_devices eklenemedi:",
            banDevErr.message
          );
        } else {
          bannedDeviceCount = uniqueHashes.length;
        }
      }
    }
  }

  return NextResponse.json({
    ok: true,
    userId: id,
    isBanned: true,
    bannedAt: nowIso,
    bannedReason: reason || null,
    bannedDeviceCount,
  });
}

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

  const { searchParams } = new URL(request.url);
  let unbanDevices = searchParams.get("unbanDevices") === "true";

  if (!unbanDevices) {
    try {
      const body = (await request.json()) as { unbanDevices?: boolean };
      if (body?.unbanDevices === true) {
        unbanDevices = true;
      }
    } catch {
      // Gövde yoksa sorun değil
    }
  }

  const { adminClient } = auth;

  // 1) profiles tablosunda banı kaldır
  const { error: profileErr } = await adminClient
    .from("profiles")
    .update({
      is_banned: false,
      banned_at: null,
      banned_reason: null,
      banned_by: null,
    })
    .eq("id", id);

  if (profileErr) {
    console.warn("[DELETE /api/admin/users/:id/ban] profiles güncellenemedi:", {
      targetUserId: id,
      adminId: auth.userId,
      code: profileErr.code ?? null,
      error: profileErr.message,
    });
    return NextResponse.json(
      { error: `Kullanıcı banı kaldırılamadı: ${profileErr.message}` },
      { status: 500 }
    );
  }

  // 2) Supabase Auth üzerinde girişi tekrar aç
  const { error: authErr } = await adminClient.auth.admin.updateUserById(id, {
    ban_duration: "none",
  });

  if (authErr) {
    console.warn("[DELETE /api/admin/users/:id/ban] Auth unban başarısız:", {
      targetUserId: id,
      adminId: auth.userId,
      error: authErr.message,
    });
    return NextResponse.json(
      { error: `Auth giriş kilidi kaldırılamadı: ${authErr.message}` },
      { status: 500 }
    );
  }

  // 3) İsteğe bağlı olarak kullanıcıya ait cihaz banlarını da kaldır
  let unbannedDeviceCount = 0;
  if (unbanDevices) {
    const { data: removed, error: delDevErr } = await adminClient
      .from("banned_devices")
      .delete()
      .eq("user_id", id)
      .select("device_hash");

    if (delDevErr) {
      console.warn(
        "[DELETE /api/admin/users/:id/ban] banned_devices temizlenemedi:",
        delDevErr.message
      );
    } else if (Array.isArray(removed)) {
      unbannedDeviceCount = removed.length;
    }
  }

  return NextResponse.json({
    ok: true,
    userId: id,
    isBanned: false,
    unbannedDeviceCount,
  });
}
