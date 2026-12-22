import type { App, Plan } from "../_lib/catalog-source";
import { deployPlan, euro, gb } from "../_lib/links";
import { Reveal } from "./reveal";

const ORDER = ["starter", "standard", "pro"];

export function Plans({ plans, apps }: { plans: Plan[]; apps: App[] }) {
  /** "Runs 20 of the 22 apps" */
  const coverage = (plan: Plan) => {
    const count = apps.filter(app => ORDER.indexOf(app.tier) <= ORDER.indexOf(plan.key)).length;
    return count === apps.length ? `Runs all ${count} apps` : `Runs ${count} of the ${apps.length} apps`;
  };

  return (
    <section className="section" id="prices" data-section="night" aria-labelledby="prices-title">
      <div className="shell">
        <Reveal id="prices-title">Three sizes for apps.</Reveal>
        <ul className="plans">
          {plans.map(plan => (
            <li key={plan.key} data-plan={plan.key}>
              <a className="plan-bar" href={deployPlan(plan.id)}>
                <span className="sr-only">Order </span>
                <span className="plan-name">{plan.name}</span>
                <span className="plan-price">{euro(plan.price)}</span>
              </a>
              <p>
                <strong>{plan.cpu} shared vCPU, {gb(plan.ramGb)} memory, {gb(plan.diskGb)} storage</strong>
                <span>{coverage(plan)}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="lead muted plans-note">
          Prices are per app and month, and final: under § 19 UStG we don’t charge VAT. There is no setup fee, and normal traffic is included.
        </p>
      </div>
    </section>
  );
}
