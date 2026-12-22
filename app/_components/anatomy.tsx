"use client";

import { links } from "../_lib/links";
import { Reveal, useReveal } from "./reveal";

/** All three parts are explained at once, each right below its piece of the address. */
export function Anatomy() {
  const line = useReveal<HTMLDListElement>();

  return (
    <section className="section" data-section="night" aria-labelledby="anatomy-title">
      <div className="shell">
        <Reveal id="anatomy-title">Every part of the address does a job.</Reveal>
        <div className="anatomy">
          <dl ref={line}>
            <div data-part="scheme">
              <dt>https://</dt>
              <dd>
                <h3>Certificates renew themselves</h3>
                <p>HTTPS is on from the start, for the free address and for your own domains.</p>
              </dd>
            </div>
            <div data-part="name">
              <dt>git</dt>
              <dd>
                <h3>Your app, in its own container</h3>
                <p>It runs rootless, with the processor, memory and storage of your plan.</p>
              </dd>
            </div>
            <div data-part="domain">
              <dt>.vaultscope.dev</dt>
              <dd>
                <h3>A free address for every app and game server</h3>
                <p>
                  It starts with an automatic name, and you can swap it for any free one in the dashboard. The Domain Add-On connects your own domains for €1.99 a month. That covers your whole account and includes five more vaultscope.dev addresses.
                </p>
                <p><a className="link" href={links.docsDomains}>How domains work</a></p>
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
