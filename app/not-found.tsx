import type { Metadata } from "next";
import { Mark } from "./_components/logo";

export const metadata: Metadata = { title: "Page not found | VaultScope One-Click Deploy", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="missing">
      <div className="shell">
        <a className="brand" href="/"><Mark className="brand-mark" /><span>One-Click Deploy</span></a>
        <h1>Nothing runs at this address.</h1>
        <p className="lead">The page was moved or never existed. Check the address, or start again from the front page.</p>
        <p className="missing-action"><a className="button" href="/">Go to the front page</a></p>
      </div>
    </main>
  );
}
