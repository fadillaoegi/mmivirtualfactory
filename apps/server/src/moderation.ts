/**
 * Who may do what, and who may not. In memory only: a server restart ends staff mode, room access,
 * mutes and removals, like every other live state of the factory.
 */

const HOUR = 3_600_000;
export const GRANT_MS = 12 * HOUR;
export const MUTE_MS = 24 * HOUR;
export const REMOVE_MS = 24 * HOUR;
/** Shorter than the guest's own ban: an office or a phone network can share one address. */
export const REMOVE_IP_MS = HOUR;

class Expiring {
  private readonly until = new Map<string, number>();
  constructor(private readonly clock: () => number) {}

  set(key: string, ms: number): void {
    const now = this.clock();
    for (const [k, t] of this.until) if (t <= now) this.until.delete(k);
    this.until.set(key, now + ms);
  }
  has(key: string): boolean {
    return (this.until.get(key) ?? 0) > this.clock();
  }
  delete(key: string): void {
    this.until.delete(key);
  }
}

const isLoopback = (ip: string) => ip === "::1" || ip.startsWith("127.") || ip.startsWith("::ffff:127.");
const MAX_ADDRESSES = 10_000;

export class Moderation {
  private readonly owners: Expiring;
  private readonly staff: Expiring;
  private readonly muted: Expiring;
  private readonly removed: Expiring;
  private readonly removedIps: Expiring;
  /** Latest address of recent guests, so a removed guest can not simply check in again. */
  private readonly addresses = new Map<string, string>();

  constructor(clock: () => number = Date.now) {
    this.owners = new Expiring(clock);
    this.staff = new Expiring(clock);
    this.muted = new Expiring(clock);
    this.removed = new Expiring(clock);
    this.removedIps = new Expiring(clock);
  }

  grantOwner(guestId: string): void {
    this.owners.set(guestId, GRANT_MS);
  }
  grantStaff(guestId: string): void {
    this.staff.set(guestId, GRANT_MS);
  }
  isStaff(guestId: string): boolean {
    return this.staff.has(guestId);
  }
  hasOwnerAccess(guestId: string): boolean {
    return this.owners.has(guestId) || this.isStaff(guestId);
  }

  setMuted(guestId: string, on: boolean): void {
    if (on) this.muted.set(guestId, MUTE_MS);
    else this.muted.delete(guestId);
  }
  isMuted(guestId: string): boolean {
    return this.muted.has(guestId);
  }

  saw(guestId: string, ip: string): void {
    this.addresses.delete(guestId);
    this.addresses.set(guestId, ip);
    if (this.addresses.size > MAX_ADDRESSES) this.addresses.delete(this.addresses.keys().next().value as string);
  }
  /** The guest deleted their data. */
  forget(guestId: string): void {
    this.owners.delete(guestId);
    this.staff.delete(guestId);
    this.addresses.delete(guestId);
  }
  remove(guestId: string): void {
    this.removed.set(guestId, REMOVE_MS);
    const ip = this.addresses.get(guestId);
    // A loopback address means an unconfigured proxy (TRUST_PROXY): blocking it would block everyone.
    if (ip && !isLoopback(ip)) this.removedIps.set(ip, REMOVE_IP_MS);
  }
  isRemoved(guestId: string): boolean {
    return this.removed.has(guestId);
  }
  /** New check-ins from a removed guest's address wait; guests already known are not affected. */
  isAddressRemoved(ip: string): boolean {
    return this.removedIps.has(ip);
  }
}
