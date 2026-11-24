"use strict";

const { escapeRegExp, findMatchingBrace } = require("../../scripts/patches/lib/minified-js.js");

const ID = "[A-Za-z_$][\\w$]*";
const ROOT_KEY = "codexLinuxCuaPluginRoot";
const CONTEXT_KEY = "codexLinuxCuaContext";
const ROOT_PLACEHOLDER = "\u0000ROOT\u0000";
// rspack chunk modules: `exports.modules={123(e,t,r){...},456(e){...}}`.
const MODULE_HEADER = /(?:modules=\{|\},)\d+\([\w$]+(?:,[\w$]+){0,2}\)\{/g;

function drift(description) {
  return new Error(`Linux unified Computer Use contract drift: ${description}`);
}

function uniqueMatch(source, pattern, description) {
  const matches = [...source.matchAll(pattern)];
  if (matches.length !== 1) throw drift(description);
  return matches[0];
}

function requireUsages(source, name, expected) {
  // Include bare references as well as calls so an added alias/export fails
  // closed. Property accesses such as constants.Aa and private class members
  // such as #Aa are different bindings.
  // Current rspack modules also embed large serialized tables. Scan JavaScript
  // tokens so identifier-shaped data in strings, comments, and regexes does
  // not look like a consumer of a short minified binding.
  let uses = 0;
  let previousToken = null;
  for (let index = 0; index < source.length;) {
    const char = source[index];
    if (/\s/u.test(char)) { index += 1; continue; }
    if (char === "/" && source[index + 1] === "/") {
      index = source.indexOf("\n", index + 2);
      if (index < 0) break;
      continue;
    }
    if (char === "/" && source[index + 1] === "*") {
      index = source.indexOf("*/", index + 2);
      if (index < 0) break;
      index += 2;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      const quote = char;
      index += 1;
      while (index < source.length) {
        if (source[index] === "\\") index += 2;
        else if (source[index++] === quote) break;
      }
      previousToken = "literal";
      continue;
    }
    const regexPrefix = previousToken == null || /^(?:return|throw|case|delete|void|typeof|instanceof|in)$/u.test(previousToken) ||
      /^[([{,:;=!?&|+*%^~<>-]$/u.test(previousToken);
    if (char === "/" && regexPrefix) {
      let inClass = false;
      index += 1;
      while (index < source.length) {
        if (source[index] === "\\") index += 2;
        else if (source[index] === "[") { inClass = true; index += 1; }
        else if (source[index] === "]") { inClass = false; index += 1; }
        else if (source[index] === "/" && !inClass) { index += 1; break; }
        else index += 1;
      }
      while (/[a-z]/iu.test(source[index] ?? "")) index += 1;
      previousToken = "literal";
      continue;
    }
    if (/[A-Za-z_$]/u.test(char)) {
      const start = index++;
      while (/[\w$]/u.test(source[index] ?? "")) index += 1;
      const token = source.slice(start, index);
      let next = index;
      while (/\s/u.test(source[next] ?? "")) next += 1;
      const property = source[start - 1] === "." || source[start - 1] === "#" || source[next] === ":";
      if (token === name && !property) uses += 1;
      previousToken = token;
      continue;
    }
    previousToken = char;
    index += 1;
  }
  if (uses !== expected) throw drift(`unexpected ${name} consumers`);
}

// Minified names are module scoped. Restrict every relationship check to the
// rspack module that owns the selector; plain fixtures are one module.
function moduleBounds(source, index) {
  let start = 0;
  let end = source.length;
  for (const header of source.matchAll(MODULE_HEADER)) {
    if (header.index < index) {
      start = header.index;
    } else {
      end = header.index;
      break;
    }
  }
  return { start, end };
}

function rootGuard(name) {
  return `if(typeof ${name}!==\`string\`||${name}.length===0)throw Error(\`Linux Computer Use trusted plugin root is unavailable\`);`;
}

// Chunk files are CommonJS modules, so injected code uses Node's require
// instead of a module-local rspack path alias.
function pluginFile(root, file) {
  return `require("node:path").join(${root},"scripts","${file}")`;
}

function bannerExpression(root) {
  return `'await import("@oai/cua/tinyskyAlt");await(await import('+JSON.stringify(${pluginFile(root, "native-client.mjs")})+")).installLinuxComputerUse(cua);"`;
}

function rootPattern(source) {
  return escapeRegExp(source).replace(escapeRegExp(ROOT_PLACEHOLDER), `(?<pluginRoot>${ID})`);
}

function enclosingFunction(source, targetIndex) {
  const functions = /(?:async )?function [A-Za-z_$][\w$]*\([^)]*\)\{/gu;
  let owner = null;
  for (const candidate of source.matchAll(functions)) {
    if (candidate.index > targetIndex) break;
    const open = candidate.index + candidate[0].length - 1;
    const close = findMatchingBrace(source, open);
    if (close >= targetIndex) owner = { start: candidate.index, end: close + 1 };
  }
  return owner;
}

function freshBuilderRoot(source) {
  const identifiers = new Set(source.match(/[A-Za-z_$][\w$]*/g));
  const base = ROOT_KEY;
  let name = base;
  for (let suffix = 1; identifiers.has(name); suffix += 1) name = `${base}${suffix}`;
  return name;
}

function selectorPattern() {
  return /(?<native>[\w$]+)=(?<ready>[\w$]+)&&(?<features>[\w$]+)\.computerUse&&(?<legacy>[\w$]+)\.enabled&&\("win32"===(?<runtime>[\w$]+)\.platform\|\|"darwin"===\k<runtime>\.platform&&null!=\k<legacy>\.paths\.serviceAppPath\)(?<linux>\|\|\k<ready>&&"linux"===\k<runtime>\.platform&&\k<features>\.computerUse&&\k<legacy>\.enabled)?,(?<mode>[\w$]+)=(?<modeLinux>"linux"===\k<runtime>\.platform\?\k<native>:)?(?<modeValue>\k<features>\.computerUse&&\(!\k<features>\.browserUseTinysky\|\|"darwin"!==\k<runtime>\.platform\|\|\k<legacy>\.enabled\))(?=,)/g;
}

function applyUnifiedComputerUsePatch(chunk) {
  if (!chunk.includes("cuaReplSurfaces")) {
    // The rspack main process spans several chunks; only one owns CUA setup.
    console.warn("WARN: Could not find the unified Computer Use surface selector - skipping Linux unified Computer Use patch");
    return chunk;
  }
  // Match the current selector, including variable relationships. Both pristine
  // and patched forms must have exactly one owner; drift must abort the build.
  const ownersPattern = /[\w$]+=[\w$]+&&[\w$]+\.computerUse&&[\w$]+\.enabled&&\("win32"===[\w$]+\.platform\|\|"darwin"===[\w$]+\.platform&&null!=[\w$]+\.paths\.serviceAppPath/g;
  const chunkSelectors = [...chunk.matchAll(selectorPattern())];
  if (chunkSelectors.length !== 1 || [...chunk.matchAll(ownersPattern)].length !== 1 || !chunk.includes("cuaReplSurfaces:")) {
    throw drift("expected one native surface selector");
  }
  const bounds = moduleBounds(chunk, chunkSelectors[0].index);
  const source = chunk.slice(bounds.start, bounds.end);
  const patchedModule = applyUnifiedComputerUseModulePatch(source);
  return patchedModule === source ? chunk : chunk.slice(0, bounds.start) + patchedModule + chunk.slice(bounds.end);
}

function applyUnifiedComputerUseModulePatch(source) {
  const selector = uniqueMatch(source, selectorPattern(), "expected one native surface selector");
  const { native, ready, runtime, features, legacy, mode, modeValue, linux, modeLinux } = selector.groups;
  if (Boolean(linux) !== Boolean(modeLinux)) throw drift("partial native selector patch");

  // The current CUA builder is shared by plugin synchronization, executor
  // plugin copies, and resumed threads. Every caller must supply its own root.
  const builder = uniqueMatch(source, new RegExp(
    `function (?<name>${ID})\\(\\{browserBackends:${ID},deferTools:${ID},` +
    `confirmationPolicyConfig:${ID}="\\{\\}",omitCuaConfirmationPolicyBySku:${ID},` +
    `surfaces:(?<surfaces>${ID}),nodeRepl:(?<node>${ID}),sharedPlugin:${ID}=!1\\}` +
    `(?<rootParam>,(?<root>${ID}))?\\)\\{`, "g"), "expected one native config builder");
  const owner = enclosingFunction(source, builder.index);
  if (owner == null || owner.start !== builder.index) throw drift("expected native builder owner");
  const body = source.slice(owner.start, owner.end);
  requireUsages(body, "require", builder.groups.rootParam ? 2 : 0);
  const { surfaces, node } = builder.groups;
  const service = uniqueMatch(body, new RegExp(
    `${surfaces}\\.includes\\("computer"\\)&&\\((?<services>${ID})\\.sky=` +
    `(?<value>"@oai/sky/service"|${rootPattern(pluginFile(ROOT_PLACEHOLDER, "native-service.mjs"))})\\)`, "g"),
  "expected one trusted service selector");
  const env = uniqueMatch(body, new RegExp(
    `\\{(?<prefix>\\.\\.\\.${node}\\?\\.env,(?:[^{}]|\\{[^{}]*\\}){0,500}?)` +
    `CUA_REPL_ENABLED_SURFACES:${surfaces}\\.join\\(","\\),` +
    `(?<injected>CODEX_LINUX_CUA_HOST_SOCKET:process\\.env\\.CODEX_LINUX_CUA_HOST_SOCKET,` +
    `NODE_REPL_JS_BANNER:${rootPattern(bannerExpression(ROOT_PLACEHOLDER))},)?` +
    `(?<audio>\\.\\.\\.${node}\\?\\.env\\.SKY_ENABLE_AUDIO==="1"\\?\\{` +
    `SKY_ENABLE_AUDIO:${surfaces}\\.includes\\("computer"\\)\\?"1":"0",` +
    `[^{}]*\\}:\\{\\},)\\[(?<constants>${ID})\\.(?<constant>${ID})\\]:JSON\\.stringify\\(${escapeRegExp(service.groups.services)}\\)`,
    "g"), "expected one native environment");
  for (const key of ["NODE_REPL_JS_BANNER", "NODE_REPL_TRUSTED_SERVICES"]) {
    const fallback = new RegExp(`${key}:(${ID})\\.${key}\\?\\?`, "g");
    if ([...body.matchAll(fallback)].length !== 1 ||
        body.split(`${key}:`).length - 1 !== 1 + (key === "NODE_REPL_JS_BANNER" && env.groups.injected ? 1 : 0)) {
      throw drift("packaged environment no longer preserves the native bridge");
    }
  }
  const sync = uniqueMatch(source, new RegExp(
    `async function (?<name>${ID})\\((?<root>${ID}),(?<arg>${ID})(?<rootParam>,(?<trusted>${ID})=\\k<root>)?\\)\\{let ${ID}=${ID}\\(\\)\\.join\\(\\k<root>,"\\.mcp\\.json"\\)`, "g"),
  "expected one plugin synchronization writer");
  const syncOwner = enclosingFunction(source, sync.index);
  if (syncOwner == null || syncOwner.start !== sync.index) throw drift("expected synchronization writer owner");
  const syncBody = source.slice(syncOwner.start, syncOwner.end);
  const syncBuilder = uniqueMatch(syncBody, new RegExp(
    `Object\\.assign\\(${ID}\\.mcpServers\\.cua_repl,${escapeRegExp(builder.groups.name)}` +
    `\\(\\{\\.\\.\\.${escapeRegExp(sync.groups.arg)},sharedPlugin:!0\\}(?<root>,${escapeRegExp(sync.groups.trusted ?? sync.groups.root)})?\\)\\)`, "g"),
  "expected synchronization writer to call builder with plugin root");
  requireUsages(source, builder.groups.name, 3);
  requireUsages(source, sync.groups.name, 3); // declaration, installed plugin, copied executor plugin
  // The executor copies the plugin to a staging directory and then renames it.
  // Embed the final path, not the staging path which disappears on promotion.
  const executor = uniqueMatch(source, new RegExp(
    `(?<stage>${ID})=await \\(0,${ID}\\.mkdtemp\\)\\(${ID}\\(\\)\\.join\\(${ID},"\\.staging-"\\)\\);try\\{` +
    `await \\(0,${ID}\\.cp\\)\\(${ID}\\.path,\\k<stage>,\\{recursive:!0\\}\\),` +
    `await ${escapeRegExp(sync.groups.name)}\\(\\k<stage>,(?<config>${ID})(?<root>,(?<destination>${ID}))?\\);` +
    `try\\{await \\(0,${ID}\\.rename\\)\\(\\k<stage>,(?<final>${ID})\\)`, "g"),
  "expected executor plugin staging and promotion");
  if (executor.groups.root && executor.groups.destination !== executor.groups.final) throw drift("wrong executor plugin destination");

  const initialize = uniqueMatch(source, new RegExp(
    `(?<root>${ID})=\\(0,${ID}\\.${ID}\\)\\(\\{codexHome:(?<arg>${ID})\\.codexHome,` +
    `localVersion:(?<plugin>${ID})\\.plugin\\.localVersion,marketplaceName:\\k<plugin>\\.marketplace\\.name,` +
    `pluginName:\\k<plugin>\\.plugin\\.name\\}\\);return ` +
    `(?<publish>\\k<arg>\\.${CONTEXT_KEY}\\.${ROOT_KEY}=\\k<root>,)?` +
    `await ${escapeRegExp(sync.groups.name)}\\(\\k<root>,\\k<arg>\\),null!=\\k<arg>\\.nodeRepl&&` +
    `\\k<arg>\\.surfaces\\.length>0\\}\\(\\{\\.\\.\\.(?<launch>${ID}),codexHome:(?<home>${ID}),` +
    `marketplaceName:(?<market>${ID}),marketplaces:${ID}(?<context>,${CONTEXT_KEY}:(?<selection>${ID}))?\\}\\)`, "g"),
  "expected verified plugin root and synchronization");
  const installedCheck = new RegExp(
    `let ${escapeRegExp(initialize.groups.plugin)}=${ID}\\(\\{marketplaceName:${escapeRegExp(initialize.groups.arg)}\\.marketplaceName,` +
    `marketplaces:${escapeRegExp(initialize.groups.arg)}\\.marketplaces,pluginName:${ID}\\.${ID}\\}\\);` +
    `if\\(!${escapeRegExp(initialize.groups.plugin)}\\?\\.plugin\\.installed\\)return!1;let $`, "g");
  if (![...source.slice(Math.max(0, initialize.index - 400), initialize.index).matchAll(installedCheck)].length) {
    throw drift("expected installed plugin metadata before root resolution");
  }
  const initOwner = enclosingFunction(source, initialize.index);
  if (initOwner == null) throw drift("expected initialization owner");
  const initBody = source.slice(initOwner.start, initOwner.end);
  const cached = uniqueMatch(initBody, new RegExp(
    `\\{selection:(?<selection>${ID}),cuaReplEnabled:${ID},executorLaunch:${ID},confirmationPolicyConfig:${ID}\\}`, "g"),
  "expected cached selection and executor launch");
  const selection = cached.groups.selection;
  uniqueMatch(initBody, new RegExp(
    `\\{codexHome:${escapeRegExp(initialize.groups.home)},marketplaceName:${escapeRegExp(initialize.groups.market)},` +
    `runtimePaths:${ID},browserBackends:${ID},cuaReplSurfaces:${ID}\\}=${escapeRegExp(selection)}`, "g"),
  "expected synchronization to use cached selection");
  if (initialize.groups.context && initialize.groups.selection !== selection) throw drift("wrong cached root receiver");

  const resume = uniqueMatch(source, new RegExp(
    `(?<![\\w$.#])${escapeRegExp(builder.groups.name)}\\(\\{browserBackends:(?<selection>${ID})\\.browserBackends,` +
    `deferTools:\\k<selection>\\.desktopFeatureAvailability\\.deferCuaTools,` +
    `confirmationPolicyConfig:${ID}\\.confirmationPolicyConfig,` +
    `omitCuaConfirmationPolicyBySku:\\k<selection>\\.desktopFeatureAvailability\\.omitCuaConfirmationPolicyBySku,` +
    `surfaces:\\k<selection>\\.cuaReplSurfaces,nodeRepl:${ID}\\}` +
    `(?<root>,\\k<selection>\\.${ROOT_KEY})?\\)`, "g"), "expected one thread configuration builder call");
  const resumeOwner = enclosingFunction(source, resume.index);
  if (resumeOwner == null) throw drift("expected thread configuration owner");
  const resumeBody = source.slice(resumeOwner.start, resumeOwner.end);
  const resumeSelection = escapeRegExp(resume.groups.selection);
  uniqueMatch(resumeBody, new RegExp(
    `(?<cached>${ID})=${ID}\\.browserUseTinysky\\?${ID}:null,` +
    `${ID}=${ID}\\?await ${ID}\\.getAuthenticatedPrincipal\\(\\)\\.catch\\(\\(\\)=>null\\):null,` +
    `${resumeSelection}=\\k<cached>\\?\\.selection\\?\\?await ${ID}\\(`, "g"),
  "expected thread configuration to reuse cached selection");
  const reassignments = [...resumeBody.matchAll(new RegExp(`(?<![\\w$.#])${resumeSelection}=(?!=)`, "g"))];
  const copies = [...resumeBody.matchAll(new RegExp(`(?<![\\w$.#])${resumeSelection}=\\{\\.\\.\\.${resumeSelection},`, "g"))];
  if (reassignments.length !== 1 + copies.length) throw drift("thread configuration replaces cached selection");

  const servicePatched = service.groups.pluginRoot != null;
  const bannerPatched = env.groups.injected != null;
  const patched = Boolean(linux);
  if ([servicePatched, bannerPatched, Boolean(builder.groups.rootParam), Boolean(syncBuilder.groups.root),
    Boolean(initialize.groups.publish), Boolean(initialize.groups.context), Boolean(resume.groups.root),
    Boolean(sync.groups.rootParam), Boolean(executor.groups.root)].some(value => value !== patched)) {
    throw drift("partial trusted root propagation");
  }
  if (patched) {
    if (builder.groups.root !== service.groups.pluginRoot || builder.groups.root !== env.groups.pluginRoot ||
        !body.startsWith(builder[0] + rootGuard(builder.groups.root))) throw drift("changed trusted root relationship");
    return source;
  }
  const builderRoot = freshBuilderRoot(body);
  const syncRoot = freshBuilderRoot(syncBody);
  const edits = [
    { index: selector.index, length: selector[0].length, replacement:
      `${native}=${ready}&&${features}.computerUse&&${legacy}.enabled&&("win32"===${runtime}.platform||"darwin"===${runtime}.platform&&null!=${legacy}.paths.serviceAppPath)` +
      `||${ready}&&"linux"===${runtime}.platform&&${features}.computerUse&&${legacy}.enabled,` +
      `${mode}="linux"===${runtime}.platform?${native}:${modeValue}` },
    { index: owner.start + service.index, length: service[0].length, replacement:
      `${surfaces}.includes("computer")&&(${service.groups.services}.sky=${pluginFile(builderRoot, "native-service.mjs")})` },
    { index: owner.start + env.index, length: env[0].length, replacement:
      `{${env.groups.prefix}CUA_REPL_ENABLED_SURFACES:${surfaces}.join(","),` +
      `CODEX_LINUX_CUA_HOST_SOCKET:process.env.CODEX_LINUX_CUA_HOST_SOCKET,` +
      `NODE_REPL_JS_BANNER:${bannerExpression(builderRoot)},${env.groups.audio}` +
      `[${env.groups.constants}.${env.groups.constant}]:JSON.stringify(${service.groups.services})` },
    { index: builder.index + builder[0].length - 2, length: 1, replacement: `,${builderRoot})` },
    { index: builder.index + builder[0].length, length: 0, replacement: rootGuard(builderRoot) },
    { index: sync.index + sync[0].indexOf("){"), length: 0, replacement: `,${syncRoot}=${sync.groups.root}` },
    { index: syncOwner.start + syncBuilder.index, length: syncBuilder[0].length,
      replacement: syncBuilder[0].slice(0, -2) + `,${syncRoot}` + syncBuilder[0].slice(-2) },
    { index: executor.index, length: executor[0].length, replacement: executor[0].replace(
      `${sync.groups.name}(${executor.groups.stage},${executor.groups.config})`,
      `${sync.groups.name}(${executor.groups.stage},${executor.groups.config},${executor.groups.final})`) },
    { index: initialize.index, length: initialize[0].length, replacement: initialize[0]
      .replace(`;return await `, `;return ${initialize.groups.arg}.${CONTEXT_KEY}.${ROOT_KEY}=${initialize.groups.root},await `)
      .replace(/\}\)$/, `,${CONTEXT_KEY}:${selection}})`) },
    { index: resume.index, length: resume[0].length,
      replacement: resume[0].slice(0, -1) + `,${resume.groups.selection}.${ROOT_KEY})` },
  ];
  let output = source;
  for (const edit of edits.sort((a, b) => b.index - a.index)) {
    output = output.slice(0, edit.index) + edit.replacement + output.slice(edit.index + edit.length);
  }
  return output;
}

module.exports = { applyUnifiedComputerUsePatch };
