import crypto from "node:crypto";

// Hash de senha (scrypt + salt aleatório). A senha em texto puro nunca é
// persistida nem trafegada — apenas o hash e o salt ficam em server/data/.
export function hashPassword(password: string): { senhaHash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const senhaHash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { senhaHash, salt };
}

export function verifyPassword(
  password: string,
  record: { senhaHash: string; salt: string },
): boolean {
  const candidate = crypto.scryptSync(password, record.salt, 32).toString("hex");
  return crypto.timingSafeEqual(
    Buffer.from(candidate, "hex"),
    Buffer.from(record.senhaHash, "hex"),
  );
}
