export declare function copyClipboardText(
  text: unknown,
  opts?: { bridge?: { copyText?: (text: string) => Promise<{ ok?: boolean }> } | null; navigator?: { clipboard?: { writeText?: (text: string) => Promise<void> } } | null },
): Promise<boolean>;
