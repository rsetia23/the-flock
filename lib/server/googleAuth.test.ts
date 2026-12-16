import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GOOGLE_TOKEN_URL, googleFinish, googleStart } from "./googleAuth";

const client = { clientId: "client-123.apps.googleusercontent.com", clientSecret: "shh" };
const redirect = "https://playtheflock.com/auth/callback";

/** A stand-in for fetch that records the request and answers with `reply`. */
const fakeFetch = (reply: { status?: number; body?: unknown }) => {
  const calls: { url: string; body: URLSearchParams }[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: new URLSearchParams(String(init?.body)) });
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
  }) as typeof fetch;
  return { fn, calls };
};

describe("googleStart", () => {
  it("sends the browser to Google with PKCE, state and a hashed nonce", () => {
    const { url, state } = googleStart(client, redirect);
    const q = new URL(url).searchParams;
    const pending = JSON.parse(state) as { state: string; verifier: string; nonce: string; redirectUri: string };
    expect(new URL(url).origin).toBe("https://accounts.google.com");
    expect(q.get("client_id")).toBe(client.clientId);
    expect(q.get("redirect_uri")).toBe(redirect);
    expect(q.get("scope")).toBe("openid email profile");
    expect(q.get("state")).toBe(pending.state);
    expect(q.get("code_challenge_method")).toBe("S256");
    expect(q.get("code_challenge")).toBe(createHash("sha256").update(pending.verifier).digest("base64url"));
    expect(q.get("nonce")).toBe(createHash("sha256").update(pending.nonce).digest("hex"));
    expect(url).not.toContain(client.clientSecret);
    expect(url).not.toContain(pending.verifier);
  });

  it("uses fresh secrets every time", () => {
    const a = JSON.parse(googleStart(client, redirect).state) as Record<string, string>;
    const b = JSON.parse(googleStart(client, redirect).state) as Record<string, string>;
    expect(a.state).not.toBe(b.state);
    expect(a.verifier).not.toBe(b.verifier);
    expect(a.nonce).not.toBe(b.nonce);
  });
});

describe("googleFinish", () => {
  const started = () => {
    const { state } = googleStart(client, redirect);
    return { raw: state, pending: JSON.parse(state) as { state: string; verifier: string; nonce: string } };
  };
  const tokens = { body: { id_token: "id.tok.en", access_token: "access" } };

  it("trades the code for Google's tokens", async () => {
    const { raw, pending } = started();
    const { fn, calls } = fakeFetch(tokens);
    const got = await googleFinish(client, new URLSearchParams({ code: "abc", state: pending.state }), raw, fn);
    expect(got).toEqual({ idToken: "id.tok.en", accessToken: "access", nonce: pending.nonce });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(GOOGLE_TOKEN_URL);
    expect(Object.fromEntries(calls[0].body)).toEqual({
      grant_type: "authorization_code",
      code: "abc",
      client_id: client.clientId,
      client_secret: client.clientSecret,
      redirect_uri: redirect,
      code_verifier: pending.verifier,
    });
  });

  it("refuses a callback whose state doesn't match, without asking Google", async () => {
    const { raw } = started();
    const { fn, calls } = fakeFetch(tokens);
    expect(await googleFinish(client, new URLSearchParams({ code: "abc", state: "forged" }), raw, fn)).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("returns null when cancelled at Google (no code)", async () => {
    const { raw, pending } = started();
    const { fn, calls } = fakeFetch(tokens);
    const params = new URLSearchParams({ error: "access_denied", state: pending.state });
    expect(await googleFinish(client, params, raw, fn)).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("returns null for a garbled cookie or a refused exchange", async () => {
    const { raw, pending } = started();
    const params = new URLSearchParams({ code: "abc", state: pending.state });
    expect(await googleFinish(client, params, "not json", fakeFetch(tokens).fn)).toBeNull();
    expect(await googleFinish(client, params, raw, fakeFetch({ status: 400, body: { error: "invalid_grant" } }).fn)).toBeNull();
    expect(await googleFinish(client, params, raw, fakeFetch({ body: { access_token: "only" } }).fn)).toBeNull();
  });
});
