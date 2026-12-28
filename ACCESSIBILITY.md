# Accessibility

Baseless is a personal hobby project provided "as is". It aims to be a calm,
usable desktop app for as many people as possible, including people who use
keyboards, screen readers, magnification, switch access or adjusted colour and
font settings. Reports and suggestions about barriers are welcome, but there is
**no guarantee** that reports will be answered or that barriers will be fixed.

This page is a plain-language project statement — not a certification or a
VPAT.

## What is supported today

- **Keyboard use:** Baseless includes keyboard shortcuts, a searchable
  keyboard-shortcuts overlay, keyboard navigation across pages, blocks,
  dialogs, database views and many menus, and a compact view picker with
  arrow-key menu navigation in narrow layouts. All interactive controls are
  built from native buttons/inputs/links where practical.
- **Focus and labels:** controls generally have visible focus styles, button
  titles and `aria-label`/role attributes. Menus and overlays can be dismissed
  with `Escape` and usually restore focus.
- **Reading and appearance:** Settings → Themes and Settings → Application let
  you choose fonts, density, zoom and themes; theme contrast is adjustable and
  text colours can be tuned. The app uses theme variables so text and controls
  follow the chosen light/dark palette.
- **Content and views:** dialogs and forms use text labels, tables have
  headers, and toolbars use text or labelled icon buttons. Charts and maps
  provide visual presentations; data remains available in table/list views.
- **Platforms:** Baseless runs as an Electron desktop app on Linux, macOS and
  Windows. Some accessibility behaviour (for example screen-reader
  integration and OS scaling) depends on the platform and assistive
  technology.

## Known limitations

- Baseless has not been independently audited against WCAG 2.2 AA and has no
  formal accessibility conformance report or VPAT.
- Complex graphical surfaces — drawings, annotated images, charts, map/place
  picking, drag-and-drop reordering and board card dragging — are primarily
  pointer-driven. Some actions have keyboard or menu alternatives, but not
  every drag gesture has a full keyboard equivalent.
- Screen-reader coverage is incomplete: some dynamic inline-editor updates,
  custom popovers, canvas-based diagrams and status announcements may not be
  announced reliably, and focus order may be imperfect in complex dialogs.
- Third-party content and embeds (for example web link previews, YouTube
  embeds, map tiles and external web pages) have their own accessibility
  behaviour that Baseless does not control.
- Some animations and transitions do not yet have a dedicated
  reduced-motion setting.

## Reporting an accessibility barrier

Please open a GitHub issue using the **Bug report** template with
`Accessibility:` at the start of the title (or use the
[feature request template](.github/ISSUE_TEMPLATE/feature_request.yml) for an
improvement idea). Include:

- what you were trying to do and where;
- your Baseless version, operating system and install method;
- the assistive technology or settings you use (for example screen reader,
  keyboard-only, zoom or contrast settings);
- the steps to reproduce, what happened and what you expected;
- screenshots or a short recording if helpful, with private data redacted.

Please do not include private workspace content, API keys or other secrets. If
the report is sensitive, email [kasper.siggaard@gmail.com](mailto:kasper.siggaard@gmail.com)
instead. Accessibility reports are handled on a best-effort basis only, with
no guaranteed response or fix; this is a volunteer personal project.

## Contributing accessibility improvements

Pull requests that improve keyboard access, focus handling, labels, contrast,
semantics or documentation are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md)
and include how you tested the change (keyboard, screen reader, zoom, theme
contrast or automated checks) in your pull request.
