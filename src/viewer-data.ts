/** Graph as the viewer in `viewer/` reads it. Defaults of the format are filled in and conditions are texts. */
export interface ViewerData {
  app: string;
  platforms: { id: string; title: string; commit?: string }[];
  /** Flows that have at least one node. */
  flows: { id: string; title: string; start?: string }[];
  nodes: ViewerNode[];
  edges: ViewerEdge[];
}

export interface ViewerNode {
  id: string;
  title: string;
  kind: 'screen' | 'dialog' | 'gate' | 'system' | 'external';
  status: 'draft' | 'inferred' | 'verified' | 'deprecated';
  flow: string;
  visibility: string;
  owner?: string;
  aliases: string[];
  dependsOn: string[];
  source: { file: string; preview?: string; platform?: string }[];
  links: { title: string; url: string }[];
  /** HTML made from the Markdown below the header. */
  description: string;
  states: ViewerState[];
}

export interface ViewerState {
  id: string;
  title?: string;
  when?: string;
  /** Left out when there is no usable image. */
  image?: ViewerImage;
  variants: { platform?: string; locale?: string; theme?: string; image?: ViewerImage }[];
}

export interface ViewerImage {
  path: string;
  width: number;
  height: number;
}

export interface ViewerEdge {
  from: string;
  to: string;
  on?: string;
  when?: string;
  kind: 'main' | 'skip' | 'error' | 'back';
  status: 'inferred' | 'verified';
}
