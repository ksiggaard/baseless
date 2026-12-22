export interface EditContextMenuParams {
  isEditable?: boolean;
  selectionText?: string;
  editFlags?: { canCut?: boolean; canCopy?: boolean; canPaste?: boolean; canSelectAll?: boolean };
}
export declare function editContextMenuTemplate(
  params: EditContextMenuParams | null | undefined,
): Array<{ role?: string; type?: string; label?: string; enabled?: boolean }> | null;
