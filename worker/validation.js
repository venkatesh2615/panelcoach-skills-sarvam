export function validEmail(value) {
  if (typeof value !== "string" || value.length > 254) return false;
  const [local, domain, ...extra] = value.split("@");
  if (!local || local.length > 64 || !domain || extra.length) return false;
  if (
    !local
      .split(".")
      .every((part) => /^[a-z0-9!#$%&'*+/=?^_{}|~\-]+$/i.test(part))
  )
    return false;
  const labels = domain.split(".");
  return (
    labels.length >= 2 &&
    /^[a-z]{2,63}$/i.test(labels.at(-1)) &&
    labels.every((label) =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label),
    )
  );
}
