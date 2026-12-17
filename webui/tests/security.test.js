import assert from "node:assert/strict";
import test from "node:test";

import {
  generateApiKey,
  isAuthorizedApiRequest,
  isAllowedManagerHost,
  isAllowedManagerOrigin,
  isAllowedManagerRequest,
  isLoopbackAddress,
  isLoopbackHostname,
} from "../security.js";

const PORT = 8890;

test("accepts IPv4 and IPv6 loopback forms", () => {
  assert.equal(isLoopbackHostname("127.0.0.1"), true);
  assert.equal(isLoopbackHostname("localhost"), true);
  assert.equal(isLoopbackHostname("[::1]"), true);
  assert.equal(isLoopbackHostname("0.0.0.0"), false);
  assert.equal(isLoopbackHostname("192.168.1.20"), false);
  assert.equal(isLoopbackAddress("127.0.0.1"), true);
  assert.equal(isLoopbackAddress("::ffff:127.0.0.1"), true);
  assert.equal(isLoopbackAddress("::1"), true);
  assert.equal(isLoopbackAddress("192.168.1.20"), false);
});

test("requires the expected loopback host and port", () => {
  assert.equal(isAllowedManagerHost("127.0.0.1:8890", PORT), true);
  assert.equal(isAllowedManagerHost("localhost:8890", PORT), true);
  assert.equal(isAllowedManagerHost("[::1]:8890", PORT), true);
  assert.equal(isAllowedManagerHost("127.0.0.1:9999", PORT), false);
  assert.equal(isAllowedManagerHost("localhost.evil.example:8890", PORT), false);
  assert.equal(isAllowedManagerHost("127.0.0.1:8890@evil.example", PORT), false);
  assert.equal(isAllowedManagerHost("192.168.1.20:8890", PORT), false);
  assert.equal(isAllowedManagerHost("", PORT), false);
});

test("rejects cross-origin browser requests while allowing same-origin and CLI clients", () => {
  assert.equal(isAllowedManagerOrigin(undefined, PORT), true);
  assert.equal(isAllowedManagerOrigin("http://127.0.0.1:8890", PORT), true);
  assert.equal(isAllowedManagerOrigin("http://localhost:8890", PORT), true);
  assert.equal(isAllowedManagerOrigin("https://evil.example", PORT), false);
  assert.equal(isAllowedManagerOrigin("http://localhost:8891", PORT), false);
  assert.equal(isAllowedManagerOrigin("null", PORT), false);
  assert.equal(isAllowedManagerOrigin("http://127.0.0.1:8890/path", PORT), false);
});

test("combines socket, host, and origin checks for the manager boundary", () => {
  const base = {
    socket: { remoteAddress: "127.0.0.1" },
    headers: { host: "127.0.0.1:8890", origin: "http://127.0.0.1:8890" },
  };
  assert.equal(isAllowedManagerRequest(base, PORT), true);
  assert.equal(
    isAllowedManagerRequest(
      { ...base, headers: { ...base.headers, origin: "https://evil.example" } },
      PORT,
    ),
    false,
  );
  assert.equal(
    isAllowedManagerRequest(
      { ...base, headers: { ...base.headers, origin: "http://localhost:8890" } },
      PORT,
    ),
    false,
  );
  assert.equal(
    isAllowedManagerRequest(
      { ...base, headers: { ...base.headers, host: "evil.example:8890" } },
      PORT,
    ),
    false,
  );
  assert.equal(
    isAllowedManagerRequest(
      { ...base, socket: { remoteAddress: "192.168.1.20" } },
      PORT,
    ),
    false,
  );
});

test("host and origin enforcement can be disabled without allowing non-loopback peers", () => {
  const crossSite = {
    socket: { remoteAddress: "127.0.0.1" },
    headers: { host: "my-local-router.lan:8890", origin: "http://my-local-router.lan" },
  };
  assert.equal(isAllowedManagerRequest(crossSite, PORT), false);
  assert.equal(isAllowedManagerRequest(crossSite, PORT, { enforceHostOrigin: false }), true);
  assert.equal(
    isAllowedManagerRequest(
      { ...crossSite, socket: { remoteAddress: "192.168.1.20" } },
      PORT,
      { enforceHostOrigin: false },
    ),
    false,
  );
});

test("generates a 12-character API key and accepts empty-key mode", () => {
  const key = generateApiKey();
  assert.match(key, /^[A-Za-z0-9_-]{12}$/);
  assert.notEqual(generateApiKey(), key);
  assert.equal(isAuthorizedApiRequest({ headers: {} }, ""), true);
  assert.equal(isAuthorizedApiRequest({ headers: {} }, key), false);
  assert.equal(isAuthorizedApiRequest({ headers: { authorization: `Bearer ${key}` } }, key), true);
  assert.equal(isAuthorizedApiRequest({ headers: { "x-api-key": key } }, key), true);
  assert.equal(isAuthorizedApiRequest({ headers: { authorization: "Bearer wrong-key-12" } }, key), false);
});
