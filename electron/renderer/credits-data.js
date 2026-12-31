// Machine-readable copy of the attribution list (keep in sync with CREDITS.md).
// Pure data, no DOM, so node:test can check licence/completeness.
//
// Entry shape: { name, license, version?, url, note?, copyright? }

/** @type {{ id: string, title: string, items: { name: string, license: string, version?: string, url: string, note?: string, copyright?: string }[] }[]} */
export const CREDITS_SECTIONS = [
  {
    id: "libraries",
    title: "Libraries",
    items: [
      {
        name: "highlight.js",
        version: "11.13.0",
        license: "BSD-3-Clause",
        url: "https://github.com/highlightjs/highlight.js",
        copyright: "Copyright © 2006, Ivan Sagalaev",
        note: "Syntax highlighting in code blocks.",
      },
      {
        name: "KaTeX",
        version: "0.19.4",
        license: "MIT",
        url: "https://katex.org/",
        copyright: "Copyright © 2013-2020 Khan Academy and other contributors",
        note: "LaTeX math rendering for math blocks (bundled locally, MathML output).",
      },
      {
        name: "Tabler Icons",
        version: "3.62.0",
        license: "MIT",
        url: "https://tabler.io/icons",
        copyright: "Copyright © 2020-2026 Paweł Kuna",
        note: "Monochrome icon font (@tabler/icons-webfont) used across the interface.",
      },
      {
        name: "emojilib",
        version: "4.0.3",
        license: "MIT",
        url: "https://github.com/muan/emojilib",
        copyright: "Copyright © 2014 Mu-An Chiou",
        note: "Emoji search keywords and data.",
      },
      {
        name: "mermaid",
        version: "13.0.0",
        license: "MIT",
        url: "https://github.com/mermaid-js/mermaid",
        copyright: "Copyright © 2014 - 2026 Knut Sveidqvist",
        note: "Diagram rendering for Mermaid code blocks (bundled locally).",
      },
      {
        name: "xlsx",
        version: "0.18.5",
        license: "Apache-2.0",
        url: "https://github.com/SheetJS/sheetjs",
        copyright: "Copyright © SheetJS LLC and contributors",
        note: "Excel (.xlsx) and OpenDocument (.ods) spreadsheet import/export.",
      },
      {
        name: "Architects Daughter",
        version: "v20 (latin + latin-ext woff2)",
        license: "SIL OFL 1.1",
        url: "https://fonts.google.com/specimen/Architects+Daughter",
        copyright: "Copyright (c) 2010, Kimberly Geswein (kimberlygeswein.com)",
        note: "Hand-drawn drawing text font, embedded locally (OFL text: electron/assets/fonts/ArchitectsDaughter-OFL.txt) and inlined into exported SVGs.",
      },
      {
        name: "lz-string",
        version: "1.4.5 (adapted)",
        license: "WTFPL-2.0",
        url: "https://github.com/pieroxy/lz-string",
        copyright: "Copyright © 2013 Pieroxy",
        note: "LZString base64 compression for compact drawing blocks (embedded adaptation).",
      },
      {
        name: "qrcode-generator",
        version: "2.0.4",
        license: "MIT",
        url: "https://github.com/kazuhikoarase/qrcode-generator",
        copyright: "Copyright © Kazuhiko Arase",
        note: "QR codes for quiz room join links.",
      },
      {
        name: "rusqlite",
        version: "0.44.0",
        license: "MIT",
        url: "https://github.com/rusqlite/rusqlite",
        note: "SQLite bindings for Rust; the local index is SQLite (SQLite itself is public domain).",
      },
      {
        name: "regex",
        version: "1.13.2",
        license: "MIT OR Apache-2.0",
        url: "https://github.com/rust-lang/regex",
        copyright: "The Rust Project Developers",
        note: "Regular expressions in core/ (frontmatter, templates, search and formulas).",
      },
      {
        name: "yaml-rust2",
        version: "0.13.2",
        license: "MIT OR Apache-2.0",
        url: "https://github.com/Ethiraric/yaml-rust2",
        note: "YAML frontmatter parser.",
      },
      {
        name: "serde / serde_json",
        version: "1.0",
        license: "MIT OR Apache-2.0",
        url: "https://github.com/serde-rs/serde",
        note: "Protocol and data serialization.",
      },
      {
        name: "sha2",
        version: "0.10",
        license: "MIT OR Apache-2.0",
        url: "https://github.com/RustCrypto/hashes",
        note: "Content addressing and log checksums.",
      },
      {
        name: "base64",
        version: "0.23",
        license: "MIT OR Apache-2.0",
        url: "https://github.com/marshallpierce/rust-base64",
        note: "Asset encoding.",
      },
      {
        name: "tempfile (dev)",
        version: "3.27",
        license: "MIT OR Apache-2.0",
        url: "https://github.com/Stebalien/tempfile",
        note: "Temporary directories in the test suite.",
      },
    ],
  },
  {
    id: "sound-effects",
    title: "Sound effects",
    items: [
      {
        name: "Quiz sound effects",
        license: "CC0 1.0 Universal (public domain)",
        url: "https://creativecommons.org/publicdomain/zero/1.0/",
        note: "Six short WAV files (start, submit, correct, wrong, timeup, results) synthesized for Baseless in electron/assets/sounds/.",
      },
    ],
  },
  {
    id: "services",
    title: "Services",
    items: [
      {
        name: "OpenStreetMap",
        license: "ODbL 1.0 (data © OpenStreetMap contributors)",
        url: "https://www.openstreetmap.org/copyright",
        note: "Map tiles for the Place property picker.",
      },
      {
        name: "Nominatim",
        license: "OpenStreetMap Nominatim usage policy",
        url: "https://nominatim.org/",
        note: "Place search and reverse geocoding for the Place property picker.",
      },
      {
        name: "YouTube (no-cookie embed)",
        license: "YouTube Terms of Service",
        url: "https://www.youtube.com/t/terms",
        note: "Inline video links use the privacy-enhanced youtube-nocookie.com player.",
      },
    ],
  },
];

/** Every credit entry, flattened in section order. */
export function creditItems() {
  return CREDITS_SECTIONS.flatMap((s) => s.items);
}

/** The quiet Settings → About button that opens the credits view. */
export const CREDITS_ENTRY = { id: "credits", label: "Credits" };

/** View selection for the Credits page, and the Back target (Settings). */
export function creditsSelection() {
  return { kind: "credits" };
}
export function creditsBackSelection() {
  return { kind: "settings" };
}
