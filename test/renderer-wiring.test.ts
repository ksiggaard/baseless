import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const root = join(import.meta.dirname, "..");
const appPath = join(root, "electron/renderer/app.js");
const featuresDir = join(root, "electron/renderer/features");
const appText = readFileSync(appPath, "utf8");
const appSf = ts.createSourceFile(appPath, appText, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const featureFiles = readdirSync(featuresDir).filter((f) => f.endsWith(".ts")).sort();

function walk(node: ts.Node, cb: (node: ts.Node) => void): void {
  cb(node);
  ts.forEachChild(node, (child) => walk(child, cb));
}

function bindingNames(name: ts.BindingName, out: string[] = []): string[] {
  if (ts.isIdentifier(name)) out.push(name.text);
  else for (const el of name.elements) {
    if (ts.isOmittedExpression(el)) continue;
    bindingNames(el.name, out);
  }
  return out;
}

function propertyNameText(name: ts.PropertyName | undefined): string | null {
  if (!name) return null;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  return null;
}

function objectKeys(obj: ts.ObjectLiteralExpression): string[] {
  return obj.properties.flatMap((p) => {
    if (ts.isShorthandPropertyAssignment(p)) return [p.name.text];
    if (ts.isPropertyAssignment(p)) return [propertyNameText(p.name)].filter(Boolean) as string[];
    if (ts.isMethodDeclaration(p)) return [propertyNameText(p.name)].filter(Boolean) as string[];
    if (ts.isSpreadAssignment(p)) return [];
    return [];
  });
}

type FactoryInfo = {
  file: string;
  name: string;
  contextKeys: string[];
  returnKeys: string[];
};

const factories = new Map<string, FactoryInfo>();
for (const file of featureFiles) {
  const path = join(featuresDir, file);
  const text = readFileSync(path, "utf8");
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  for (const stmt of sf.statements) {
    if (!ts.isFunctionDeclaration(stmt) || !stmt.name || !stmt.name.text.startsWith("create")) continue;
    const name = stmt.name.text;
    const contextKeys: string[] = [];
    const returnKeys: string[] = [];
    const collectCtx = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer != null && ts.isIdentifier(node.initializer) && node.initializer.text === "ctx") {
        for (const el of node.name.elements) {
          const key = propertyNameText(el.propertyName) ?? (ts.isIdentifier(el.name) ? el.name.text : null);
          if (key) contextKeys.push(key);
        }
      }
    };
    const collectReturns = (node: ts.Node) => {
      if (ts.isReturnStatement(node) && node.expression && ts.isObjectLiteralExpression(node.expression) && node.parent === stmt.body) {
        returnKeys.push(...objectKeys(node.expression));
      }
    };
    if (stmt.body) walk(stmt.body, (n) => { collectCtx(n); collectReturns(n); });
    factories.set(name, { file, name, contextKeys: [...new Set(contextKeys)], returnKeys: [...new Set(returnKeys)] });
  }
}

const appBindings = new Map<string, string>(); // variable name -> factory name
const appFeatureCalls: Array<{ factory: string; varName: string | null; keys: string[]; node: ts.ObjectLiteralExpression }> = [];
const topLevelVars = new Map<string, number>(); // name -> identifier start position
const declared = new Set<string>();
const globalNames = new Set([
  "window", "document", "navigator", "console", "setTimeout", "clearTimeout", "setInterval", "clearInterval",
  "requestAnimationFrame", "cancelAnimationFrame", "fetch", "URL", "Blob", "File", "FileReader", "Image", "Audio",
  "Element", "Node", "HTMLElement", "SVGElement", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "CustomEvent",
  "ResizeObserver", "IntersectionObserver", "MutationObserver", "AbortController", "FormData", "Headers", "Request", "Response",
  "Intl", "localStorage", "sessionStorage", "location", "history", "CSS", "DOMParser", "getComputedStyle", "matchMedia",
  "performance", "structuredClone", "crypto", "btoa", "atob", "queueMicrotask", "reportError", "HTMLInputElement",
  "HTMLTextAreaElement", "HTMLButtonElement", "HTMLCanvasElement", "HTMLSelectElement", "HTMLDivElement", "HTMLAnchorElement",
  "HTMLImageElement", "HTMLVideoElement", "HTMLAudioElement", "HTMLMediaElement", "AudioContext", "MediaRecorder", "WebSocket",
  "TextEncoder", "TextDecoder", "Promise", "Map", "Set", "WeakMap", "WeakSet", "Date", "Math", "JSON", "Object", "Array",
  "String", "Number", "Boolean", "Symbol", "BigInt", "RegExp", "Error", "TypeError", "Uint8Array", "Float32Array",
  "parseInt", "parseFloat", "isNaN", "isFinite", "encodeURIComponent", "decodeURIComponent", "undefined", "NaN", "Infinity",
  "globalThis", "alert", "confirm", "prompt", "print", "open", "close", "focus", "blur", "scrollTo", "scrollBy", "innerWidth",
  "innerHeight", "devicePixelRatio", "getSelection", "OffscreenCanvas", "Path2D", "DOMMatrix", "SVGPoint", "XMLSerializer",
  "function", "arguments", "this", "super", "eval", "NodeFilter", "cancelIdleCallback",
]);

