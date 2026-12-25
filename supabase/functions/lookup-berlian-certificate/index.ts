import { createClient } from "npm:@supabase/supabase-js@^2";
import { corsHeaders as supabaseCorsHeaders } from "npm:@supabase/supabase-js@^2/cors";

// GitHub Pages project-site URL: Origin tidak menyertakan nama repository/path.
const ALLOWED_ORIGINS = new Set([
  "https://kemenagospai.github.io",
  "http://127.0.0.1:5500",
  "http://localhost:5500",
]);

function responseHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin)
    ? origin
    : "https://kemenagospai.github.io";
  return {
    ...supabaseCorsHeaders,
    "Access-Control-Allow-Origin": allowedOrigin,
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  headers: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

function readSecretKey(): string {
  // Supabase menyediakan SUPABASE_SECRET_KEYS secara otomatis di Edge Functions.
  // Bentuk baru adalah JSON object dengan nama key, biasanya "default".
  const secretMapRaw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretMapRaw) {
    try {
      const secretMap = JSON.parse(secretMapRaw) as Record<string, unknown>;
      const candidate = secretMap.default ?? Object.values(secretMap)[0];
      if (typeof candidate === "string" && candidate.length > 20) return candidate;
    } catch {
      // Coba variabel legacy di bawah.
    }
  }

  // Dukungan fallback untuk proyek yang masih menyediakan nama variabel lama.
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyKey) return legacyKey;

  throw new Error("Supabase Secret Key tidak tersedia pada environment Edge Function.");
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  const headers = responseHeaders(origin);

  if (request.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse({ error: "Origin tidak diizinkan." }, 403, headers);
    }
    return new Response("ok", { headers });
  }

  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse({ error: "Origin tidak diizinkan." }, 403, headers);
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Metode permintaan tidak didukung." }, 405, headers);
  }

  try {
    const body = await request.json();
    const recipientName = String(body?.recipientName || "").normalize("NFC").trim();
    const certificateNumber = String(body?.certificateNumber || "").trim().toUpperCase();

    if (recipientName.length < 2 || recipientName.length > 120) {
      return jsonResponse({ error: "Nama penerima tidak valid." }, 400, headers);
    }
    if (!/^BLN-2027-[A-HJ-NP-Z2-9]{16}$/.test(certificateNumber)) {
      return jsonResponse({ error: "Format kode akses sertifikat tidak valid." }, 400, headers);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    if (!supabaseUrl) throw new Error("SUPABASE_URL tidak tersedia pada Edge Function.");
    const secretKey = readSecretKey();

    const adminClient = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const normalizedName = recipientName.toLocaleLowerCase("id-ID");
    const { data: record, error: queryError } = await adminClient
      .from("berlian_certificates")
      .select("recipient_name,certificate_number,certificate_type,issued_at,file_path,file_name,is_active")
      .eq("recipient_name_normalized", normalizedName)
      .eq("certificate_number", certificateNumber)
      .eq("is_active", true)
      .maybeSingle();

    if (queryError) throw queryError;
    if (!record || !String(record.file_path || "").startsWith("berlian-2027/")) {
      return jsonResponse({
        error: "Sertifikat tidak ditemukan. Periksa kembali nama lengkap dan kode akses yang diberikan panitia.",
      }, 404, headers);
    }

    const { data: signed, error: signedError } = await adminClient
      .storage.from("berlian-certificates")
      .createSignedUrl(record.file_path, 300, { download: record.file_name });
    if (signedError) throw signedError;

    return jsonResponse({
      recipientName: record.recipient_name,
      certificateNumber: record.certificate_number,
      certificateType: record.certificate_type,
      issuedAt: record.issued_at,
      downloadUrl: signed.signedUrl,
      expiresIn: 300,
    }, 200, headers);
  } catch (error) {
    console.error("lookup-berlian-certificate error:", error);
    return jsonResponse({
      error: "Layanan pencarian sertifikat sedang mengalami kendala. Silakan coba kembali.",
    }, 500, headers);
  }
});
