"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { links } from "../_lib/links";
import { Reveal } from "./reveal";
import { useTabs } from "./use-tabs";

const RESTART = `# Restart an app or a game server
curl -X POST \\
  https://api.vaultscope.de/api/storefront/services/$SERVICE_ID/restart \\
  -H "Authorization: Bearer $VAULTSCOPE_API_KEY"`;

const CONNECT = `# For example in Claude Code
claude mcp add --transport http vaultscope \\
  https://mcp.vaultscope.dev/mcp \\
  --header "Authorization: Bearer vs_live_..."`;

const ACTIONS = ["Restart", "Logs", "Console", "Files", "Databases", "Addresses", "Variables", "Schedules"];

/** Colours comments, strings and variables like a code editor does. */
function colour(line: string) {
  if (line.startsWith("#")) return <i data-tint={0}>{line}</i>;
  return line.split(/("[^"]*"|\$\w+|https:\S+?(?=\/\$|\s|$)|\s--?\w+)/).map((part, index) => {
    const tint = /^"/.test(part) ? 3 : /^(https:|\$)/.test(part) ? 2 : /^\s-/.test(part) ? 1 : undefined;
    return <i key={index} data-tint={tint}>{part}</i>;
  });
}

function Code({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="code">
      <pre tabIndex={0}>
        <code>
          {code.split("\n").map((line, row) => (
            <span key={row}>{colour(line)}{"\n"}</span>
          ))}
        </code>
      </pre>
      <button type="button" onClick={copy}><span aria-live="polite">{copied ? "Copied" : "Copy"}</span></button>
    </div>
  );
}

const WAYS = [
  {
    name: "Over the API",
    body: "Create a key in the dashboard and choose exactly what it may do, for example restart apps but not order anything.",
    detail: <Code code={RESTART} />,
    link: { label: "Read the API docs", href: links.docsApi }
  },
  {
    name: "With your AI assistant",
    body: "Connect our MCP server and ask for “Uptime Kuma on the Starter plan”. The assistant can prepare an order but never pay for it. You get a checkout link.",
    detail: <Code code={CONNECT} />,
    link: { label: "Set up the MCP server", href: links.docsMcp }
  },
  {
    name: "In the browser",
    body: "The dashboard shows every app you run. Consoles, files and schedules open in the OCD Panel, with the same sign-in.",
    detail: <ul className="action-words">{ACTIONS.map(action => <li key={action}>{action}</li>)}</ul>,
    link: { label: "Open the dashboard", href: links.dashboard }
  }
];

export function Control() {
  const { active, tab, panel } = useTabs(WAYS.length);
  const way = WAYS[active];

  return (
    <section className="section" id="control" data-section="night" aria-labelledby="control-title">
      <div className="shell">
        <Reveal id="control-title">Run it from wherever you already work.</Reveal>
        <div className="control">
          <div className="control-tabs" role="tablist" aria-label="Ways to control your apps" aria-orientation="vertical">
            {WAYS.map((item, index) => (
              <button key={item.name} {...tab(index)}>
                {index === active && <motion.span className="control-pill" layoutId="control-pill" transition={{ type: "spring", stiffness: 340, damping: 34 }} />}
                <span>{item.name}</span>
              </button>
            ))}
          </div>
          <div className="control-panel" {...panel}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={active} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                <p className="lead">{way.body}</p>
                {way.detail}
                <a className="link" href={way.link.href}>{way.link.label}</a>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