function recordPattern(name: ts.BindingName): void {
  for (const n of bindingNames(name)) declared.add(n);
}

// Declarations anywhere in app.js (locals count as declared for the missing-identifier check).
walk(appSf, (node) => {
  if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
    if (node.name) declared.add(node.name.text);
  }
  if (ts.isVariableDeclaration(node)) recordPattern(node.name);
  if (ts.isParameter(node)) recordPattern(node.name);
  if (ts.isCatchClause(node) && node.variableDeclaration) recordPattern(node.variableDeclaration.name);
  if (ts.isImportClause(node) && node.name) declared.add(node.name.text);
  if (ts.isImportSpecifier(node) || ts.isNamespaceImport(node)) declared.add(node.name.text);

  // Top-level declarations and feature bindings.
  if (node.parent === appSf && ts.isVariableStatement(node)) {
    for (const decl of node.declarationList.declarations) {
      if (ts.isIdentifier(decl.name)) {
        topLevelVars.set(decl.name.text, decl.name.getStart(appSf));
        if (decl.initializer && ts.isCallExpression(decl.initializer) && ts.isIdentifier(decl.initializer.expression) && factories.has(decl.initializer.expression.text)) {
          appBindings.set(decl.name.text, decl.initializer.expression.text);
          const arg0 = decl.initializer.arguments[0];
          if (arg0 && ts.isObjectLiteralExpression(arg0)) {
            appFeatureCalls.push({ factory: decl.initializer.expression.text, varName: decl.name.text, keys: objectKeys(arg0), node: arg0 });
          }
        }
      } else if (ts.isObjectBindingPattern(decl.name) && decl.initializer && ts.isIdentifier(decl.initializer)) {
        const featureFactory = appBindings.get(decl.initializer.text);
        if (featureFactory) {
          const info = factories.get(featureFactory)!;
          const returned = new Set(info.returnKeys);
          for (const el of decl.name.elements) {
            const key = propertyNameText(el.propertyName) ?? (ts.isIdentifier(el.name) ? el.name.text : null);
            if (key) {
              const local = ts.isIdentifier(el.name) ? el.name.text : null;
              assert.ok(returned.has(key), `${decl.initializer.text} does not return "${key}" (destructured at app.js:${appSf.getLineAndCharacterOfPosition(decl.getStart(appSf)).line + 1})`);
              if (local) topLevelVars.set(local, el.name.getStart(appSf));
            }
          }
        }
      }
    }
  }
});

function featureVarPropertyAccesses(): Array<{ feature: string; prop: string; line: number }> {
  const out: Array<{ feature: string; prop: string; line: number }> = [];
  walk(appSf, (node) => {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      const factory = appBindings.get(node.expression.text);
      if (factory && node.parent !== appSf) {
        out.push({ feature: node.expression.text, prop: node.name.text, line: appSf.getLineAndCharacterOfPosition(node.getStart(appSf)).line + 1 });
      }
    }
  });
  return out;
}

