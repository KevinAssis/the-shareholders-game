import crypto from "node:crypto";

// Apenas o hash de senha e o salt são persistidos.
export function hashPassword(password: string): { senhaHash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const senhaHash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { senhaHash, salt };
}

export function verifyPassword(
  password: string,
  record: { senhaHash?: string; salt?: string },
): boolean {
  if (!record.salt || !record.senhaHash || !/^[a-f0-9]{64}$/i.test(record.senhaHash)) return false;
  const candidate = crypto.scryptSync(password, record.salt, 32);
  return crypto.timingSafeEqual(candidate, Buffer.from(record.senhaHash, "hex"));
}
