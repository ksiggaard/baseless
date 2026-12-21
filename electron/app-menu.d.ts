export interface ViewMenuItem {
  role?: string;
  label?: string;
  accelerator?: string;
  registerAccelerator?: boolean;
  type?: string;
  click?: () => void;
}

export declare function viewMenuItems(options?: {
  platform?: string;
  toggleAppMenuBar?: () => void;
  toggleAccelerator?: string;
  zoomBy?: (action: "in" | "out" | "reset") => void;
}): ViewMenuItem[];