test("feature factory contexts receive every injected dependency", () => {
  const failures: string[] = [];
  for (const call of appFeatureCalls) {
    const info = factories.get(call.factory)!;
    const passed = new Set(call.keys);
    for (const key of info.contextKeys) {
      if (!passed.has(key)) failures.push(`${call.varName ?? call.factory} (${call.factory}) missing ctx key "${key}"`);
    }
  }
  assert.deepEqual(failures, [], failures.join("\n"));
});

test("app destructuring and property access only use keys returned by feature factories", () => {
  const failures: string[] = [];
  for (const access of featureVarPropertyAccesses()) {
    const factory = appBindings.get(access.feature)!;
    const info = factories.get(factory)!;
    if (!info.returnKeys.includes(access.prop)) {
      failures.push(`${access.feature}.${access.prop} at app.js:${access.line} is not returned by ${factory}`);
    }
  }
  assert.deepEqual(failures, [], failures.join("\n"));
});

test("app.js has no undeclared renderer helper references", () => {
  const refs: string[] = [];
  const isDeclarationName = (node: ts.Identifier): boolean => {
    const p = node.parent;
    if (!p) return false;
    if ((ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isClassDeclaration(p)) && p.name === node) return true;
    if (ts.isVariableDeclaration(p) && p.name === node) return true;
    if (ts.isParameter(p) && p.name === node) return true;
    if (ts.isBindingElement(p) && (p.name === node || p.propertyName === node)) return true;
    if (ts.isImportClause(p) || ts.isImportSpecifier(p) || ts.isNamespaceImport(p)) return true;
    if (ts.isCatchClause(p) && p.variableDeclaration?.name === node) return true;
    return false;
  };
  const isPropertyName = (node: ts.Identifier): boolean => {
    const p = node.parent;
    if (!p) return false;
    if (ts.isPropertyAccessExpression(p) && p.name === node) return true;
    if (ts.isPropertyAssignment(p) && p.name === node) return true;
    if (ts.isMethodDeclaration(p) && p.name === node) return true;
    if (ts.isPropertySignature(p) && p.name === node) return true;
    if (ts.isMethodSignature(p) && p.name === node) return true;
    if (ts.isQualifiedName(p) && p.right === node) return true;
    if (ts.isJsxAttribute(p) && p.name === node) return true;
    return false;
  };
  walk(appSf, (node) => {
    if (!ts.isIdentifier(node)) return;
    if (isDeclarationName(node) || isPropertyName(node)) return;
    const text = node.text;
    if (declared.has(text) || globalNames.has(text)) return;
    // Object literal shorthand names are references; object keys already filtered above.
    const line = appSf.getLineAndCharacterOfPosition(node.getStart(appSf)).line + 1;
    refs.push(`${text} at app.js:${line}`);
  });
  assert.deepEqual([...new Set(refs)], [], [...new Set(refs)].join("\n"));
});

test("top-level feature bindings do not read later const/let bindings before initialization", () => {
  const failures: string[] = [];
  const visit = (node: ts.Node, ownerTopLevelVar: string | null): void => {
    if (ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isFunctionDeclaration(node) || ts.isClassExpression(node)) return; // deferred
    if (ts.isIdentifier(node) && ownerTopLevelVar) {
      const p = node.parent;
      const isPropName = p && (ts.isPropertyAccessExpression(p) && p.name === node || ts.isPropertyAssignment(p) && p.name === node);
      const isDeclName = p && (ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p) || ts.isImportSpecifier(p) || ts.isImportClause(p) || ts.isFunctionDeclaration(p));
      if (!isPropName && !isDeclName) {
        const declaredAt = topLevelVars.get(node.text);
        if (declaredAt != null && declaredAt > node.getStart(appSf)) {
          failures.push(`${ownerTopLevelVar} at app.js:${appSf.getLineAndCharacterOfPosition(node.getStart(appSf)).line + 1} reads "${node.text}" before its declaration (line ${appSf.getLineAndCharacterOfPosition(declaredAt).line + 1})`);
        }
      }
    }
    ts.forEachChild(node, (child) => visit(child, ownerTopLevelVar));
  };
  for (const stmt of appSf.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (!decl.initializer || !ts.isIdentifier(decl.name)) continue;
      visit(decl.initializer, decl.name.text);
    }
  }
  assert.deepEqual([...new Set(failures)], [], [...new Set(failures)].join("\n"));
});
