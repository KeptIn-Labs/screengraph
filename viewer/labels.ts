import type { ViewerLanguage } from '../src/viewer-data.js';

/** Own texts of the viewer in English; the other languages have the same ones. */
const en = {
  start: 'Start',
  noScreenshot: 'No screenshot',
  stateOf: (index: number, count: number) => `${index} of ${count} states`,
  leadsOutside: (title: string) => `Leads outside the app: ${title}`,

  flows: 'Flows',
  goTo: (title: string) => `Go to ${title}`,
  currentFlow: (title: string) => `Flow: ${title}`,
  notFound: (id: string) => `Node "${id}" not found`,
  dismiss: 'Dismiss',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit',
  fitGraph: 'Fit the whole graph',

  nodeDetails: 'Node details',
  closePanel: 'Close panel',
  back: 'Back',
  states: 'States',
  leadsTo: 'Leads to',
  reachedFrom: 'Reached from',
  openedFrom: 'Opened from',
  details: 'Details',
  id: 'Id',
  flow: 'Flow',
  visibility: 'Visibility',
  visibilities: { internal: 'Internal', public: 'Public' },
  owner: 'Owner',
  dependsOn: 'Depends on',
  source: 'Source',
  preview: (name: string) => `preview “${name}”`,
  links: 'Links',
  openFullSize: 'Open at full size',
  themes: { light: 'light theme', dark: 'dark theme' },

  legend: 'Legend',
  arrows: 'Arrows',
  solid: { name: 'Solid', meaning: 'verified, seen in the running app' },
  dashed: { name: 'Dashed', meaning: 'inferred, read from the code or a screenshot' },
  unmarkedExits: 'The panel marks only verified steps; everything else is inferred.',
  nodeKinds: 'Node kinds',
  nodeStatuses: 'Node statuses',
  commits: 'App commits',
  kinds: {
    screen: { name: 'Screen', meaning: 'full screen of the app, not named on its card' },
    dialog: { name: 'Dialog', meaning: 'sheet or alert over a screen' },
    gate: { name: 'Gate', meaning: 'decision without UI' },
    system: { name: 'System', meaning: 'UI of the operating system' },
    external: { name: 'External', meaning: 'place outside the app, a button on the cards that lead to it' },
  },
  statuses: {
    draft: { name: 'Draft', meaning: 'incomplete, or known only from a screenshot' },
    inferred: { name: 'Inferred', meaning: 'read from the code' },
    verified: { name: 'Verified', meaning: 'seen in the running app' },
    deprecated: { name: 'Deprecated', meaning: 'no longer in the app' },
  },
  edgeKinds: {
    main: { name: 'Main', meaning: 'expected way forward' },
    skip: { name: 'Skip', meaning: 'past an optional step' },
    back: { name: 'Back', meaning: 'to an earlier node' },
    error: { name: 'Error', meaning: 'after a failure' },
  },
};

type Labels = typeof en;

const cs: Labels = {
  start: 'Začátek',
  noScreenshot: 'Bez snímku',
  stateOf: (index, count) => `Stav ${index} z ${count}`,
  leadsOutside: (title) => `Vede mimo aplikaci: ${title}`,

  flows: 'Toky',
  goTo: (title) => `Přejít na: ${title}`,
  currentFlow: (title) => `Tok: ${title}`,
  notFound: (id) => `Uzel „${id}“ neexistuje`,
  dismiss: 'Zavřít',
  zoomIn: 'Přiblížit',
  zoomOut: 'Oddálit',
  fit: 'Vše',
  fitGraph: 'Vše: zobrazit celou mapu',

  nodeDetails: 'Podrobnosti uzlu',
  closePanel: 'Zavřít panel',
  back: 'Zpět',
  states: 'Stavy',
  leadsTo: 'Kam vede',
  reachedFrom: 'Odkud se sem jde',
  openedFrom: 'Odkud se otevírá',
  details: 'Podrobnosti',
  id: 'Id',
  flow: 'Tok',
  visibility: 'Viditelnost',
  visibilities: { internal: 'Interní', public: 'Veřejný' },
  owner: 'Vlastník',
  dependsOn: 'Závisí na',
  source: 'Zdroj',
  preview: (name) => `náhled „${name}“`,
  links: 'Odkazy',
  openFullSize: 'Otevřít v plné velikosti',
  themes: { light: 'světlý motiv', dark: 'tmavý motiv' },

  legend: 'Legenda',
  arrows: 'Šipky',
  solid: { name: 'Plná', meaning: 'ověřeno, viděno v běžící aplikaci' },
  dashed: { name: 'Přerušovaná', meaning: 'odvozeno z kódu nebo ze snímku' },
  unmarkedExits: 'Panel označuje jen ověřené kroky; všechno ostatní je odvozené.',
  nodeKinds: 'Druhy uzlů',
  nodeStatuses: 'Spolehlivost uzlů',
  commits: 'Commity aplikace',
  kinds: {
    screen: { name: 'Obrazovka', meaning: 'celá obrazovka aplikace, na kartě se neuvádí' },
    dialog: { name: 'Dialog', meaning: 'panel nebo upozornění nad obrazovkou' },
    gate: { name: 'Rozhodnutí', meaning: 'větvení bez vlastní obrazovky' },
    system: { name: 'Systém', meaning: 'rozhraní operačního systému' },
    external: { name: 'Mimo aplikaci', meaning: 'tlačítko na kartách, které tam vedou' },
  },
  statuses: {
    draft: { name: 'Koncept', meaning: 'neúplné, nebo známé jen ze snímku' },
    inferred: { name: 'Odvozeno', meaning: 'vyčteno z kódu' },
    verified: { name: 'Ověřeno', meaning: 'viděno v běžící aplikaci' },
    deprecated: { name: 'Zrušeno', meaning: 'v aplikaci už není' },
  },
  edgeKinds: {
    main: { name: 'Hlavní', meaning: 'očekávaná cesta dál' },
    skip: { name: 'Přeskočení', meaning: 'vynechá nepovinný krok' },
    back: { name: 'Zpět', meaning: 'na dřívější uzel' },
    error: { name: 'Chyba', meaning: 'po selhání' },
  },
};

const all: Record<ViewerLanguage, Labels> = { en, cs };

/** Labels in the language of the graph; English until `useLanguage` is called. */
export let labels: Labels = en;

export function useLanguage(language: ViewerLanguage): void {
  labels = all[language];
}
