"use client";

import { useState, type CSSProperties } from "react";
import type { Game, GamePlan } from "../_lib/catalog-source";
import { euro, gb, links, orderGameServer } from "../_lib/links";
import { Reveal } from "./reveal";

const ICONS = new Set(["minecraft", "fivem", "palworld", "rust", "satisfactory"]);
const GAME_TEXT: Record<string, string> = {
  minecraft: "Pick a loader or a whole modpack, then add your own plugins, mods and worlds.",
  fivem: "GTA V multiplayer with txAdmin. Bring your free Cfx.re licence key.",
  palworld: "Set the server name, the password and the player limit.",
  rust: "Choose the world size and seed. Oxide and Carbon are ready for plugins.",
  satisfactory: "Set the player limit and how many autosaves to keep."
};

export function GameServers({ plans, games }: { plans: GamePlan[]; games: Game[] }) {
  const [plan, setPlan] = useState(() => plans.find(entry => entry.ramGb >= 6) ?? plans[0]);
  const most = plans[plans.length - 1].ramGb;
  const perGb = plans[0].price / plans[0].ramGb;
  const sameRate = plans.every(entry => Math.abs(entry.price / entry.ramGb - perGb) < 0.005);

  /** Not every size is for sale, so moving up lands on the next bigger plan and moving down on the next smaller one. */
  const choose = (gb: number) => {
    if (gb === plan.ramGb) return;
    const next = gb > plan.ramGb ? plans.find(entry => entry.ramGb >= gb) : plans.findLast(entry => entry.ramGb <= gb);
    setPlan(next ?? plans[gb > plan.ramGb ? plans.length - 1 : 0]);
  };

  return (
    <section className="section" id="games" data-section="torch" aria-labelledby="games-title">
      <div className="shell">
        <Reveal id="games-title">{sameRate ? `Game servers cost ${euro(perGb)} per GB.` : `Game servers from ${euro(plans[0].price)} a month.`}</Reveal>

        <div className="memory" style={{ "--most": most } as CSSProperties}>
          <div className="memory-blocks" aria-hidden="true">
            {Array.from({ length: most }, (_, block) => (
              <i key={block} data-lit={block < plan.ramGb} style={{ "--block": block } as CSSProperties} />
            ))}
          </div>
          <input
            type="range"
            min={1}
            max={most}
            step={1}
            value={plan.ramGb}
            aria-label="Memory"
            aria-valuetext={`${plan.ramGb} GB for ${euro(plan.price)} a month`}
            onChange={event => choose(Number(event.target.value))}
          />
        </div>

        <div className="memory-foot">
          <p className="memory-size" aria-hidden="true">{plan.ramGb} GB</p>
          <p className="memory-price"><strong>{euro(plan.price)}</strong> a month</p>
          <p className="muted memory-facts">{plan.cpu} shared vCPU, {gb(plan.diskGb)} storage and 3 backup slots, in Falkenstein, Germany</p>
          <a className="button" href={orderGameServer(plan.id)}>Order the {plan.ramGb} GB server</a>
        </div>

        <ul className="games">
          {games.map(game => (
            <li key={game.key} data-fits={plan.ramGb >= game.minGb} data-wide={game.variants.length > 0}>
              {/* Static export has no image optimiser; the icons are 96 px files. */}
              {ICONS.has(game.key) && <img src={`/games/${game.key}.png`} width={96} height={96} alt="" loading="lazy" />}
              <div>
                <h3>{game.name}</h3>
                <p>{GAME_TEXT[game.key]}</p>
                {game.variants.length > 0 ? (
                  <ul className="variants" aria-label={`${game.name} versions`}>
                    {game.variants.map(variant => (
                      <li key={variant.name} data-fits={plan.ramGb >= variant.minGb}>
                        {variant.name}
                        {plan.ramGb < variant.minGb && <span> needs {gb(variant.minGb)}</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="needs">{plan.ramGb >= game.minGb ? "Fits" : `Needs ${gb(game.minGb)}`}</p>
                )}
              </div>
            </li>
          ))}
        </ul>

        <div className="join"><div className="join-row">
          <p className="join-address">survival.vaultscope.dev</p>
          <div>
            <p className="lead">That’s all your friends type in. Minecraft finds the port by itself.</p>
            <p className="lead muted">
              You run the server from a live console, with commands such as <code>whitelist add</code>. Worlds, mods and plugins go up over SFTP, and restarts can follow a schedule. <a className="link" href={links.docsGames}>Read the game server guide</a>
            </p>
          </div>
        </div></div>
      </div>
    </section>
  );
}
