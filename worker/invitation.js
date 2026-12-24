const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function invitation(c, link, recording = false) {
  let zone = c.timeZone || "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en-IN", { timeZone: zone });
  } catch {
    zone = "Asia/Kolkata";
  }
  const format = (ms, options) =>
    new Intl.DateTimeFormat("en-IN", { timeZone: zone, ...options }).format(ms);
  const day = (ms) =>
    format(ms, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  const time = (ms) =>
    format(ms, { hour: "numeric", minute: "2-digit", hour12: true });
  const start = c.scheduled,
    opens = start - 600000,
    closes = start + 900000;
  const when = day(start) + " · " + time(start);
  const window =
    day(opens) === day(closes)
      ? time(opens) + " – " + time(closes)
      : day(opens) +
        " " +
        time(opens) +
        " – " +
        day(closes) +
        " " +
        time(closes);
  const tz = ["Asia/Kolkata", "Asia/Calcutta"].includes(zone)
    ? "India Standard Time (UTC+05:30)"
    : zone.replaceAll("_", " ");
  const title = c.title.replace(/[\r\n]+/g, " ").trim();
  const subject = "Interview invitation | " + title + " | " + day(start);
  const panel = c.panel.map((p) => p.role).join(" · ");
  const equipment =
    "Use a laptop or desktop with Chrome or Edge, a stable connection, camera and microphone. You’ll need to share your entire monitor and stay in full screen.";
  const privacy = recording
    ? "Screen and camera recording is enabled for a five-day audit."
    : "Screen and camera recording is off.";
  const instructions =
    "You can pause to think. Say “Submit answer” or use the Submit button when you finish. Say “Please repeat” or “Please clarify” for help.";
  const support =
    "If you need an accommodation or a different time, please contact the person who scheduled your interview.";
  const text = `Dear ${c.name},

You’re invited to a live AI panel interview for the ${title} role.

Start: ${when}
Time zone: ${tz}
Join window: ${window}
Panel: ${panel}

Open your private interview lobby: ${link}

${equipment} ${privacy}
${instructions}

${support}

Best regards,
PanelCoach Interview Team`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f1f5f9;color:#21354b;font:15px/1.6 Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">Your interview starts ${escape(when)} · ${escape(tz)}. Review your panel and device requirements.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:22px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:white;border:1px solid #dbe4ed;border-radius:14px;overflow:hidden;text-align:left">
<tr><td style="background:#142840;padding:20px 26px;color:white;font-size:20px;font-weight:bold;border-top:5px solid #16be9d"><span style="color:#54e4bf">▂▆█▅▂</span> &nbsp; PanelCoach</td></tr>
<tr><td style="padding:26px;overflow-wrap:anywhere">
<div style="color:#007863;font-size:12px;font-weight:bold;letter-spacing:1.6px">INTERVIEW INVITATION</div>
<h1 style="font-size:25px;line-height:1.3;margin:6px 0 22px">${escape(title)}</h1>
<p>Dear ${escape(c.name)},</p>
<p>We’re pleased to invite you to a live AI panel interview. Please have an example of a project ready to discuss, including your decisions and the outcome.</p>
<table role="presentation" width="100%" style="background:#eff8f6;border-left:4px solid #00856e;border-radius:6px"><tr><td style="padding:16px">
<strong style="font-size:17px">${escape(when)}</strong><br>${escape(tz)}<br>
<span style="color:#365669">Join between ${escape(window)}</span></td></tr></table>
<p style="margin:23px 0 5px"><a href="${escape(link)}" style="display:inline-block;border-radius:7px;background:#007963;padding:13px 24px;color:white;text-decoration:none;font-weight:bold">Open interview lobby &nbsp; →</a></p>
<div style="font-size:13px;color:#52657b">This link is private. Please join during the window above.</div>
<h2 style="font-size:17px;margin:24px 0 4px">Your AI panel</h2>${escape(panel)}
<h2 style="font-size:17px;margin:20px 0 4px">Before you join</h2>${equipment} ${privacy}
<p>${instructions}</p>
<p>${support}</p>
Best regards,<br><strong>PanelCoach Interview Team</strong>
</td></tr>
<tr><td style="background:#f7fafc;color:#536880;font-size:12px;padding:16px 26px">If the button doesn’t work, <a href="${escape(link)}" style="color:#006753">open your invitation here</a> or copy its address into your browser.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}
