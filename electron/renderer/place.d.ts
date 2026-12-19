export interface Place { lat: number; lng: number; label: string; }
export declare function parsePlace(raw: unknown): Place | null;
export declare function formatPlace(p: Place | null | undefined): string;
export declare function parseCoords(text: string): Place | null;
export declare function formatCoords(p: Place | null | undefined): string;
export declare function clampLat(lat: number): number;
export declare function clampLng(lng: number): number;
export declare function tileFor(lat: number, lng: number, z: number): { x: number; y: number; z: number };
export declare function worldPixel(lat: number, lng: number, z: number): { x: number; y: number };
export declare function latLngFromWorldPixel(x: number, y: number, z: number): { lat: number; lng: number };
export declare function tileView(lat: number, lng: number, z: number, w: number, h: number): { tiles: Array<{ x: number; y: number; z: number; left: number; top: number }>; center: { x: number; y: number }; tile: { x: number; y: number; z: number } };
export declare function metersPerPixel(lat: number, z: number): number;
export declare function tileUrl(x: number, y: number, z: number): string;
