const SITE = "https://vaultscope.de";
const DOCS = "https://docs.vaultscope.de";

export const links = {
  site: SITE,
  deploy: `${SITE}/dashboard/new?category=odp`,
  orderGame: `${SITE}/dashboard/new?category=gameserver`,
  signIn: `${SITE}/login`,
  dashboard: `${SITE}/dashboard`,
  docs: `${DOCS}/ocd/overview`,
  docsDomains: `${DOCS}/ocd/domains`,
  docsGames: `${DOCS}/game-servers/game-servers`,
  docsSftp: `${DOCS}/ocd/panel#files-over-sftp`,
  docsApi: `${DOCS}/api/quickstart`,
  docsMcp: `${DOCS}/mcp/overview`,
  knowledgebase: "https://kb.vaultscope.de",
  gameServers: `${SITE}/infrastructure/gameservers`,
  status: "https://status.vaultscope.de",
  about: `${SITE}/company/about`,
  contact: `${SITE}/company/contact`,
  imprint: `${SITE}/legal/imprint`,
  privacy: `${SITE}/legal/privacy`,
  terms: `${SITE}/legal/terms`,
  github: "https://github.com/VaultScope",
  discord: "https://discord.gg/aP64jMRbeh"
};

export const deployApp = (id: string) => `${SITE}/dashboard/new?category=odp&app=${encodeURIComponent(id)}`;
export const deployPlan = (id: string) => `${SITE}/dashboard/new?product=${encodeURIComponent(id)}`;
export const orderGameServer = (id: string) => `${SITE}/dashboard/new?category=gameserver&product=${encodeURIComponent(id)}`;

export const euro = (value: number) => `€${value.toFixed(2)}`;
/** The number and its unit stay on one line. */
export const gb = (value: number) => `${value}\u00a0GB`;
