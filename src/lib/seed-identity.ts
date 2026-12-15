import { createHash } from "node:crypto"

// RFC 9562 UUIDv5. Namespace and source keys are stable across executions.
const namespace = Buffer.from("319f15341f7f4fd4bc892d0aefda6ecb", "hex")
export function seedEntityId(entity: string, source: string) {
  const hash = createHash("sha1")
    .update(namespace)
    .update(`${entity}:${source}`)
    .digest()
  hash[6] = (hash[6] & 0x0f) | 0x50
  hash[8] = (hash[8] & 0x3f) | 0x80
  const hex = hash.subarray(0, 16).toString("hex")
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-")
}
