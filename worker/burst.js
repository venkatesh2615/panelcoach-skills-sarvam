const encode = new TextEncoder();
export async function ipBucket(request, secret, now) {
  const key = await crypto.subtle.importKey("raw", encode.encode(secret), {name:"HMAC", hash:"SHA-256"}, false, ["sign"]);
  const address = request.headers.get("CF-Connecting-IP") || "unknown";
  const signature = await crypto.subtle.sign("HMAC", key, encode.encode(Math.floor(now / 86400000) + "|" + address));
  return Array.from(new Uint8Array(signature), n => n.toString(16).padStart(2,"0")).join("");
}

export async function chargeBurst(sql, identity, now, limit) {
  const minute = Math.floor(now / 60000);
  // Reuse one row per daily identity. The day column holds the UTC date;
  // count encodes the current minute and its count in a single atomic upsert.
  const base = minute * 1000;
  const result = await sql(
    "INSERT INTO limits(ip,day,count) VALUES(?,?,?) ON CONFLICT(ip,day) DO UPDATE SET count=CASE WHEN count < excluded.count THEN excluded.count ELSE count+1 END WHERE count < ? RETURNING count",
    "burst:"+identity, Math.floor(now / 86400000), base+1, base+limit
  ).first();
  if (!result) throw new Response("Too many requests. Please wait before trying again.", {
    status:429, headers:{"Retry-After":String(60 - Math.floor(now / 1000) % 60)}
  });
}

// Explicit opt-in for isolated load tests. Public requests cannot change quotas.
export function quotaLimit(env, normal) {
  return env.TEST_HIGH_QUOTAS === "1" ? normal * 50 : env.reviewPrincipal ? normal * 3 : normal;
}
