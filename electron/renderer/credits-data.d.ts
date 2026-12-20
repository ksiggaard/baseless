export interface CreditItem {
  name: string;
  license: string;
  version?: string;
  url: string;
  note?: string;
  copyright?: string;
}
export interface CreditSection {
  id: string;
  title: string;
  items: CreditItem[];
}
export declare const CREDITS_SECTIONS: CreditSection[];
export declare function creditItems(): CreditItem[];
export declare const CREDITS_ENTRY: { id: string; label: string };
export declare function creditsSelection(): { kind: "credits" };
export declare function creditsBackSelection(): { kind: "settings" };
