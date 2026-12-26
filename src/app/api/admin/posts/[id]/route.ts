import { NextRequest, NextResponse } from "next/server";
import {
  extractStoragePathFromPublicUrl,
  verifyAdminRequest,
} from "@/lib/supabaseAdmin";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { error: "Geçersiz gönderi kimliği." },
      { status: 400 }
    );
  }

  const { adminClient } = auth;

  // Önce gönderinin medya URL'lerini al
  const { data: postRow, error: fetchErr } = await adminClient
    .from("posts")
    .select("id, image_url, media_urls")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json(
      { error: `Gönderi okunamadı: ${fetchErr.message}` },
      { status: 500 }
    );
  }
  if (!postRow) {
    return NextResponse.json({ error: "Gönderi bulunamadı." }, { status: 404 });
  }

  // Storage'daki görselleri/videoları temizle (post-images bucket)
  const urlsToCheck: string[] = [];
  if (typeof postRow.image_url === "string") {
    urlsToCheck.push(postRow.image_url);
  }
  if (Array.isArray(postRow.media_urls)) {
    for (const u of postRow.media_urls) {
      if (typeof u === "string") urlsToCheck.push(u);
    }
  }

  const storagePaths = Array.from(
    new Set(
      urlsToCheck
        .map((u) => extractStoragePathFromPublicUrl(u, "post-images"))
        .filter((p): p is string => Boolean(p))
    )
  );

  if (storagePaths.length > 0) {
    const { error: storageErr } = await adminClient.storage
      .from("post-images")
      .remove(storagePaths);
    if (storageErr) {
      console.warn(
        "[DELETE /api/admin/posts] Storage dosyaları silinemedi:",
        storageErr.message
      );
    }
  }

  const { error: deleteErr } = await adminClient
    .from("posts")
    .delete()
    .eq("id", id);

  if (deleteErr) {
    return NextResponse.json(
      { error: `Gönderi silinemedi: ${deleteErr.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    deletedId: id,
    removedFiles: storagePaths.length,
  });
}
