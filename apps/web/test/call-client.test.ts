/// <reference types="node" />
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { CallState } from "@mmivf/shared";
import { CallClient } from "../src/net/call";
import type { CallEvent, PresenceClient } from "../src/net/presence";

const descriptors = new Map<string, PropertyDescriptor | undefined>();
const clients: CallClient[] = [];
function stub(name: string, value: unknown) {
  if (!descriptors.has(name)) descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise<void>((r) => setImmediate(r)); };

class Track {
  enabled = true;
  readyState = "live";
  constructor(readonly kind: "audio" | "video") {}
  stop() { this.readyState = "ended"; }
  addEventListener() {}
}
class Stream {
  readonly track: Track;
  constructor(readonly id: string, kind: "audio" | "video") { this.track = new Track(kind); }
  getTracks() { return [this.track]; }
  getAudioTracks() { return this.track.kind === "audio" ? [this.track] : []; }
  getVideoTracks() { return this.track.kind === "video" ? [this.track] : []; }
  addEventListener() {}
}
class Peer {
  static all: Peer[] = [];
  signalingState = "stable";
  connectionState = "new";
  localDescription: { type: string; sdp: string } | null = null;
  remoteDescription: { type: string; sdp: string } | null = null;
  candidates: unknown[] = [];
  closed = false;
  onnegotiationneeded: (() => Promise<void>) | null = null;
  onicecandidate: unknown;
  ontrack: unknown;
  onconnectionstatechange: unknown;
  constructor() { Peer.all.push(this); }
  addTrack() { return {}; }
  removeTrack() {}
  close() { this.closed = true; }
  async setRemoteDescription(value: { type: string; sdp: string }) { this.remoteDescription = value; }
  async setLocalDescription() { this.localDescription = { type: this.remoteDescription?.type === "offer" ? "answer" : "offer", sdp: "v=0" }; }
  async addIceCandidate(value: unknown) { this.candidates.push(value); }
}
class Presence {
  callHandler: ((event: CallEvent) => void) | null = null;
  last: Extract<CallEvent, { t: "call" }> | null = null;
  sent: unknown[] = [];
  stands = 0;
  latestCall() { return this.last; }
  getSnapshot() { return { selfId: "self", floor: 1 }; }
  sendCall(value: unknown) { this.sent.push(value); }
  sendStand() { this.stands++; }
  emit(event: CallEvent) { if (event.t === "call") this.last = event; this.callHandler?.(event); }
}
function meeting(table = "lobby-1", peer = false): CallState {
  return { floor: 1, table, host: "self", members: [
    { id: "self", name: "Self", seat: 0, mic: false, cam: null, screen: null },
    ...(peer ? [{ id: "peer", name: "Peer", seat: 1, mic: false, cam: null, screen: null }] : []),
  ] };
}
function create() {
  const presence = new Presence();
  const client = new CallClient(presence as unknown as PresenceClient);
  clients.push(client); client.attach();
  return { presence, client };
}
let mediaRequests = 0;
let streams: Stream[];
let removedAudio = 0;
beforeEach(() => {
  mediaRequests = 0; streams = []; removedAudio = 0; Peer.all = [];
  stub("window", { isSecureContext: true, setInterval: () => 1, clearInterval: () => {} });
  stub("navigator", { mediaDevices: {
    getUserMedia: async (constraints: { audio?: unknown }) => {
      mediaRequests++;
      const s = new Stream(`media-${mediaRequests}`, constraints.audio ? "audio" : "video"); streams.push(s); return s;
    },
    getDisplayMedia: async () => { const s = new Stream("screen-1", "video"); streams.push(s); return s; },
  } });
  stub("fetch", async () => ({ ok: true, json: async () => ({ iceServers: [] }) }));
  stub("RTCPeerConnection", Peer);
  stub("document", { body: { append() {} }, createElement: () => ({ autoplay: false, hidden: false, dataset: {}, srcObject: null, setAttribute() {}, play: async () => {}, remove() { removedAudio++; } }) });
  // No AudioContext is needed to verify device ownership and signaling; prime handles unavailable analysis.
  stub("AudioContext", undefined);
});
afterEach(() => {
  for (const c of clients.splice(0)) c.detach();
  for (const [name, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  descriptors.clear();
});

test("joining and StrictMode reattachment never start a device automatically", async () => {
  const { presence, client } = create();
  presence.emit({ t: "call", call: meeting() }); await flush();
  assert.equal(client.getSnapshot().call?.table, "lobby-1");
  assert.equal(mediaRequests, 0);
  client.detach(); assert.equal(presence.callHandler, null);
  client.attach(); await flush();
  assert.equal(client.getSnapshot().call?.table, "lobby-1");
  assert.equal(client.getSnapshot().cam, false);
  assert.equal(client.getSnapshot().mic, false);
  assert.equal(mediaRequests, 0);
});

test("a late camera grant from the previous table cannot replace the new table's camera", async () => {
  const old = deferred<Stream>();
  const oldStream = new Stream("old-camera", "video"), newStream = new Stream("new-camera", "video");
  let requests = 0;
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: () => ++requests === 1 ? old.promise : Promise.resolve(newStream) });
  const { presence, client } = create();
  presence.emit({ t: "call", call: meeting() }); await flush();
  const opening = client.toggleCam();
  assert.equal(client.getSnapshot().starting, "cam");
  presence.emit({ t: "call", call: null });
  presence.emit({ t: "call", call: meeting("lobby-2") }); await flush();
  await client.toggleCam();
  old.resolve(oldStream); await opening;
  assert.equal(oldStream.track.readyState, "ended");
  assert.equal(newStream.track.readyState, "live");
  assert.equal(client.getSnapshot().localCam?.id, "new-camera");
});

