/** Languages the viewer has its own labels in, see `viewer/labels.ts`. */
export const viewerLanguages = ['en', 'cs'] as const;

export type ViewerLanguage = (typeof viewerLanguages)[number];

/** Language of the viewer for a BCP 47 tag, whatever its region; undefined when the viewer has no labels in it. */
export function viewerLanguage(tag: string): ViewerLanguage | undefined {
  const language = tag.split('-')[0]!.toLowerCase();
  return viewerLanguages.find((supported) => supported === language);
}

/** Graph as the viewer in `viewer/` reads it. Defaults of the format are filled in and conditions are texts. */
export interface ViewerData {
  app: string;
  /** Language of the labels of the viewer. */
  language: ViewerLanguage;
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
  visibility: 'internal' | 'public';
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
  variants: { platform?: string; locale?: string; theme?: 'light' | 'dark'; image?: ViewerImage }[];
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
