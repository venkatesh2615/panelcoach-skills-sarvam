import { createRemoteJWKSet, jwtVerify, base64url } from "jose";
const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const random = () =>
  base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (s) =>
  base64url.encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  );
const cookie = (req, key) =>
  req.headers
    .get("Cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith("__Host-" + key + "="))
    ?.split("=")[1];
const set = (key, value, ttl) =>
  "__Host-" +
  key +
  "=" +
  value +
  "; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=" +
  ttl;
const redirect = (location, c) =>
  new Response(null, {
    status: 303,
    headers: { Location: location, "Set-Cookie": c },
  });
const json = (x) => Response.json(x);
export async function current(req, sql) {
  const s = cookie(req, "learner");
  return s
    ? sql(
        "SELECT l.id,name,email,picture,preferences FROM learners l JOIN learner_sessions s ON l.id=s.owner WHERE digest=? AND expires>?",
        await digest(s),
        Date.now(),
      ).first()
    : null;
}
export function origin(req, e, check) {
  check(req.headers.get("Origin") === e.SITE, "Invalid origin", 403);
}
export async function google(req, e, sql, check, url) {
  const client_id = e.GOOGLE_CLIENT_ID,
    redirect_uri = e.SITE + "/api/auth/google/callback";
  if (url.pathname === "/api/auth/google") {
    const verifier = random();
    const params = new URLSearchParams({
      client_id,
      redirect_uri,
      response_type: "code",
      scope: "openid email profile",
      state: await digest("state" + verifier),
      nonce: await digest("nonce" + verifier),
      code_challenge: await digest(verifier),
      code_challenge_method: "S256",
      prompt: "select_account",
    });
    return redirect(
      "https://accounts.google.com/o/oauth2/v2/auth?" + params,
      set("flow", verifier, 600),
    );
  }
  const fail = () =>
    redirect(e.SITE + "/learner?signin=failed", set("flow", "", 0));
  const code_verifier = cookie(req, "flow"),
    code = url.searchParams.get("code");
  if (
    !code_verifier ||
    !code ||
    url.searchParams.get("state") !== (await digest("state" + code_verifier))
  )
    return fail();
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id,
        client_secret: e.GOOGLE_CLIENT_SECRET,
        redirect_uri,
        code_verifier,
        code,
        grant_type: "authorization_code",
      }),
    });
    if (!response.ok) return fail();
    const { payload: p } = await jwtVerify(
      (await response.json()).id_token,
      keys,
      {
        issuer: ["accounts.google.com", "https://accounts.google.com"],
        audience: client_id,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "sub", "iat"],
      },
    );
    if (
      !p.sub ||
      !p.email ||
      p.email_verified !== true ||
      p.nonce !== (await digest("nonce" + code_verifier))
    )
      return fail();
    return establish(p, e, sql);
  } catch {
    return fail();
  }
}
export async function establish(p, e, sql) {
  const now = Date.now(),
    session = random(),
    ttl = 7 * 86400;
  const account = await sql(
    "INSERT INTO learners(id,subject,name,email,picture,joined,last_login) VALUES(?,?,?,?,?,?,?) ON CONFLICT(subject) DO UPDATE SET name=excluded.name,email=excluded.email,picture=excluded.picture,last_login=excluded.last_login RETURNING id",
    crypto.randomUUID(),
    p.sub,
    p.name || p.email,
    p.email,
    p.picture || "",
    now,
    now,
  ).first();
  await e.DB.batch([
    sql("DELETE FROM learner_sessions WHERE expires<=?", now),
    sql(
      "INSERT INTO learner_sessions VALUES(?,?,?)",
      await digest(session),
      account.id,
      now + ttl * 1000,
    ),
  ]);
  return redirect(e.SITE + "/learner", set("learner", session, ttl));
}
const str = (s, n = 1800) => (typeof s === "string" ? s.slice(0, n) : "");
export function clean(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    throw new TypeError("Expected a study entry object");
  }
  return {
    skill: str(entry.skill, 120),
    goal: str(entry.goal),
    day: Number.isInteger(entry.day) ? entry.day : -1,
    days: (Array.isArray(entry.days) ? entry.days : [])
      .slice(0, 7)
      .map((s) => str(s)),
    scores: (Array.isArray(entry.scores) ? entry.scores : [])
      .slice(0, 2)
      .filter((n) => [0, 33, 67, 100].includes(n)),
    links: (Array.isArray(entry.links) ? entry.links : [])
      .filter((l) => l && typeof l === "object" && typeof l.url === "string")
      .filter((l) =>
        /^https:\/\/(www\.)?(youtube\.com|coursera\.org|freecodecamp\.org|nptel\.ac\.in)\//i.test(
          l.url,
        ),
      )
      .slice(0, 6)
      .map((l) => ({ url: str(l.url, 600), title: str(l.title, 200) })),
    lesson: str(entry.lesson, 900),
    next: str(entry.next, 900),
  };
}
export async function learners(req, e, sql, check, path, verify) {
  const get = req.method === "GET";
  if (path === "admin/learners")
    return json(
      (
        await sql(`SELECT l.id,name,email,joined,last_login,
 (SELECT count(*) FROM learner_interviews WHERE owner=l.id) interviews,
 (SELECT sum(inr) FROM agent_events WHERE interview IN (SELECT interview FROM learner_interviews WHERE owner=l.id)) cost,
 (SELECT count(*) FROM learner_activity WHERE owner=l.id) drills,
 (SELECT count(*) FROM learner_activity WHERE owner=l.id AND json_array_length(payload,'$.scores')=2) completed,
 (SELECT avg(json_extract(payload,'$.scores[1]')-json_extract(payload,'$.scores[0]')) FROM learner_activity WHERE owner=l.id) gain,
 (SELECT max(at) FROM learner_activity WHERE owner=l.id) active
 FROM learners l ORDER BY last_login DESC`).all()
      ).results,
    );
  const profile = await current(req, sql);
  if (get && path === "learner/me") return json(profile);
  check(profile, "Sign in again", 401);
  const owner = profile.id;
  const query = (s, ...a) => sql(s, owner, ...a);
  if (get) {
    if (path.startsWith("learner/pdf/")) {
      const id = path.split("/")[2];
      const row = await query(
        "SELECT pdf FROM interviews JOIN learner_interviews ON id=interview WHERE owner=? AND id=?",
        id,
      ).first();
      check(row, "Report unavailable", 404);
      const data =
        row.pdf || (await e.MEDIA?.get("reports/" + id + ".pdf"))?.body;
      check(data, "Report unavailable", 404);
      return new Response(Array.isArray(data) ? Uint8Array.from(data) : data, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="PanelCoach.pdf"',
        },
      });
    }
    const history = (
      await query(
        "SELECT id,at,payload FROM learner_activity WHERE owner=? ORDER BY at DESC",
      ).all()
    ).results.map((r) => ({
      ...JSON.parse(r.payload),
      id: r.id,
      date: new Date(r.at).toISOString(),
    }));
    const interviews = (
      await query(
        "SELECT id,scheduled,status,json_extract(config,'$.title') title,json_extract(config,'$.demo') demo,report FROM interviews JOIN learner_interviews ON interview=id WHERE owner=? ORDER BY scheduled DESC",
      ).all()
    ).results.map((i) => ({ ...i, report: JSON.parse(i.report) }));
    return json({ profile, history, interviews });
  }
  origin(req, e, check);
  check(req.method === "POST", "Use POST", 405);
  const body = await req.json().catch(() => null);
  check(
    body && typeof body === "object" && !Array.isArray(body),
    "Expected a JSON object",
    400,
  );
  check(body.owner === owner, "Account changed. Refresh to continue.", 409);
  if (path === "learner/logout" || path === "learner/delete") {
    if (path === "learner/delete") {
      check(body.confirm === "DELETE", "Confirmation required", 400);
      const ids =
        "SELECT interview FROM learner_interviews JOIN interviews ON interview=id WHERE owner=? AND json_extract(config,'$.demo')=1";
      check(
        !(await query(
          "SELECT id FROM interviews WHERE id IN (" +
            ids +
            ") AND status='Live' AND started>?",
          Date.now() - 10800000,
        ).first()),
        "End active interviews before deleting.",
        409,
      );
      await e.DB.batch([
        ...["events", "agent_events", "chunks"].map((t) =>
          query("DELETE FROM " + t + " WHERE interview IN (" + ids + ")"),
        ),
        query("DELETE FROM interviews WHERE id IN (" + ids + ")"),
        query("DELETE FROM learners WHERE id=?"),
      ]);
    } else
      await (
        body.all
          ? query("DELETE FROM learner_sessions WHERE owner=?")
          : query(
              "DELETE FROM learner_sessions WHERE owner=? AND digest=?",
              await digest(cookie(req, "learner")),
            )
      ).run();
    return new Response("{}", {
      headers: { "Set-Cookie": set("learner", "", 0) },
    });
  }
  if (path === "learner/link") {
    const { id, nonce } = await verify(body.proof, "session");
    const row = await sql(
      "SELECT nonce,json_extract(config,'$.email') email FROM interviews WHERE id=?",
      id,
    ).first();
    check(
      row &&
        nonce &&
        row.nonce === nonce &&
        row.email.toLowerCase() === profile.email.toLowerCase(),
      "Sign in with the interview email",
      403,
    );
    const linked = await sql(
      "INSERT OR IGNORE INTO learner_interviews VALUES(?,?)",
      id,
      owner,
    ).run();
    check(
      linked.meta.changes === 1,
      "Already linked",
      409,
    );
  } else if (path === "learner/preferences") {
    const prefs = {
      role: str(body.role, 100),
      lang: str(body.lang, 5),
      memory: body.memory === true,
    };
    await sql(
      "UPDATE learners SET preferences=? WHERE id=?",
      JSON.stringify(prefs),
      owner,
    ).run();
  } else if (path === "learner/clear")
    await query("DELETE FROM learner_activity WHERE owner=?").run();
  else if (path === "learner/save") {
    check(
      Array.isArray(body.entries) &&
        body.entries.length > 0 &&
        body.entries.length <= 100 &&
        JSON.stringify(body.entries).length <= 500000,
      "Invalid history size",
      400,
    );
    await e.DB.batch(
        body.entries.map((entry) => {
          check(
            entry && typeof entry === "object" && !Array.isArray(entry) &&
              typeof entry.id === "string" && entry.id.length > 0 && entry.id.length <= 80,
            "Invalid drill identity",
            400,
          );
        const data = clean(entry);
        check(
            data.skill && data.scores.length,
          "Invalid drill",
          400,
        );
        const at = body.imported
          ? Math.min(Date.parse(entry.date) || Date.now(), Date.now())
          : Date.now();
        return query(
          "INSERT INTO learner_activity VALUES(?,?,?,?) ON CONFLICT(owner,id) DO UPDATE SET at=excluded.at,payload=excluded.payload",
          entry.id,
          at,
          JSON.stringify({ ...data, imported: !!body.imported }),
        );
      }),
    );
  } else check(false, "Unknown route", 404);
  return json({ ok: true });
}
