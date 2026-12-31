# Credits & attribution

Baseless itself is licensed under the [Apache License 2.0](LICENSE) (see also
[NOTICE](NOTICE) and [TRADEMARK.md](TRADEMARK.md)). The third-party libraries
and services below remain under their own licences.

Baseless is only possible because of the open-source software and public services
it builds on. Thank you to every maintainer and contributor.

The list below is also shown in the app: **Settings → About → Credits**.
Keep this file and `electron/renderer/credits-data.js` in sync.

## Libraries

| Library | Version | Licence | Copyright | Used for |
| --- | --- | --- | --- | --- |
| [highlight.js](https://github.com/highlightjs/highlight.js) | 11.13.0 | BSD-3-Clause | Copyright © 2006, Ivan Sagalaev | Syntax highlighting in code blocks |
| [KaTeX](https://katex.org/) | 0.19.4 | MIT | Copyright © 2013-2020 Khan Academy and other contributors | LaTeX math rendering for math blocks (bundled locally, MathML output) |
| [Tabler Icons](https://tabler.io/icons) | 3.62.0 | MIT | Copyright © 2020-2026 Paweł Kuna | Monochrome icon font (`@tabler/icons-webfont`) used across the interface |
| [emojilib](https://github.com/muan/emojilib) | 4.0.3 | MIT | Copyright © 2014 Mu-An Chiou | Emoji search keywords and data |
| [mermaid](https://github.com/mermaid-js/mermaid) | 13.0.0 | MIT | Copyright © 2014 - 2026 Knut Sveidqvist | Diagram rendering for Mermaid code blocks (bundled locally) |
| [xlsx](https://github.com/SheetJS/sheetjs) | 0.18.5 | Apache-2.0 | Copyright © SheetJS LLC and contributors | Excel (`.xlsx`) and OpenDocument (`.ods`) spreadsheet import/export |
| [Architects Daughter](https://fonts.google.com/specimen/Architects+Daughter) | v20 (latin + latin-ext woff2) | SIL OFL 1.1 | Copyright (c) 2010, Kimberly Geswein (kimberlygeswein.com) | Hand-drawn drawing text font (embedded; license: `electron/assets/fonts/ArchitectsDaughter-OFL.txt`) and inlined into exported SVGs |
| [lz-string](https://github.com/pieroxy/lz-string) | 1.4.5 (adapted) | WTFPL-2.0 | Copyright © 2013 Pieroxy | Compact compressed drawing-block payloads |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | 2.0.4 | MIT | Copyright © Kazuhiko Arase | QR codes for quiz room join links |
| [rusqlite](https://github.com/rusqlite/rusqlite) | 0.44.0 | MIT | The rusqlite developers | SQLite bindings for Rust (SQLite itself is public domain) |
| [regex](https://github.com/rust-lang/regex) | 1.13.2 | MIT OR Apache-2.0 | The Rust Project Developers | Regular expressions in core (frontmatter, templates, search and formulas) |
| [yaml-rust2](https://github.com/Ethiraric/yaml-rust2) | 0.13.2 | MIT OR Apache-2.0 | Ethiraric and contributors | YAML frontmatter parser |
| [serde / serde_json](https://github.com/serde-rs/serde) | 1.0 | MIT OR Apache-2.0 | Serde developers | Protocol and data serialization |
| [sha2](https://github.com/RustCrypto/hashes) | 0.10 | MIT OR Apache-2.0 | RustCrypto Developers | Content addressing and log checksums |
| [base64](https://github.com/marshallpierce/rust-base64) | 0.23 | MIT OR Apache-2.0 | Alice Ryhl and contributors | Asset encoding |
| [tempfile](https://github.com/Stebalien/tempfile) (dev) | 3.27 | MIT OR Apache-2.0 | Steven Allen and contributors | Temporary directories in the test suite |

Full licence texts are distributed with the corresponding dependency packages
(npm `node_modules/*/LICENSE`, Cargo registry sources) and in the application
bundle.

## Sound effects

| Asset | Licence | Used for |
| --- | --- | --- |
| Quiz sound effects (`electron/assets/sounds/*.wav`) | CC0 1.0 Universal (public domain) | Six original synthesized short effects (start, submit, correct, wrong, timeup, results) for the Quiz page type. |

## Services

| Service | Terms / data licence | Used for |
| --- | --- | --- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL 1.0 · data © OpenStreetMap contributors | Map tiles in the Place property picker |
| [Nominatim](https://nominatim.org/) | OpenStreetMap Nominatim usage policy | Place search and reverse geocoding in the Place property picker |
| [YouTube no-cookie embed](https://www.youtube.com/t/terms) | YouTube Terms of Service | Inline video links play through the privacy-enhanced `youtube-nocookie.com` player |

## Other projects

The workspace format, the op-log/index model and the Block-based page editor
were inspired by and owe a debt to the wider local-first and note-taking
community. Thank you to their authors and users.
