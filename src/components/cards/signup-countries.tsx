import { Globe, MapPin } from "lucide-react";
import { AdminCard } from "../admin";
import { useAdminT } from "../../store/locale/locale";
import { countryToFlag, getCountryName } from "../../lib/countries";

export type CountryDistributionItem = {
  _id: string;
  count: number;
};

type SignupCountriesCardProps = {
  declaredItems: CountryDistributionItem[];
  ipItems: CountryDistributionItem[];
  totalUsers: number;
  activeCountry?: string;
  activeIpCountry?: string;
  /** When set, emphasize that list and de-emphasize the other. */
  emphasize?: "declared" | "ip";
  onSelectCountry?: (country: string) => void;
  onSelectIpCountry?: (country: string) => void;
};

function CountryList({
  items,
  totalUsers,
  active,
  onSelect,
  emptyLabel,
  formatUnknown,
  summaryLabel,
  barClass,
  activeClass,
}: {
  items: CountryDistributionItem[];
  totalUsers: number;
  active: string;
  onSelect?: (country: string) => void;
  emptyLabel: string;
  formatUnknown: (count: number) => string;
  summaryLabel: string;
  barClass: string;
  activeClass: string;
}) {
  const known = items
    .filter((row) => row._id && row._id !== "UNKNOWN")
    .slice()
    .sort((a, b) => b.count - a.count);
  const unknownCount = items
    .filter((row) => !row._id || row._id === "UNKNOWN")
    .reduce((sum, row) => sum + row.count, 0);
  const top = known.slice(0, 6);

  if (top.length === 0) {
    return (
      <p className="py-3 text-center text-[11px] italic text-admin-text-dim">
        {emptyLabel}
      </p>
    );
  }

  return (
    <>
      <p className="text-[11px] text-admin-text-dim">{summaryLabel}</p>
      <ul className="space-y-2">
        {top.map((row) => {
          const pct =
            totalUsers > 0
              ? Math.round((row.count / totalUsers) * 1000) / 10
              : 0;
          const isActive = active === row._id;
          const label = `${countryToFlag(row._id)} ${getCountryName(row._id)}`;
          const content = (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-admin-text">
                  {label}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-admin-text-dim">
                  {row.count} · {pct}%
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-admin-border/40">
                <div
                  className={`h-full rounded-full ${barClass}`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
            </>
          );

          if (!onSelect) {
            return (
              <li
                key={row._id}
                className="rounded-lg border border-admin-border/40 bg-admin-bg/30 px-3 py-2"
              >
                {content}
              </li>
            );
          }

          return (
            <li key={row._id}>
              <button
                type="button"
                onClick={() => onSelect(isActive ? "" : row._id)}
                className={`block w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                  isActive
                    ? activeClass
                    : "border-admin-border/40 bg-admin-bg/30 hover:border-admin-primary/40 hover:bg-admin-primary/5"
                }`}
              >
                {content}
              </button>
            </li>
          );
        })}
      </ul>
      {unknownCount > 0 ? (
        <p className="text-[10px] text-admin-text-muted">
          {formatUnknown(unknownCount)}
        </p>
      ) : null}
    </>
  );
}

export function SignupCountriesCard({
  declaredItems,
  ipItems,
  totalUsers,
  activeCountry = "",
  activeIpCountry = "",
  emphasize,
  onSelectCountry,
  onSelectIpCountry,
}: SignupCountriesCardProps) {
  const { t } = useAdminT();
  const declaredKnown = declaredItems.filter(
    (row) => row._id && row._id !== "UNKNOWN",
  ).length;
  const ipKnown = ipItems.filter(
    (row) => row._id && row._id !== "UNKNOWN",
  ).length;
  const showDeclared = !emphasize || emphasize === "declared";
  const showIp = !emphasize || emphasize === "ip";

  return (
    <AdminCard padding="md" className="space-y-4">
      <div className="space-y-0.5">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-admin-primary" />
          <h3 className="text-sm font-semibold text-admin-text">
            {t("pages.users.countriesTitle")}
          </h3>
        </div>
        <p className="text-[11px] text-admin-text-dim">
          {t("pages.users.countriesHint")}
        </p>
      </div>

      {showDeclared ? (
        <section className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-dim">
            {t("pages.users.countriesDeclared")}
          </p>
          <CountryList
            items={declaredItems}
            totalUsers={totalUsers}
            active={activeCountry}
            onSelect={onSelectCountry}
            emptyLabel={t("pages.users.countriesEmpty")}
            formatUnknown={(count) => t("pages.users.countriesUnknown", { count })}
            summaryLabel={t("pages.users.countriesSummary", {
              count: declaredKnown,
            })}
            barClass="bg-admin-primary/70"
            activeClass="border-admin-primary/50 bg-admin-primary/10"
          />
        </section>
      ) : null}

      {showIp ? (
        <section
          className={`space-y-2 ${showDeclared ? "border-t border-admin-border/40 pt-3" : ""}`}
        >
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-admin-warning" />
            <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-dim">
              {t("pages.users.countriesFromIp")}
            </p>
          </div>
          <p className="text-[10px] text-admin-text-muted">
            {t("pages.users.countriesFromIpHint")}
          </p>
          <CountryList
            items={ipItems}
            totalUsers={totalUsers}
            active={activeIpCountry}
            onSelect={onSelectIpCountry}
            emptyLabel={t("pages.users.countriesIpEmpty")}
            formatUnknown={(count) =>
              t("pages.users.countriesIpUnknown", { count })
            }
            summaryLabel={t("pages.users.countriesIpSummary", { count: ipKnown })}
            barClass="bg-admin-warning/70"
            activeClass="border-admin-warning/50 bg-admin-warning/10"
          />
        </section>
      ) : null}
    </AdminCard>
  );
}
