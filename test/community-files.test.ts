import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const exists = (rel: string) => existsSync(new URL(`../${rel}`, import.meta.url));

test("project is Apache-2.0 licensed with attribution and name protection", () => {
  for (const file of ["LICENSE", "NOTICE", "TRADEMARK.md"]) assert.ok(exists(file), `${file} exists`);
  const license = read("LICENSE");
  assert.match(license, /Apache License/);
  assert.match(license, /Version 2\.0, January 2004/);
  assert.match(license, /TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/);
  assert.match(license, /END OF TERMS AND CONDITIONS/);
  assert.ok(license.length > 10000, "full Apache-2.0 licence text is included");
  const notice = read("NOTICE");
  assert.match(notice, /Baseless/);
  assert.match(notice, /Kasper Siggaard/);
  assert.match(notice, /Copyright/i);
  assert.match(notice, /Apache License 2\.0/i);
  assert.match(notice, /TRADEMARK\.md/);
  const mark = read("TRADEMARK.md");
  assert.match(mark, /Baseless/);
  assert.match(mark, /Kasper Siggaard/);
  assert.match(mark, /fork/i);
  assert.match(mark, /confus/i);
  assert.match(mark, /endors/i);
  assert.match(mark, /affiliat/i);
  assert.match(mark, /official/i);
  assert.match(mark, /Section 6|trademark/i);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.license, "Apache-2.0");
  for (const file of ["LICENSE", "NOTICE", "CREDITS.md", "TRADEMARK.md"]) {
    assert.ok(pkg.build.files.includes(file), `packaged app includes ${file}`);
  }
  const lock = JSON.parse(read("package-lock.json"));
  assert.equal(lock.packages[""].license, "Apache-2.0");
  const credits = read("CREDITS.md");
  assert.match(credits, /LICENSE/);
  assert.match(credits, /NOTICE/);
  assert.match(credits, /Apache License 2\.0|Apache-2\.0/);
});

test("GitHub community health documents exist and link together", () => {
  const readme = read("README.md");
  for (const doc of ["LICENSE", "NOTICE", "TRADEMARK.md", "CREDITS.md", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "SECURITY.md", "ACCESSIBILITY.md", "DEVELOPMENT.md", "docs/how-we-work.md"]) {
    assert.ok(readme.includes(doc) || (readme.includes(doc.replace(".md", ""))), `README links ${doc}`);
  }
  const coc = read("CODE_OF_CONDUCT.md");
  assert.match(coc, /Code of Conduct/i);
  assert.match(coc, /best-effort/i);
  assert.match(coc, /no guarantee|not guaranteed/i);
  assert.match(coc, /maintainer/i);
  assert.match(coc, /moderat/i);
  assert.match(coc, /kasper\.siggaard@gmail\.com/);
  const contributing = read("CONTRIBUTING.md");
  for (const token of ["docs/how-we-work.md", "TDD", "test:ts", "typecheck", "ADR", "docs/guide", "Apache License 2.0", "SECURITY.md", "CODE_OF_CONDUCT.md", "issue", "pull request", "no guarantee", "best-effort"]) {
    assert.match(contributing, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), `CONTRIBUTING covers ${token}`);
  }
  const security = read("SECURITY.md");
  assert.match(security, /Supported versions/i);
  assert.match(security, /Report a vulnerability|security advisor/i);
  assert.match(security, /kasper\.siggaard@gmail\.com/);
  assert.match(security, /public issue/i);
  assert.match(security, /scope/i);
  assert.match(security, /no guarantee|not guaranteed/i);
  const accessibility = read("ACCESSIBILITY.md");
  assert.match(accessibility, /Accessibility/i);
  assert.match(accessibility, /keyboard/i);
  assert.match(accessibility, /WCAG/i);
  assert.match(accessibility, /known limitations|limitations/i);
  assert.match(accessibility, /report/i);
  assert.match(accessibility, /no guarantee|not guaranteed/i);
  const development = read("DEVELOPMENT.md");
  assert.match(development, /CONTRIBUTING\.md/);
  assert.match(development, /LICENSE/);
});

test("GitHub issue and pull request templates are present", () => {
  const config = read(".github/ISSUE_TEMPLATE/config.yml");
  assert.match(config, /blank_issues_enabled/);
  assert.match(config, /contact_links/);
  assert.match(config, /github\.com\/ksiggaard\/baseless\/security\/advisories\/new/);
  const bug = read(".github/ISSUE_TEMPLATE/bug_report.yml");
  for (const token of ["name:", "description:", "body:", "Baseless version", "Operating system", "steps", "expected", "actual", "labels:"]) {
    assert.match(bug, new RegExp(token, "i"), `bug template covers ${token}`);
  }
  assert.match(bug, /private|redact|secret|sensitive/i, "bug template warns about private data");
  const feature = read(".github/ISSUE_TEMPLATE/feature_request.yml");
  for (const token of ["name:", "description:", "body:", "problem", "proposed", "alternatives"]) {
    assert.match(feature, new RegExp(token, "i"), `feature template covers ${token}`);
  }
  const pr = read(".github/pull_request_template.md");
  for (const token of ["Summary", "test:ts", "typecheck", "cargo test", "docs/guide", "ADR", "secrets", "screenshots"]) {
    assert.match(pr, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), `PR template covers ${token}`);
  }
});

test("licence and community decision is recorded in an ADR", () => {
  assert.ok(exists("docs/adr/0097-license-and-community-health.md"));
  const adr = read("docs/adr/0097-license-and-community-health.md");
  assert.match(adr, /Apache License 2\.0/);
  assert.match(adr, /trademark|name/i);
  assert.match(adr, /CONTRIBUTING|CODE_OF_CONDUCT|SECURITY/);
  assert.match(adr, /no (?:support|response|maintenance)|best-effort|not guaranteed/i);
  const index = read("docs/adr/README.md");
  assert.match(index, /0097-license-and-community-health\.md/);
});
