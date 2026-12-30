// Shared types for typed renderer feature slices. DOM element construction is
// injected by the app shell (`el`, `renderIconEl`) so slices stay testable
// without a browser while produced nodes may be real DOM elements.
export type ElBuilder = (tag: string, attrs?: Record<string, any>, ...children: any[]) => any;
export type IconRenderer = (icon?: any, iconImage?: any, opts?: Record<string, any>) => any;
