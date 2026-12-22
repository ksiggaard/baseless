// Pure template builder for the Electron WebContents "context-menu" event.
// Electron has no default right-click menu, so editable fields (including the
// Git remote URL input) need Cut/Copy/Paste/Select All explicitly.

export function editContextMenuTemplate(params) {
  if (!params || typeof params !== "object") return null;
  const editable = params.isEditable === true;
  const hasSelection = typeof params.selectionText === "string" && params.selectionText.trim().length > 0;
  if (!editable && !hasSelection) return null;
  const flags = params.editFlags && typeof params.editFlags === "object" ? params.editFlags : {};
  const enabled = (key) => flags[key] !== false;
  if (!editable) {
    return [
      { role: "copy", label: "Copy", enabled: enabled("canCopy") },
      { role: "selectAll", label: "Select All", enabled: enabled("canSelectAll") },
    ];
  }
  return [
    { role: "cut", label: "Cut", enabled: enabled("canCut") },
    { role: "copy", label: "Copy", enabled: enabled("canCopy") },
    { role: "paste", label: "Paste", enabled: enabled("canPaste") },
    { type: "separator" },
    { role: "selectAll", label: "Select All", enabled: enabled("canSelectAll") },
  ];
}
