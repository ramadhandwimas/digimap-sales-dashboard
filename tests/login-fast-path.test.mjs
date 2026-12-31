import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);

const motivationMod = { exports: {} };
new Function("module", "exports", ts.transpileModule(
  fs.readFileSync(new URL("../lib/m238-daily-motivation.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText)(motivationMod, motivationMod.exports);
const code = ts.transpileModule(
  fs.readFileSync(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;

test("successful login returns before activity history is appended", async () => {
  const deferred = [], writes = [], mod = { exports: {} };
  class Response {
    constructor(body, init = {}) {
      this.body = body;
      this.status = init.status || 200;
      this.setCookies = [];
      this.cookies = { set: (...args) => { this.cookie = args; this.setCookies.push(args); } };
    }
    static json(body, init) { return new Response(body, init); }
  }
  const mocks = {
    "next/cache": { unstable_cache: (fn) => fn },
    "next/server": {
      after: (task) => deferred.push(task),
      NextResponse: Response,
    },
    "@/lib/m238-daily-motivation": motivationMod.exports,
    "@/lib/google-sheets": {
      getSheetRangesFresh: async () => [[
        ["M238", "12345", "Test Staff", "Sales Assistant"],
      ], []],
      appendSheetValues: async (...args) => { writes.push(args); },
    },
    "@/lib/auth-session": {
      createSessionToken: () => "signed-session",
      SESSION_COOKIE: "session",
      sessionCookieOptions: { httpOnly: true },
    },
  };
  new Function("require", "module", "exports", code)(id => mocks[id] || require(id), mod, mod.exports);
  const old = {
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY,
    password: process.env.DASHBOARD_LOGIN_PASSWORD,
  };
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "fixture";
  process.env.GOOGLE_PRIVATE_KEY = "fixture";
  process.env.DASHBOARD_LOGIN_PASSWORD = "secret";
  try {
    const result = await mod.exports.POST({
      headers: new Headers({ "user-agent": "test" }),
      json: async () => ({ nik: "12345", password: "secret" }),
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
    assert.equal(result.body.name, "Test Staff");
    assert.equal(result.body.role, "Sales Assistant");
    assert.ok(result.body.motivation.text);
    assert.equal(result.cookie[0], "session");
    assert.equal(writes.length, 0);
    assert.equal(deferred.length, 1);
    await deferred[0]();
    assert.equal(writes.length, 1);
    assert.equal(writes[0][5], "RAW");
    const previous = result.setCookies.find(c=>c[0]===motivationMod.exports.LOGIN_MOTIVATION_COOKIE);
    assert.ok(previous);assert.match(previous[1],/^\d+$/);assert.equal(previous[2].path,"/api/auth/login");assert.ok(previous[2].httpOnly);
    const next=await mod.exports.POST({headers:new Headers(),cookies:{get:(name)=>name===previous[0]?{value:previous[1]}:undefined},json:async()=>({nik:"12345",password:"secret"})});
    assert.equal(next.status,200);assert.notEqual(next.body.motivation.text,result.body.motivation.text);
    assert.equal(next.cookie[0],"session");assert.equal(writes.length,1);assert.equal(deferred.length,2);
    const failed=await mod.exports.POST({headers:new Headers(),cookies:{get:()=>({value:previous[1]})},json:async()=>({nik:"12345",password:"wrong"})});
    assert.equal(failed.status,401);assert.equal(failed.setCookies.length,0);assert.equal(deferred.length,2);
  } finally {
    for (const [key, value] of Object.entries(old)) {
      const env = key === "email" ? "GOOGLE_SERVICE_ACCOUNT_EMAIL" : key === "key" ? "GOOGLE_PRIVATE_KEY" : "DASHBOARD_LOGIN_PASSWORD";
      if (value === undefined) delete process.env[env]; else process.env[env] = value;
    }
  }
});

test("login warmup loads the cached staff list without exposing it", async () => {
  let reads = 0;
  const mod = { exports: {} };
  class Response {
    constructor(body, init = {}) {
      this.body = body;
      this.status = init.status || 200;
    }
    static json(body, init) { return new Response(body, init); }
  }
  const mocks = {
    "next/cache": { unstable_cache: (fn) => fn },
    "next/server": { after: () => {}, NextResponse: Response },
    "@/lib/m238-daily-motivation": motivationMod.exports,
    "@/lib/google-sheets": {
      getSheetRangesFresh: async () => {
        reads += 1;
        return [[["M238", "12345", "Test Staff", "Sales Assistant"]], []];
      },
      appendSheetValues: async () => {},
    },
    "@/lib/auth-session": {
      createSessionToken: () => "signed-session",
      SESSION_COOKIE: "session",
      sessionCookieOptions: { httpOnly: true },
    },
  };
  new Function("require", "module", "exports", code)(id => mocks[id] || require(id), mod, mod.exports);
  const old = {
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY,
  };
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "fixture";
  process.env.GOOGLE_PRIVATE_KEY = "fixture";
  try {
    const result = await mod.exports.GET();
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { ok: true });
    assert.equal(reads, 1);
    assert.equal("rows" in result.body, false);
  } finally {
    if (old.email === undefined) delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    else process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = old.email;
    if (old.key === undefined) delete process.env.GOOGLE_PRIVATE_KEY;
    else process.env.GOOGLE_PRIVATE_KEY = old.key;
  }
});

test("login page retains the immediate fallback and offers a skippable greeting", () => {
  const source = fs.readFileSync(new URL("../app/login/login-experience.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /elapsed\s*<\s*1450/);
  assert.match(source, /fetch\("\/api\/auth\/login"/);
  assert.match(source, /window\.setTimeout\(goToDashboard,120\)/);
  assert.match(source, /Lanjut sekarang/);
  assert.match(source, /window\.setTimeout\(goToDashboard,2400\)/);
});

test("Google service account token exchange uses the supported grant once", () => {
  const source = fs.readFileSync(new URL("../lib/google-sheets.ts", import.meta.url), "utf8");
  assert.match(source, /urn:ietf:params:oauth:grant-type:jwt-bearer/);
  assert.doesNotMatch(source, /urn:ietf:params:oauth2:token-exchange/);
});
