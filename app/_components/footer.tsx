import { links } from "../_lib/links";
import { Mark } from "./logo";

const COLUMNS = [
  { title: "Product", items: [["Apps", "#apps"], ["Game servers", links.gameServers], ["Prices", "#prices"], ["Status", links.status]] },
  { title: "Developers", items: [["OCD docs", links.docs], ["Knowledgebase", links.knowledgebase], ["API", links.docsApi], ["MCP server", links.docsMcp], ["GitHub", links.github]] },
  { title: "VaultScope", items: [["vaultscope.de", links.site], ["About us", links.about], ["Contact", links.contact], ["Discord", links.discord]] },
  { title: "Legal", items: [["Imprint", links.imprint], ["Privacy", links.privacy], ["Terms", links.terms]] }
];

export function Footer() {
  return (
    <footer className="footer">
      <div className="shell">
        <div className="footer-row">
          <a className="footer-brand" href={links.site} aria-label="VaultScope"><Mark /></a>
          {COLUMNS.map(column => (
            <nav key={column.title} aria-label={column.title}>
              <h2>{column.title}</h2>
              <ul>{column.items.map(([label, href]) => <li key={label}><a href={href}>{label}</a></li>)}</ul>
            </nav>
          ))}
        </div>
        <p className="note">
          App and game names belong to their owners, and VaultScope isn’t affiliated with them. Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
        </p>
      </div>
    </footer>
  );
}