test("standing immediately stops all local devices; disconnect also closes peers", async () => {
  const { presence, client } = create();
  presence.emit({ t: "call", call: meeting("lobby-1", true) }); await flush();
  await client.toggleMic(); await client.toggleCam(); await client.startScreen();
  assert.equal(streams.length, 3);
  assert.ok(streams.every((s) => s.track.readyState === "live"));
  client.leave();
  assert.equal(presence.stands, 1);
  assert.ok(streams.every((s) => s.track.readyState === "ended"));
  presence.emit({ t: "call", call: null });
  assert.ok(Peer.all.every((p) => p.closed));
  assert.equal(removedAudio, 1);
  assert.equal(client.getSnapshot().call, null);
  assert.equal(client.getSnapshot().localCam, null);
  assert.equal(client.getSnapshot().remote.size, 0);
});

test("a pending microphone permission is released after leaving", async () => {
  const pending = deferred<Stream>(), stream = new Stream("late-microphone", "audio");
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: () => pending.promise });
  const { presence, client } = create();
  presence.emit({ t: "call", call: meeting() }); await flush();
  const opening = client.toggleMic();
  client.leave(); pending.resolve(stream); await opening;
  assert.equal(stream.track.readyState, "ended");
  assert.equal(client.getSnapshot().mic, false);
});

test("a rejected screen presenter stops capture without disabling camera or microphone", async () => {
  const { presence, client } = create();
  presence.emit({ t: "call", call: meeting() }); await flush();
  await client.toggleMic(); await client.toggleCam(); await client.startScreen();
  presence.emit({ t: "call_error", message: { id: "Layar terpakai", en: "Screen busy" } });
  assert.equal(streams[2]?.track.readyState, "ended");
  assert.equal(streams[0]?.track.readyState, "live");
  assert.equal(streams[1]?.track.readyState, "live");
  assert.equal(client.getSnapshot().screen, false);
  assert.equal(client.getSnapshot().cam, true);
  assert.equal(client.getSnapshot().mic, true);
});

test("ICE received before an offer is buffered and outsider signals are ignored", async () => {
  const { presence, client } = create();
  presence.emit({ t: "call", call: meeting("lobby-1", true) }); await flush();
  const candidate = { kind: "ice", candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 } as const;
  presence.emit({ t: "signal", from: "outsider", data: { kind: "offer", sdp: "outside" } });
  presence.emit({ t: "signal", from: "peer", data: candidate }); await flush();
  assert.equal(Peer.all.length, 1);
  assert.equal(Peer.all[0]?.candidates.length, 0);
  presence.emit({ t: "signal", from: "peer", data: { kind: "offer", sdp: "v=0" } }); await flush();
  assert.equal(Peer.all[0]?.candidates.length, 1);
  assert.deepEqual(presence.sent.at(-1), { t: "signal", to: "peer", data: { kind: "answer", sdp: "v=0" } });
  assert.equal(client.getSnapshot().call?.members.length, 2);
});

test("disconnect while ICE settings load cannot resurrect a stale meeting", async () => {
  const pending = deferred<{ ok: boolean; json: () => Promise<{ iceServers: never[] }> }>();
  stub("fetch", () => pending.promise);
  const { presence, client } = create();
  presence.emit({ t: "call", call: meeting("lobby-1", true) }); await flush();
  presence.emit({ t: "call", call: null });
  pending.resolve({ ok: true, json: async () => ({ iceServers: [] }) }); await flush();
  assert.equal(client.getSnapshot().call, null);
  assert.equal(Peer.all.length, 0);
});
