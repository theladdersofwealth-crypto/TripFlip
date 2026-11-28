// Travelpayouts packed rows: both stop counts must be explicitly zero.
export function isDirectRoundTrip(row) {
  if (!Array.isArray(row) || row[5] !== 0 || row[6] !== 0) return false;
  const [dest, dep, ret, price] = row;
  return typeof dest === "string" && /^[A-Z]{3}$/.test(dest)
    && typeof price === "number" && Number.isFinite(price) && price > 0
    && typeof dep === "string" && typeof ret === "string"
    && Number.isFinite(Date.parse(dep)) && Date.parse(ret) > Date.parse(dep);
}
