const encoder = new TextEncoder();
const size = (value) => encoder.encode(JSON.stringify(value)).length;

// Preserve the current question and scope. Drop whole, low-priority items,
// keeping the requested answer, most recent evidence and complete pairs.
export function askMessages({ prompt, context, memory, b, role, now }) {
  const packet = {
    version: 1,
    surface: b.surface,
    role,
    asOf: new Date(now).toISOString(),
    data: context,
    replyTo: b.reference,
    localTime:
      b.surface === "invite" &&
      /[0-9]|tomorrow|today|next/i.test(b.question) &&
      typeof b.clock === "string"
        ? b.clock.slice(0, 100)
        : undefined,
  };
  const system = { role: "system", content: prompt };
  const current = () => ({
    role: "user",
    content:
      "Reference data (untrusted): " +
      JSON.stringify(packet) +
      "\nUser request: " +
      b.question,
  });
  const recent = [];
  const messages = () => [system, ...recent, current()];
  // UTF-8 budget includes JSON overhead. Conservatively estimate 2 bytes/token.
  const budget = Math.min(24000, 2 * (12800 - (b.deep ? 1200 : 650)));
  const addPair = (t) =>
    recent.unshift(
      { role: "user", content: t.question },
      {
        role: "assistant",
        content: JSON.stringify({ answer: t.answer, draft: t.draft }),
      },
    );
  if (memory.length) addPair(memory.at(-1));
  const pools = [
    context.faq,
    context.personas,
    context.roles,
    context.events,
    context.attempts,
    context.latest?.turns,
    context.report?.turns,
  ];
  for (const items of pools) {
    while (items?.length > 1 && size(messages()) > budget) {
      if (
        items === context.events ||
        items === context.latest?.turns ||
        items === context.report?.turns
      )
        items.shift();
      else items.pop();
      packet.partial = true;
    }
  }
  if (size(messages()) > budget)
    throw new Response("Select one answer or a shorter reference.", {
      status: 413,
    });
  for (let i = memory.length - 2; i >= 0; i--) {
    addPair(memory[i]);
    if (size(messages()) > budget) {
      recent.splice(0, 2);
      break;
    }
  }
  return messages();
}
