"use client";

import { useEffect, useState } from "react";
import { Check, MapPin, Search, X } from "lucide-react";
import { LOCATION_DIRECTORY, type PincodeEntry } from "@/lib/pincode-directory";

export function PincodeBrowserModal({
  open,
  onClose,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  onApply: (city: string, pincodes: string[]) => void;
}) {
  const [country, setCountry] = useState(LOCATION_DIRECTORY[0].name);
  const countryObj = LOCATION_DIRECTORY.find((c) => c.name === country) ?? LOCATION_DIRECTORY[0];

  const [stateName, setStateName] = useState(countryObj.states[0].name);
  const stateObj = countryObj.states.find((s) => s.name === stateName) ?? countryObj.states[0];

  const [cityName, setCityName] = useState(stateObj.cities[0].name);
  const [pincodes, setPincodes] = useState<PincodeEntry[]>(stateObj.cities[0].pincodes);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open || !cityName) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setLoading(true);
    });
    fetch(
      `/api/pincodes?country=${encodeURIComponent(country)}&state=${encodeURIComponent(stateName)}&city=${encodeURIComponent(cityName)}`,
    )
      .then((r) => r.json())
      .then((data: { pincodes?: PincodeEntry[] }) => {
        if (!cancelled && Array.isArray(data.pincodes)) {
          setPincodes(data.pincodes);
        }
      })
      .catch(() => {
        // fallback already loaded
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, country, stateName, cityName]);

  if (!open) return null;

  const q = filter.trim().toLowerCase();
  const visible = q
    ? pincodes.filter((p) => p.pincode.includes(q) || p.area.toLowerCase().includes(q))
    : pincodes;

  const toggle = (pin: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pin)) next.delete(pin);
      else next.add(pin);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <MapPin className="size-4 text-brand-700" />
            <h3 className="text-base font-bold text-ink">Browse Pincodes by Country, State &amp; City</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-canvas">
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-bold text-ink">
              Country
              <select
                value={country}
                onChange={(e) => {
                  const nextC = LOCATION_DIRECTORY.find((c) => c.name === e.target.value) ?? LOCATION_DIRECTORY[0];
                  setCountry(nextC.name);
                  setStateName(nextC.states[0].name);
                  setCityName(nextC.states[0].cities[0].name);
                  setSelected(new Set());
                }}
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-2.5 text-xs font-normal"
              >
                {LOCATION_DIRECTORY.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold text-ink">
              State
              <select
                value={stateName}
                onChange={(e) => {
                  const nextS = countryObj.states.find((s) => s.name === e.target.value) ?? countryObj.states[0];
                  setStateName(nextS.name);
                  setCityName(nextS.cities[0].name);
                  setSelected(new Set());
                }}
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-2.5 text-xs font-normal"
              >
                {countryObj.states.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold text-ink">
              City
              <select
                value={cityName}
                onChange={(e) => {
                  setCityName(e.target.value);
                  setSelected(new Set());
                }}
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-2.5 text-xs font-normal"
              >
                {stateObj.cities.map((ct) => (
                  <option key={ct.name} value={ct.name}>
                    {ct.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter by pincode or locality..."
                className="h-9 w-full rounded-xl border border-line bg-white pl-8 pr-3 text-xs"
              />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelected(new Set(visible.map((v) => v.pincode)))}
                className="font-semibold text-brand-700 hover:underline"
              >
                Select All ({visible.length})
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="font-semibold text-muted hover:underline"
              >
                Clear
              </button>
            </div>
          </div>

          {loading ? (
            <p className="py-6 text-center text-xs text-muted">Loading pincodes for {cityName}...</p>
          ) : (
            <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
              {visible.map((item) => {
                const checked = selected.has(item.pincode);
                return (
                  <button
                    key={item.pincode}
                    type="button"
                    onClick={() => toggle(item.pincode)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      checked ? "border-brand-700 bg-brand-50" : "border-line bg-white hover:bg-canvas"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-ink">{item.pincode}</p>
                      <p className="truncate text-[11px] text-muted">{item.area}</p>
                    </div>
                    <span
                      className={`grid size-5 shrink-0 place-items-center rounded-md border ${
                        checked ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-canvas"
                      }`}
                    >
                      {checked ? <Check className="size-3" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-canvas px-5 py-3.5">
          <span className="text-xs font-semibold text-muted">{selected.size} pincode(s) selected</span>
          <button
            type="button"
            disabled={selected.size === 0}
            onClick={() => {
              onApply(cityName, [...selected]);
              onClose();
            }}
            className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-40"
          >
            Add Selected to Delivery Areas
          </button>
        </div>
      </div>
    </div>
  );
}
