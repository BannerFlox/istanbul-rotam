"use client";

let cachedDeviceHash: string | null = null;

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // SubtleCrypto yoksa deterministik basit hash fallback
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fallback-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function collectBrowserTraits(): string {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "server-runtime";
  }

  const parts = [
    navigator.userAgent || "",
    navigator.language || "",
    (navigator.languages || []).join(","),
    String(navigator.hardwareConcurrency || ""),
    String(navigator.platform || ""),
    `${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 0}`,
    Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    String(new Date().getTimezoneOffset()),
  ];

  return parts.join("|");
}

export async function getDeviceHash(): Promise<string> {
  if (cachedDeviceHash) return cachedDeviceHash;
  if (typeof window === "undefined") return "";

  try {
    const fpModule = await import("@fingerprintjs/fingerprintjs");
    const agent = await fpModule.load();
    const result = await agent.get();
    if (result?.visitorId) {
      cachedDeviceHash = await sha256Hex(`fp:${result.visitorId}`);
      return cachedDeviceHash;
    }
  } catch {
    // FingerprintJS başarısız olursa tarayıcı özelliklerinden SHA-256 fallback üret
  }

  cachedDeviceHash = await sha256Hex(`traits:${collectBrowserTraits()}`);
  return cachedDeviceHash;
}

export async function checkDeviceBanned(deviceHash?: string): Promise<{
  banned: boolean;
  message?: string;
  deviceHash: string;
}> {
  const hash = deviceHash || (await getDeviceHash());
  if (!hash) return { banned: false, deviceHash: "" };

  try {
    const res = await fetch("/api/devices/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_hash: hash }),
      cache: "no-store",
    });

    if (res.status === 403) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        banned: true,
        message:
          json.error || "Bu cihazdan giriş yapılamaz veya yeni hesap açılamaz",
        deviceHash: hash,
      };
    }

    return { banned: false, deviceHash: hash };
  } catch {
    return { banned: false, deviceHash: hash };
  }
}

export async function trackDevice(
  accessToken?: string | null,
  deviceHash?: string
): Promise<{ ok: boolean; banned?: boolean; message?: string }> {
  const hash = deviceHash || (await getDeviceHash());
  if (!hash) return { ok: false };

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const res = await fetch("/api/devices/track", {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({
        device_hash: hash,
        user_agent:
          typeof navigator !== "undefined" ? navigator.userAgent : "",
      }),
    });

    if (res.status === 403) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        banned: true,
        message:
          json.error || "Bu cihazdan giriş yapılamaz veya yeni hesap açılamaz",
      };
    }

    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}
