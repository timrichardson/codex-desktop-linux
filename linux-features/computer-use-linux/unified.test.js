"use strict";
const assert = require("node:assert/strict");
const vm = require("node:vm");
const path = require("node:path");
const test = require("node:test");
const { applyUnifiedComputerUsePatch: patch } = require("./unified.js");

// The current upstream flow: the installed plugin is synchronized with a
// verified root, executor copies are written in a staging directory and
// renamed, and per-thread configuration reads the cached selection.
const fixture = [
  'function select(f,l,t,u){let p=f&&t.computerUse&&u.enabled&&("win32"===l.platform||"darwin"===l.platform&&null!=u.paths.serviceAppPath),m=t.computerUse&&(!t.browserUseTinysky||"darwin"!==l.platform||u.enabled),h=[];return f&&t.browser&&h.push("browser"),p&&h.push("computer"),{computerUse:m,cuaReplSurfaces:h}}',
  'async function write(e,t){let r=paths().join(e,".mcp.json"),n=await read(r),i=JSON.parse(n);Object.assign(i.mcpServers.cua_repl,build({...t,sharedPlugin:!0}));return save(r,i)}',
  'function build({browserBackends:b,deferTools:d,confirmationPolicyConfig:c="{}",omitCuaConfirmationPolicyBySku:o,surfaces:s,nodeRepl:n,sharedPlugin:a=!1}){let l={};s.includes("browser")&&(l.browser="@oai/browser-desktop/service"),s.includes("computer")&&(l.sky="@oai/sky/service");let env={...n?.env,CUA_REPL_CONFIRMATION_POLICY_CONFIG:c,CUA_REPL_ENABLED_SURFACES:s.join(","),...n?.env.SKY_ENABLE_AUDIO==="1"?{SKY_ENABLE_AUDIO:s.includes("computer")?"1":"0",NODE_REPL_ENABLE_AUDIO:s.includes("computer")?n.env.NODE_REPL_ENABLE_AUDIO:"0"}:{},[constants.Il]:JSON.stringify(l)};return{env:function({env:e}){let t={};return t.sky="@oai/sky/service",{...e,NODE_REPL_TRUSTED_SERVICES:e.NODE_REPL_TRUSTED_SERVICES??JSON.stringify(t),NODE_REPL_JS_BANNER:e.NODE_REPL_JS_BANNER??"upstream"}}({env:env}),shared:a}}',
  'async function initialize(e){let f=await selectForInit(e),{codexHome:w,marketplaceName:y,runtimePaths:b,browserBackends:v,cuaReplSurfaces:S}=f,g=e.marketplaces,I="{}",C=!1,x=null,p=f.desktopFeatureAvailability,m=!1;let node=e.node,t={browserBackends:v,deferTools:p.deferCuaTools,confirmationPolicyConfig:I,omitCuaConfirmationPolicyBySku:p.omitCuaConfirmationPolicyBySku,surfaces:S,nodeRepl:m?void 0:node};x=(C=await async function(e){let t=lookup({marketplaceName:e.marketplaceName,marketplaces:e.marketplaces,pluginName:constants.plugin});if(!t?.plugin.installed)return!1;let r=(0,constants.Kt)({codexHome:e.codexHome,localVersion:t.plugin.localVersion,marketplaceName:t.marketplace.name,pluginName:t.plugin.name});return await write(r,e),null!=e.nodeRepl&&e.surfaces.length>0}({...t,codexHome:w,marketplaceName:y,marketplaces:g}))?structuredClone(t):null;return {selection:f,cuaReplEnabled:C,executorLaunch:x,confirmationPolicyConfig:I}}',
  'async function executor(e,n,source){let o=paths().join(e,"final"),l=await (0,io.mkdtemp)(paths().join(e,".staging-"));try{await (0,io.cp)(source.path,l,{recursive:!0}),await write(l,n);try{await (0,io.rename)(l,o)}finally{}}finally{}}',
  'async function threadConfig(e){let connection=e.connection,local=null!=connection,cached=e.cached,features=e.features,posture=features.browserUseTinysky?cached:null,principal=local?await connection.getAuthenticatedPrincipal().catch(()=>null):null,selection=posture?.selection??await selectForThread(e);selection={...selection,browserServicePluginVersion:null};let node=e.nodeRepl??selection.nodeRepl;return posture?.cuaReplEnabled?build({browserBackends:selection.browserBackends,deferTools:selection.desktopFeatureAvailability.deferCuaTools,confirmationPolicyConfig:posture.confirmationPolicyConfig,omitCuaConfirmationPolicyBySku:selection.desktopFeatureAvailability.omitCuaConfirmationPolicyBySku,surfaces:selection.cuaReplSurfaces,nodeRepl:node}):{enabled:!1}}',
].join("");

