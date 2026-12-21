export interface ViewMenuItem {
  role?: string;
  label?: string;
  accelerator?: string;
  type?: string;
  click?: () => void;
}

export declare function viewMenuItems(options?: {
  platform?: string;
  toggleAppMenuBar?: () => void;
  toggleAccelerator?: string;
}): ViewMenuItem[];
