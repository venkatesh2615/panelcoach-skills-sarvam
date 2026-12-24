// Sarvam pay-as-you-go INR, before GST. Store the applied rates on each event.
// https://docs.sarvam.ai/api/getting-started/pricing
const rates = {
  "sarvam-prism": { input: 4, per: 1000000 },
  "sarvam-translate:v1": { characters: 2, per: 1000 },
  "sarvam-105b": { input: 10, cached: 0.25, output: 25, per: 1000000 },
  "bulbul:v4-flash": { characters: 2, per: 1000 },
  "saaras:v4": { seconds: 0.49, per: 60 },
  "Document AI": { pages: 0.5, per: 1 },
};
export function price(event) {
  const rate = rates[event.model];
  if (!rate) return event;
  let amount = 0;
  for (const [unit, fee] of Object.entries(rate)) {
    if (unit === "per") continue;
    let value = event[unit];
    if (unit === "input") value -= event.cached;
    if (!Number.isFinite(value) || value < 0)
      return { ...event, rate, inr: null };
    amount += fee * value;
  }
  return { ...event, rate, inr: amount / rate.per };
}
export function eventInsert(db, interview, event) {
  const priced = price(event);
  return db
    .prepare(
      "INSERT OR IGNORE INTO agent_events(id,interview,at,details,inr) VALUES(?,?,?,?,?)",
    )
    .bind(
      event.id,
      interview,
      event.at,
      JSON.stringify(priced),
      priced.inr ?? null,
    );
}
