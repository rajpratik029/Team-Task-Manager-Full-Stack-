import crypto from "crypto";

export function id(prefix) {
  return `${prefix}_${crypto.randomBytes(10).toString("hex")}`;
}

