export interface BreadcrumbCrumb {
  kind: string;
  id: string;
  title: string;
}

export declare function breadcrumbChain(
  elements: Array<{ id: string; kind: string; title?: string | null; parent_id?: string | null }>,
  kind: string,
  id: string,
): BreadcrumbCrumb[];
