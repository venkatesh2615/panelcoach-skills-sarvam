import assert from "node:assert/strict";
const origin = process.env.SITE || "https://sarvam-panelcoach.pages.dev";
async function request(path, key, body) {
  return fetch(origin + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}
assert.equal((await request("admin/personas", "invalid")).status, 403);
const admin = await (
  await request("admin/login", process.env.ADMIN_KEY, {})
).json();
const { list } = await (await request("admin/personas", admin.token)).json();
assert.ok(list.length >= 3);
const roles = await (await request("panels")).json();
assert.ok(roles.length > 0);
assert.equal((await request("demo", "", {})).status, 400);
const { link, id } = await (
  await request("demo", "", {
    role: roles[0].id,
    name: "Test learner",
    email: "test@example.invalid",
    profile: "I build Python services.",
    consent: "yes",
  })
).json();
const validate = "candidate/validate/" + link.split("/").pop();
const lobby = await (await request(validate)).json();
assert.equal(lobby.panel.length, 3);
const sessions = await Promise.all(
  [1, 2].map(() => request("candidate/livekit-token", lobby.token, {})),
);
assert.deepEqual(sessions.map((r) => r.status).sort(), [200, 409]);
const { token, jwt } = await sessions.find((r) => r.ok).json();
assert.equal(
  JSON.parse(Buffer.from(jwt.split(".")[1], "base64url")).video.room,
  id,
);
assert.equal((await request(validate)).status, 409);
assert.equal((await request("candidate/report/" + id, "bad")).status, 403);
assert.equal((await request("candidate/report/" + id, token)).status, 200);
assert.equal(
  (await request("admin/interviews/" + id + "/review", admin.token)).status,
  200,
);
console.log(
  "Admin, demo, concurrent redemption, room grants and report isolation passed. Test ID",
  id,
);
