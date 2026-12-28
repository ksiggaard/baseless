# Security policy

## Supported versions

Baseless is a personal, pre-1.0 project provided "as is", without a warranty
or maintenance commitment. No version is guaranteed security maintenance,
backports or fixes. If a fix is made, it is released on a best-effort basis
and will normally land in the latest release (currently the `0.2.x` series):
[latest release](https://github.com/ksiggaard/baseless/releases/latest).
Older releases are not supported with security backports. If you are testing
the source tree, please check whether the issue also affects the latest
release before reporting it.

## Report a vulnerability

Please report security vulnerabilities **privately**. Do **not** open a public issue,
GitHub discussion or pull request containing exploit details or sensitive
data.

**Preferred:** use GitHub private vulnerability reporting on the repository's
**Security** tab — **Report a vulnerability** —
<https://github.com/ksiggaard/baseless/security/advisories/new>.

**If that is unavailable:** email
[Kasper Siggaard](mailto:kasper.siggaard@gmail.com) with `Baseless security`
in the subject.

Please include what you can of:

- affected Baseless version, operating system and install method (release
  download, built from source, or development build);
- a description of the vulnerability and its impact;
- steps to reproduce or a minimal proof of concept;
- any suggested fix or mitigation;
- how you would like to be credited, if at all.

Please keep reports minimal and do not access, modify or publish other
people's data. Do not include your own API keys or real private workspace
content; use a throwaway workspace or redact sensitive information.

This is a personal, volunteer project with no support contract, bug bounty,
response-time target or guaranteed turnaround. Reports are handled on a
best-effort basis when time permits: there is **no guarantee** of
acknowledgement, investigation, fix, credit, confidentiality or coordinated
disclosure. If you do not receive a reply, assume the report may not have been
reviewed. Please do not publish exploit details while a fix is still
potentially possible; if a fix is never made, use your own judgement about
responsible disclosure.

## Scope

**In scope** includes security issues in this repository's code and design,
for example:

- the Electron main process, preload bridge and renderer (IPC boundaries,
  navigation/external links, file access, update handling, permission
  boundaries);
- the Rust core: NDJSON protocol, workspace parsing, op-log/segment handling,
  assets and paths, compaction, snapshot/migrations, query handling and
  search indexing;
- workspace and attachment file handling, import/export, Git integration and
  the local read-only MCP server;
- privacy and access boundaries: private items, locked pages/databases,
  read-only workspaces, AI/MCP redaction, and exclusion of secrets from
  workspace/Git files;
- optional AI and web features: provider key storage, prompt/context handling,
  untrusted web content handling, and local chat storage.

**Out of scope** includes vulnerabilities in third-party libraries or
services (report those upstream, and let us know if Baseless is affected),
issues in the operating system or Electron itself, social engineering,
physical access, and data in workspaces you deliberately share or publish.
Baseless is local-first and has no hosted service or account system; if you
enable optional AI, Git hosting, maps or web features, data goes to the
provider or service you configured under its terms.

## A note on safe research

Please test only against workspaces and computers you own or are authorised to
test, avoid degrading availability or accessing other users' data, and give us
a reasonable opportunity to fix the issue before sharing details. Good-faith
security research and responsible disclosure are welcome.
