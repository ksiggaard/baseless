export interface PresenterDisplay { id?: unknown; label?: string; workArea?: { x: number; y: number; width: number; height: number }; bounds?: { x: number; y: number; width: number; height: number }; }
export declare function choosePresenterPlacement(input?: { displays?: PresenterDisplay[]; currentDisplayId?: unknown }): {
  secondScreen: boolean;
  displayId: unknown;
  bounds: { x: number; y: number; width: number; height: number };
  alwaysOnTop: boolean;
};
