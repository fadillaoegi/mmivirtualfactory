import { createHmac } from "node:crypto";
import type { IceServer } from "@mmivf/shared";

export interface TurnConfig {
  urls: string[];
  secret: string;
  ttlSeconds: number;
}

/**
 * Short-lived TURN credentials (the TURN REST API scheme coturn checks with `use-auth-secret`):
 * username "<expiry unix seconds>:mmivf", credential base64(HMAC-SHA1(secret, username)).
 * coturn refuses them after the expiry. The guest ID is deliberately not part of the username.
 */
export function turnCredentials(turn: TurnConfig, nowMs: number): IceServer {
  const username = `${Math.floor(nowMs / 1000) + turn.ttlSeconds}:mmivf`;
  const credential = createHmac("sha1", turn.secret).update(username).digest("base64");
  return { urls: turn.urls, username, credential };
}