function setup(source = patch(fixture)) {
  const writes = [];
  const globals = {
    require: name => { assert.equal(name, "node:path"); return path; },
    process: { env: { CODEX_LINUX_CUA_HOST_SOCKET: "/runtime/cua.sock" } },
    paths: () => path,
    constants: { Il: "NODE_REPL_TRUSTED_SERVICES", Kt: m => path.join(m.codexHome, "verified") },
    read: async () => '{"mcpServers":{"cua_repl":{}}}',
    save: async (file, data) => writes.push({ file, data }),
    lookup: () => ({ plugin: { installed: true, localVersion: "1", name: "cua" }, marketplace: { name: "bundled" } }),
    selectForInit: async e => e.selection,
    selectForThread: () => { throw Error("unexpected uncached selection"); },
    io: { mkdtemp: async () => "/executor/.staging-123", cp: async () => {}, rename: async () => {} },
    structuredClone,
  };
  const fns = vm.runInNewContext(`${source};({select,initialize,executor,threadConfig})`, globals);
  return { ...fns, writes };
}
function selection(home, surfaces = ["browser", "computer"]) {
  return { codexHome: home, marketplaceName: "bundled", runtimePaths: {}, browserBackends: ["iab"],
    cuaReplSurfaces: surfaces, desktopFeatureAvailability: { deferCuaTools: false }, nodeRepl: { env: {} } };
}
function verifyEnv(env, root, hasComputer = true) {
  assert.equal(env.CODEX_LINUX_CUA_HOST_SOCKET, "/runtime/cua.sock");
  assert.equal(JSON.parse(env.NODE_REPL_TRUSTED_SERVICES).sky, hasComputer ? `${root}/scripts/native-service.mjs` : undefined);
  assert.equal(env.NODE_REPL_JS_BANNER,
    `await import("@oai/cua/tinyskyAlt");await(await import("${root}/scripts/native-client.mjs")).installLinuxComputerUse(cua);`);
}
test("current selectors retain platform and user gates", () => {
  const { select } = setup();
  const surfaces = (platform, ready = true, enabled = true) => Array.from(select(ready, { platform },
    { computerUse: true, browser: true }, { enabled, paths: { serviceAppPath: enabled ? "/service" : null } }).cuaReplSurfaces);
  assert.deepEqual(surfaces("linux"), ["browser", "computer"]);
  assert.deepEqual(surfaces("linux", true, false), ["browser"]);
  assert.deepEqual(surfaces("linux", false), []);
  assert.deepEqual(surfaces("darwin", true, false), ["browser"]);
  assert.deepEqual(surfaces("win32"), ["browser", "computer"]);
});
test("installed roots stay per connection for synchronized and resumed chats", async () => {
  const { initialize, threadConfig, writes } = setup();
  const caches = [];
  for (const home of ["/first", "/second"]) {
    const current = selection(home);
    caches.push(await initialize({ selection: current, node: current.nodeRepl, marketplaces: [] }));
    verifyEnv(writes.at(-1).data.mcpServers.cua_repl.env, `${home}/verified`);
  }
  for (const cached of caches.reverse()) {
    const result = await threadConfig({ cached, features: { browserUseTinysky: true } });
    verifyEnv(result.env, `${cached.selection.codexHome}/verified`);
  }
  delete caches[0].selection.codexLinuxCuaPluginRoot;
  await assert.rejects(threadConfig({ cached: caches[0], features: { browserUseTinysky: true } }), /trusted plugin root is unavailable/);
});
test("executor plugin embeds the promoted path instead of its deleted staging directory", async () => {
  const { initialize, executor, writes } = setup();
  const current = selection("/first");
  const cached = await initialize({ selection: current, node: current.nodeRepl, marketplaces: [] });
  await executor("/executor", cached.executorLaunch, { path: "/bundled" });
  assert.equal(writes.at(-1).file, "/executor/.staging-123/.mcp.json");
  verifyEnv(writes.at(-1).data.mcpServers.cua_repl.env, "/executor/final");
});
test("browser-only configuration retains its root and does not enable native service", async () => {
  const { initialize, threadConfig } = setup();
  const current = selection("/one", ["browser"]);
  const cached = await initialize({ selection: current, node: current.nodeRepl, marketplaces: [] });
  verifyEnv((await threadConfig({ cached, features: { browserUseTinysky: true } })).env, "/one/verified", false);
});
test("patch is idempotent and rejects ambiguous, partial or altered contracts", () => {
  const patched = patch(fixture);
  assert.equal(patch(patched), patched);
  assert.doesNotThrow(() => new vm.Script(patched));
  const cases = [
    fixture + fixture,
    fixture.replace("null!=u.paths.serviceAppPath", "u.paths.serviceAppPath"),
    fixture.replace("if(!t?.plugin.installed)return!1;", ""),
    fixture.replace('NODE_REPL_JS_BANNER:e.NODE_REPL_JS_BANNER??', 'NODE_REPL_JS_BANNER:'),
    fixture.replace('selection=posture?.selection', 'selection=other?.selection'),
    fixture.replace('selection={...selection,', 'selection={'),
    fixture.replace('await (0,io.rename)(l,o)', 'await (0,io.rename)(other,o)'),
    fixture + 'build(extra)',
    fixture + 'write(extra)',
    patched.replace('codexLinuxCuaContext:f', 'codexLinuxCuaContext:other'),
    patched.replace('write(l,n,o)', 'write(l,n,l)'),
    patched.replace(',selection.codexLinuxCuaPluginRoot)', ')'),
  ];
  for (const changed of cases) {
    assert.notEqual(changed, fixture);
    assert.throws(() => patch(changed), /unified.*contract/i);
  }
});
test("only the rspack module owning the contract is modified", () => {
  const chunk = `exports.ids=[916],exports.modules={61071(e,t,r){"use strict";${fixture}},82751(e,t,r){let build=1,write=2}};`;
  const result = patch(chunk);
  assert.ok(result.endsWith('},82751(e,t,r){let build=1,write=2}};'));
  assert.equal(patch(result), result);
  assert.doesNotThrow(() => new vm.Script(result));
});

test("injected bindings avoid collisions and reject a shadowed require", () => {
  const changed = fixture.replace('let l={};s.includes',
    'let codexLinuxCuaPluginRoot=1;let l={};s.includes')
    .replace('Object.assign(i.mcpServers.cua_repl',
      'let codexLinuxCuaPluginRoot=1;Object.assign(i.mcpServers.cua_repl');
  const patched = patch(changed);
  assert.match(patched, /sharedPlugin:a=!1\},codexLinuxCuaPluginRoot1\)/);
  assert.match(patched, /async function write\(e,t,codexLinuxCuaPluginRoot1=e\)/);
  assert.doesNotThrow(() => new vm.Script(patched));
  assert.equal(patch(patched), patched);
  assert.throws(() => patch(fixture.replace('let l={};s.includes', 'let require=1,l={};s.includes')),
    /unexpected require consumers/);
});
