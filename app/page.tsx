import { getCatalog } from "./_lib/catalog";
import type { Catalog } from "./_lib/catalog-source";
import { links } from "./_lib/links";
import { heroPicks } from "./_lib/picks";
import { Anatomy } from "./_components/anatomy";
import { AppWall } from "./_components/app-wall";
import { Closing } from "./_components/closing";
import { Control } from "./_components/control";
import { Footer } from "./_components/footer";
import { GameServers } from "./_components/game-servers";
import { Hero } from "./_components/hero";
import { Nav } from "./_components/nav";
import { Plans } from "./_components/plans";
import { ToneController } from "./_components/tone";
import { YourFiles } from "./_components/your-files";

function structuredData({ plans, gamePlans }: Catalog) {
  const prices = [...plans, ...gamePlans].map(plan => plan.price);
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${links.site}/#organization`, name: "VaultScope", url: links.site, sameAs: [links.github, "https://x.com/vaultscope_dev"] },
      { "@type": "WebSite", name: "VaultScope One-Click Deploy", url: "https://vaultscope.dev/", publisher: { "@id": `${links.site}/#organization` } },
      {
        "@type": "Service",
        name: "VaultScope One-Click Deploy",
        alternateName: "OCD",
        serviceType: "App and game server hosting",
        provider: { "@id": `${links.site}/#organization` },
        offers: { "@type": "AggregateOffer", priceCurrency: "EUR", lowPrice: Math.min(...prices).toFixed(2), highPrice: Math.max(...prices).toFixed(2), offerCount: prices.length }
      }
    ]
  };
}

export default async function Home() {
  const catalog = await getCatalog();
  const { apps, plans, gamePlans, games } = catalog;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData(catalog)).replace(/</g, "\\u003c") }} />
      <ToneController />
      <Nav />
      <main>
        <Hero apps={apps} picks={heroPicks(catalog)} from={plans[0].price} />
        <Anatomy />
        <AppWall apps={apps} plans={plans} />
        <GameServers plans={gamePlans} games={games} />
        <Plans plans={plans} apps={apps} />
        <Control />
        <YourFiles />
        <Closing apps={apps} />
      </main>
      <Footer />
    </>
  );
}
