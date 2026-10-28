"use client";

import { useFmt } from "@/components/ui/format";
import { useMemo, useState } from "react";
import {
  Calendar,
  Clock,
  Compass,
  Edit2,
  FileText,
  MapPin,
  PartyPopper,
  Plus,
  Truck as TruckIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { downloadCsv, ExportButton, ListPager, ListToolbar, useListView } from "@/components/ui/list-kit";
import {
  saveEventAction,
  saveLocationAction,
  saveScheduleAction,
  saveTruckAction,
} from "./actions";

export type TruckRow = {
  id: string;
  name: string;
  registrationNumber: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
};

export type LocationRow = {
  id: string;
  name: string;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  defaultFeePaise: number;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
};

export type ScheduleRow = {
  id: string;
  truckId: string;
  truckName: string;
  locationId: string;
  locationName: string;
  locationAddress: string | null;
  eventId: string | null;
  day: string;
  opensAt: string;
  closesAt: string;
  status: "planned" | "confirmed" | "cancelled" | "completed";
  travelKm: number | null;
  notes: string | null;
  createdAt: Date;
};

export type EventRow = {
  id: string;
  name: string;
  kind: "public_event" | "private_catering" | "festival" | "market";
  locationId: string | null;
  locationName: string | null;
  startsAt: Date;
  endsAt: Date;
  organizerName: string | null;
  organizerPhone: string | null;
  organizerEmail: string | null;
  participationFeePaise: number;
  expectedGuests: number | null;
  status: "inquiry" | "quoted" | "confirmed" | "completed" | "cancelled";
  notes: string | null;
  booking?: {
    id: string;
    contractValuePaise: number;
    depositDuePaise: number;
    depositPaidPaise: number;
    balancePaidPaise: number;
    dueOn: string | null;
  } | null;
};

export function LocationManager({
  trucks,
  locations,
  schedules,
  events,
  canManage,
}: {
  trucks: TruckRow[];
  locations: LocationRow[];
  schedules: ScheduleRow[];
  events: EventRow[];
  canManage: boolean;
}) {
  const fmt = useFmt();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"fleet" | "locations" | "routes" | "events">("fleet");
  const stopView = useListView(schedules, {
    getId: (s) => s.id,
    searchText: (s) => [s.truckName, s.locationName, s.locationAddress, s.notes].filter(Boolean).join(" "),
    filters: {
      status: (s, v) => s.status === v,
      truck: (s, v) => s.truckId === v,
      location: (s, v) => s.locationId === v,
      month: (s, v) => s.day.startsWith(v),
    },
    sorts: {
      day: (a, b) => a.day.localeCompare(b.day) || a.opensAt.localeCompare(b.opensAt),
      truck: (a, b) => a.truckName.localeCompare(b.truckName),
    },
    defaultSort: "day",
  });
  const stopMonths = [...new Set(schedules.map((s) => s.day.slice(0, 7)))].sort().reverse();
  const eventView = useListView(events, {
    getId: (e) => e.id,
    searchText: (e) => [e.name, e.locationName, e.organizerName, e.organizerPhone, e.organizerEmail, e.notes].filter(Boolean).join(" "),
    filters: {
      status: (e, v) => e.status === v,
      kind: (e, v) => e.kind === v,
      balance: (e, v) => {
        const b = e.booking;
        const due = b ? b.contractValuePaise - b.depositPaidPaise - b.balancePaidPaise : 0;
        return v === "due" ? due > 0 : due <= 0;
      },
    },
    sorts: {
      starts: (a, b) => +new Date(a.startsAt) - +new Date(b.startsAt),
      value: (a, b) => (a.booking?.contractValuePaise ?? 0) - (b.booking?.contractValuePaise ?? 0),
      name: (a, b) => a.name.localeCompare(b.name),
    },
    defaultSort: "starts",
  });

  // Modals
  const [truckModalOpen, setTruckModalOpen] = useState(false);
  const [editingTruck, setEditingTruck] = useState<TruckRow | null>(null);
  const [truckName, setTruckName] = useState("");
  const [truckReg, setTruckReg] = useState("");
  const [truckNotes, setTruckNotes] = useState("");
  const [truckActive, setTruckActive] = useState(true);

  const [locModalOpen, setLocModalOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<LocationRow | null>(null);
  const [locName, setLocName] = useState("");
  const [locAddress, setLocAddress] = useState("");
  const [locLat, setLocLat] = useState("");
  const [locLng, setLocLng] = useState("");
  const [locFeeRs, setLocFeeRs] = useState("0");
  const [locNotes, setLocNotes] = useState("");
  const [locActive, setLocActive] = useState(true);

  const [schedModalOpen, setSchedModalOpen] = useState(false);
  const [schedTruckId, setSchedTruckId] = useState(trucks[0]?.id || "");
  const [schedLocId, setSchedLocId] = useState(locations[0]?.id || "");
  const [schedDay, setSchedDay] = useState(new Date().toISOString().slice(0, 10));
  const [schedOpensAt, setSchedOpensAt] = useState("11:00");
  const [schedClosesAt, setSchedClosesAt] = useState("23:00");
  const [schedTravelKm, setSchedTravelKm] = useState("");
  const [schedStatus, setSchedStatus] = useState<"planned" | "confirmed" | "completed" | "cancelled">("planned");

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventRow | null>(null);
  const [eventName, setEventName] = useState("");
  const [eventKind, setEventKind] = useState<"public_event" | "private_catering" | "festival" | "market">("public_event");
  const [eventLocId, setEventLocId] = useState("");
  const [eventStartsAt, setEventStartsAt] = useState("");
  const [eventEndsAt, setEventEndsAt] = useState("");
  const [eventOrganizer, setEventOrganizer] = useState("");
  const [eventPhone, setEventPhone] = useState("");
  const [eventEmail, setEventEmail] = useState("");
  const [eventFeeRs, setEventFeeRs] = useState("0");
  const [eventGuests, setEventGuests] = useState("");
  const [eventStatus, setEventStatus] = useState<"inquiry" | "quoted" | "confirmed" | "completed" | "cancelled">("inquiry");
  const [eventContractRs, setEventContractRs] = useState("");
  const [eventDepositDueRs, setEventDepositDueRs] = useState("");
  const [eventDepositPaidRs, setEventDepositPaidRs] = useState("");
  const [eventBalancePaidRs, setEventBalancePaidRs] = useState("");

  const { run: runSaveTruck, pending: savingTruck } = useAction(saveTruckAction, {
    onSuccess: () => {
      setTruckModalOpen(false);
      toast({ tone: "success", message: "Truck fleet updated." });
    },
  });

  const { run: runSaveLoc, pending: savingLoc } = useAction(saveLocationAction, {
    onSuccess: () => {
      setLocModalOpen(false);
      toast({ tone: "success", message: "Location saved." });
    },
  });

  const { run: runSaveSched, pending: savingSched } = useAction(saveScheduleAction, {
    onSuccess: () => {
      setSchedModalOpen(false);
      toast({ tone: "success", message: "Route schedule saved." });
    },
  });

  const { run: runSaveEvent, pending: savingEvent } = useAction(saveEventAction, {
    onSuccess: () => {
      setEventModalOpen(false);
      toast({ tone: "success", message: "Event & catering booking saved." });
    },
  });

  const openNewTruck = () => {
    setEditingTruck(null);
    setTruckName("");
    setTruckReg("");
    setTruckNotes("");
    setTruckActive(true);
    setTruckModalOpen(true);
  };

  const openEditTruck = (t: TruckRow) => {
    setEditingTruck(t);
    setTruckName(t.name);
    setTruckReg(t.registrationNumber || "");
    setTruckNotes(t.notes || "");
    setTruckActive(t.isActive);
    setTruckModalOpen(true);
  };

  const handleSaveTruck = () => {
    if (!truckName.trim()) return;
    runSaveTruck({
      id: editingTruck?.id,
      name: truckName.trim(),
      registrationNumber: truckReg.trim() || null,
      notes: truckNotes.trim() || null,
      isActive: truckActive,
    });
  };

  const openNewLoc = () => {
    setEditingLoc(null);
    setLocName("");
    setLocAddress("");
    setLocLat("");
    setLocLng("");
    setLocFeeRs("0");
    setLocNotes("");
    setLocActive(true);
    setLocModalOpen(true);
  };

  const openEditLoc = (l: LocationRow) => {
    setEditingLoc(l);
    setLocName(l.name);
    setLocAddress(l.address || "");
    setLocLat(l.latitude || "");
    setLocLng(l.longitude || "");
    setLocFeeRs((l.defaultFeePaise / 100).toString());
    setLocNotes(l.notes || "");
    setLocActive(l.isActive);
    setLocModalOpen(true);
  };

  const handleSaveLoc = () => {
    if (!locName.trim()) return;
    runSaveLoc({
      id: editingLoc?.id,
      name: locName.trim(),
      address: locAddress.trim() || null,
      latitude: locLat.trim() || null,
      longitude: locLng.trim() || null,
      defaultFeePaise: Math.round((parseFloat(locFeeRs) || 0) * 100),
      notes: locNotes.trim() || null,
      isActive: locActive,
    });
  };

  const handleSaveSched = () => {
    if (!schedTruckId || !schedLocId || !schedDay) return;
    runSaveSched({
      truckId: schedTruckId,
      locationId: schedLocId,
      day: schedDay,
      opensAt: schedOpensAt.trim(),
      closesAt: schedClosesAt.trim(),
      travelKm: schedTravelKm ? parseFloat(schedTravelKm) : null,
      status: schedStatus,
    });
  };

  const openNewEvent = () => {
    setEditingEvent(null);
    setEventName("");
    setEventKind("public_event");
    setEventLocId("");
    setEventStartsAt(new Date().toISOString().slice(0, 16));
    setEventEndsAt(new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16));
    setEventOrganizer("");
    setEventPhone("");
    setEventEmail("");
    setEventFeeRs("0");
    setEventGuests("");
    setEventStatus("inquiry");
    setEventContractRs("");
    setEventDepositDueRs("");
    setEventDepositPaidRs("");
    setEventBalancePaidRs("");
    setEventModalOpen(true);
  };

  const handleSaveEvent = () => {
    if (!eventName.trim() || !eventStartsAt || !eventEndsAt) return;
    runSaveEvent({
      id: editingEvent?.id,
      name: eventName.trim(),
      kind: eventKind,
      locationId: eventLocId || null,
      startsAt: new Date(eventStartsAt),
      endsAt: new Date(eventEndsAt),
      organizerName: eventOrganizer.trim() || null,
      organizerPhone: eventPhone.trim() || null,
      organizerEmail: eventEmail.trim() || null,
      participationFeePaise: Math.round((parseFloat(eventFeeRs) || 0) * 100),
      expectedGuests: eventGuests ? parseInt(eventGuests, 10) : null,
      status: eventStatus,
      contractValuePaise: eventContractRs ? Math.round(parseFloat(eventContractRs) * 100) : undefined,
      depositDuePaise: eventDepositDueRs ? Math.round(parseFloat(eventDepositDueRs) * 100) : undefined,
      depositPaidPaise: eventDepositPaidRs ? Math.round(parseFloat(eventDepositPaidRs) * 100) : undefined,
      balancePaidPaise: eventBalancePaidRs ? Math.round(parseFloat(eventBalancePaidRs) * 100) : undefined,
    });
  };

  const activeTruckCount = useMemo(() => trucks.filter((t) => t.isActive).length, [trucks]);
  const activeLocCount = useMemo(() => locations.filter((l) => l.isActive).length, [locations]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Locations, Fleet & Events</h1>
          <p className="text-sm text-muted">
            Manage food trucks, daily service spots, route schedules, and catering contracts.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            {activeTab === "fleet" && (
              <Button size="sm" variant="primary" onClick={openNewTruck}>
                <Plus className="h-4 w-4 mr-1.5" />
                Add Truck
              </Button>
            )}
            {activeTab === "locations" && (
              <Button size="sm" variant="primary" onClick={openNewLoc}>
                <Plus className="h-4 w-4 mr-1.5" />
                Add Location
              </Button>
            )}
            {activeTab === "routes" && (
              <Button size="sm" variant="primary" onClick={() => setSchedModalOpen(true)}>
                <Plus className="h-4 w-4 mr-1.5" />
                Schedule Stop
              </Button>
            )}
            {activeTab === "events" && (
              <Button size="sm" variant="primary" onClick={openNewEvent}>
                <Plus className="h-4 w-4 mr-1.5" />
                Add Event / Booking
              </Button>
            )}
          </div>
        )}
      </div>

      {/* KPI Overview */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Active Trucks</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{activeTruckCount} / {trucks.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-lime-50 text-lime-700">
              <TruckIcon className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Saved Locations</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{activeLocCount}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700">
              <MapPin className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Scheduled Stops</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{schedules.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
              <Calendar className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Events & Catering</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{events.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-700">
              <PartyPopper className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-6 overflow-x-auto border-b border-line text-sm font-medium [scrollbar-width:none]">
        <button
          onClick={() => setActiveTab("fleet")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "fleet"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <TruckIcon className="h-4 w-4" />
          Fleet & Trucks ({trucks.length})
        </button>
        <button
          onClick={() => setActiveTab("locations")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "locations"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <MapPin className="h-4 w-4" />
          Service Locations ({locations.length})
        </button>
        <button
          onClick={() => setActiveTab("routes")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "routes"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Compass className="h-4 w-4" />
          Route Schedules ({schedules.length})
        </button>
        <button
          onClick={() => setActiveTab("events")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "events"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <PartyPopper className="h-4 w-4" />
          Events & Catering ({events.length})
        </button>
      </div>

      {/* TAB 1: FLEET & TRUCKS */}
      {activeTab === "fleet" && (
        <Card>
          <CardHeader
            title="Food Truck Fleet"
            description="Vehicle registration, operating status, and assigned inventory."
          />
          <CardBody className="p-0">
            {trucks.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No trucks registered yet.</div>
            ) : (
              <div className="divide-y divide-line">
                {trucks.map((t) => (
                  <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="p-2 rounded-lg bg-lime-50 text-lime-800">
                        <TruckIcon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{t.name}</span>
                          <Badge tone={t.isActive ? "green" : "neutral"}>
                            {t.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted font-mono mt-0.5">
                          Plate: {t.registrationNumber || "No registration set"}
                          {t.notes && <span className="ml-2 text-ink">• {t.notes}</span>}
                        </p>
                      </div>
                    </div>
                    {canManage && (
                      <Button size="sm" variant="ghost" onClick={() => openEditTruck(t)}>
                        <Edit2 className="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* TAB 2: LOCATIONS */}
      {activeTab === "locations" && (
        <Card>
          <CardHeader
            title="Service Stops & Kitchens"
            description="Physical parking spots, tech parks, commissary base kitchens, and permit rates."
          />
          <CardBody className="p-0">
            {locations.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No locations configured yet.</div>
            ) : (
              <div className="divide-y divide-line">
                {locations.map((l) => (
                  <div key={l.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="p-2 rounded-lg bg-blue-50 text-blue-800">
                        <MapPin className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{l.name}</span>
                          <Badge tone={l.isActive ? "green" : "neutral"}>
                            {l.isActive ? "Active Spot" : "Inactive"}
                          </Badge>
                          {l.defaultFeePaise > 0 && (
                            <Badge tone="amber">
                              Fee: ₹{(l.defaultFeePaise / 100).toFixed(0)}/day
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {l.address || "Address not specified"}
                          {l.latitude && l.longitude && (
                            <span className="ml-2 font-mono text-ink">
                              ({l.latitude}, {l.longitude})
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    {canManage && (
                      <Button size="sm" variant="ghost" onClick={() => openEditLoc(l)}>
                        <Edit2 className="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* TAB 3: ROUTE SCHEDULES */}
      {activeTab === "routes" && (
        <Card>
          <CardHeader
            title="Scheduled Route Stops"
            description="Daily deployment plan: where each truck will be stationed and trading hours."
          />
          <ListToolbar
            view={stopView}
            placeholder="Search truck, location, notes…"
            filters={[
              { key: "status", label: "Status", options: [{ value: "planned", label: "Planned" }, { value: "confirmed", label: "Confirmed" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }] },
              { key: "truck", label: "Truck", options: trucks.map((t) => ({ value: t.id, label: t.name })) },
              { key: "location", label: "Location", options: locations.map((l) => ({ value: l.id, label: l.name })) },
              { key: "month", label: "Month", options: stopMonths.map((m) => ({ value: m, label: m })) },
            ]}
            sorts={[
              { key: "day", label: "Day" },
              { key: "truck", label: "Truck" },
            ]}
          >
            <ExportButton
              onClick={() =>
                downloadCsv(
                  `route-stops-${new Date().toISOString().slice(0, 10)}.csv`,
                  ["Day", "Opens", "Closes", "Truck", "Location", "Address", "Status", "Travel km", "Notes"],
                  stopView.filtered.map((s) => [s.day, s.opensAt, s.closesAt, s.truckName, s.locationName, s.locationAddress, s.status, s.travelKm, s.notes]),
                )
              }
            />
          </ListToolbar>
          <CardBody className="p-0">
            {stopView.filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">{schedules.length ? "No stops match these filters." : "No scheduled stops planned."}</div>
            ) : (
              <div className="divide-y divide-line">
                {stopView.visible.map((s) => (
                  <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                      <div className="p-2.5 rounded-lg bg-lime-50 text-lime-800 flex flex-col items-center">
                        <Calendar className="h-4 w-4" />
                        <span className="text-[10px] font-mono mt-0.5">{s.day}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{s.truckName}</span>
                          <span className="text-muted">→</span>
                          <span className="font-semibold text-brand-700">{s.locationName}</span>
                          <Badge
                            tone={
                              s.status === "confirmed"
                                ? "green"
                                : s.status === "completed"
                                ? "blue"
                                : s.status === "cancelled"
                                ? "red"
                                : "amber"
                            }
                          >
                            {s.status.toUpperCase()}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{s.opensAt} - {s.closesAt}</span>
                          {s.travelKm && <span>• Travel: {s.travelKm} km</span>}
                          {s.locationAddress && <span>• {s.locationAddress}</span>}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
          <ListPager view={stopView} />
        </Card>
      )}

      {/* TAB 4: EVENTS & CATERING */}
      {activeTab === "events" && (
        <Card>
          <CardHeader
            title="Events & Catering Bookings"
            description="Corporate lunches, private wedding catering, festivals, and deposit balance tracking."
          />
          <ListToolbar
            view={eventView}
            placeholder="Search event, organiser, phone…"
            filters={[
              { key: "status", label: "Status", options: [{ value: "inquiry", label: "Inquiry" }, { value: "quoted", label: "Quoted" }, { value: "confirmed", label: "Confirmed" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }] },
              { key: "kind", label: "Type", options: [{ value: "public_event", label: "Public event" }, { value: "private_catering", label: "Private catering" }, { value: "festival", label: "Festival" }, { value: "market", label: "Market" }] },
              { key: "balance", label: "Balance", options: [{ value: "due", label: "Balance due" }, { value: "settled", label: "Settled / no booking" }] },
            ]}
            sorts={[
              { key: "starts", label: "Date" },
              { key: "value", label: "Contract value" },
              { key: "name", label: "Name" },
            ]}
          >
            <ExportButton
              onClick={() =>
                downloadCsv(
                  `events-${new Date().toISOString().slice(0, 10)}.csv`,
                  ["Event", "Type", "Status", "Starts", "Ends", "Location", "Organiser", "Phone", "Email", "Guests", "Contract (Rs)", "Paid (Rs)"],
                  eventView.filtered.map((e) => [e.name, e.kind, e.status, new Date(e.startsAt).toISOString(), new Date(e.endsAt).toISOString(), e.locationName, e.organizerName, e.organizerPhone, e.organizerEmail, e.expectedGuests, e.booking ? (e.booking.contractValuePaise / 100).toFixed(2) : "", e.booking ? ((e.booking.depositPaidPaise + e.booking.balancePaidPaise) / 100).toFixed(2) : ""]),
                )
              }
            />
          </ListToolbar>
          <CardBody className="p-0">
            {eventView.filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">{events.length ? "No events match these filters." : "No events or catering bookings found."}</div>
            ) : (
              <div className="divide-y divide-line">
                {eventView.visible.map((e) => {
                  const b = e.booking;
                  const contractRs = b ? b.contractValuePaise / 100 : 0;
                  const paidRs = b ? (b.depositPaidPaise + b.balancePaidPaise) / 100 : 0;
                  const balanceDueRs = Math.max(0, contractRs - paidRs);

                  return (
                    <div key={e.id} className="p-4 hover:bg-surface-subtle transition-colors space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <PartyPopper className="h-5 w-5 text-purple-600" />
                          <span className="font-semibold text-ink text-base">{e.name}</span>
                          <Badge tone="violet">{e.kind.replace("_", " ").toUpperCase()}</Badge>
                          <Badge
                            tone={
                              e.status === "confirmed"
                                ? "green"
                                : e.status === "completed"
                                ? "blue"
                                : e.status === "cancelled"
                                ? "red"
                                : "amber"
                            }
                          >
                            {e.status.toUpperCase()}
                          </Badge>
                        </div>
                        <div className="text-right">
                          {contractRs > 0 ? (
                            <div>
                              <p className="text-sm font-bold text-ink">Contract: ₹{contractRs.toLocaleString("en-IN")}</p>
                              <p className="text-xs font-semibold text-lime-700">
                                Paid: ₹{paidRs.toLocaleString("en-IN")}
                                {balanceDueRs > 0 && <span className="text-red-600 ml-1.5">(Due: ₹{balanceDueRs.toLocaleString("en-IN")})</span>}
                              </p>
                            </div>
                          ) : (
                            e.participationFeePaise > 0 && (
                              <p className="text-xs font-semibold text-muted">
                                Stall Fee: ₹{(e.participationFeePaise / 100).toLocaleString("en-IN")}
                              </p>
                            )
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                        <span>📅 {fmt.dateTime(e.startsAt)} - {fmt.time(e.endsAt)}</span>
                        {e.locationName && <span>📍 {e.locationName}</span>}
                        {e.expectedGuests && <span>👥 ~{e.expectedGuests} Guests</span>}
                        {e.organizerName && <span>👤 Contact: {e.organizerName} {e.organizerPhone && `(${e.organizerPhone})`}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
          <ListPager view={eventView} />
        </Card>
      )}

      {/* Truck Modal */}
      <Dialog
        open={truckModalOpen}
        onClose={() => setTruckModalOpen(false)}
        title={editingTruck ? "Edit Food Truck" : "Register New Food Truck"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setTruckModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveTruck} disabled={savingTruck || !truckName.trim()}>
              {savingTruck ? "Saving..." : "Save Truck"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Truck Identifier Name *</label>
            <input
              type="text"
              placeholder="e.g. Truck #1 - HSR Layout"
              value={truckName}
              onChange={(e) => setTruckName(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Registration / Plate Number</label>
            <input
              type="text"
              placeholder="e.g. KA-01-EQ-9876"
              value={truckReg}
              onChange={(e) => setTruckReg(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Notes</label>
            <input
              type="text"
              placeholder="e.g. Fitted with 10kVA Silent Generator and 2 Fryers"
              value={truckNotes}
              onChange={(e) => setTruckNotes(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={truckActive}
              onChange={(e) => setTruckActive(e.target.checked)}
              className="rounded border-line"
            />
            Vehicle is currently active in fleet
          </label>
        </div>
      </Dialog>

      {/* Location Modal */}
      <Dialog
        open={locModalOpen}
        onClose={() => setLocModalOpen(false)}
        title={editingLoc ? "Edit Service Location" : "Add Service Location"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setLocModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveLoc} disabled={savingLoc || !locName.trim()}>
              {savingLoc ? "Saving..." : "Save Location"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Location Name *</label>
            <input
              type="text"
              placeholder="e.g. Manyata Tech Park Gate 4"
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Address</label>
            <input
              type="text"
              placeholder="Full physical street address"
              value={locAddress}
              onChange={(e) => setLocAddress(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Latitude</label>
              <input
                type="text"
                placeholder="12.9716"
                value={locLat}
                onChange={(e) => setLocLat(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Longitude</label>
              <input
                type="text"
                placeholder="77.5946"
                value={locLng}
                onChange={(e) => setLocLng(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Parking Fee (₹/day)</label>
              <input
                type="number"
                placeholder="0"
                value={locFeeRs}
                onChange={(e) => setLocFeeRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Notes</label>
            <input
              type="text"
              placeholder="e.g. Park behind block G, 3-phase power point available"
              value={locNotes}
              onChange={(e) => setLocNotes(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={locActive}
              onChange={(e) => setLocActive(e.target.checked)}
              className="rounded border-line"
            />
            Location is active for trading
          </label>
        </div>
      </Dialog>

      {/* Schedule Modal */}
      <Dialog
        open={schedModalOpen}
        onClose={() => setSchedModalOpen(false)}
        title="Schedule Truck Deployment Stop"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSchedModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveSched} disabled={savingSched || !schedTruckId || !schedLocId}>
              {savingSched ? "Saving..." : "Schedule Stop"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Assign Truck *</label>
              <select
                value={schedTruckId}
                onChange={(e) => setSchedTruckId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Trading Location *</label>
              <select
                value={schedLocId}
                onChange={(e) => setSchedLocId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Date *</label>
              <input
                type="date"
                value={schedDay}
                onChange={(e) => setSchedDay(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Opens At *</label>
              <input
                type="text"
                placeholder="11:00"
                value={schedOpensAt}
                onChange={(e) => setSchedOpensAt(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Closes At *</label>
              <input
                type="text"
                placeholder="23:00"
                value={schedClosesAt}
                onChange={(e) => setSchedClosesAt(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Estimated Travel (Km)</label>
              <input
                type="number"
                placeholder="14.5"
                value={schedTravelKm}
                onChange={(e) => setSchedTravelKm(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Status</label>
              <select
                value={schedStatus}
                onChange={(e) => setSchedStatus(e.target.value as "planned" | "confirmed" | "completed" | "cancelled")}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              >
                <option value="planned">Planned</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Event Modal */}
      <Dialog
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEvent ? "Edit Event / Catering Booking" : "New Event / Catering Booking"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEventModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveEvent} disabled={savingEvent || !eventName.trim()}>
              {savingEvent ? "Saving..." : "Save Event"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Event / Booking Name *</label>
              <input
                type="text"
                placeholder="e.g. Infosys Campus Food Fest"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Event Type *</label>
              <select
                value={eventKind}
                onChange={(e) => setEventKind(e.target.value as "public_event" | "private_catering" | "festival" | "market")}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="public_event">Public Community Event</option>
                <option value="private_catering">Private Catering (Wedding/Corporate)</option>
                <option value="festival">Music / Food Festival</option>
                <option value="market">Weekend Flea Market</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Starts At *</label>
              <input
                type="datetime-local"
                value={eventStartsAt}
                onChange={(e) => setEventStartsAt(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Ends At *</label>
              <input
                type="datetime-local"
                value={eventEndsAt}
                onChange={(e) => setEventEndsAt(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Organizer Contact Name</label>
              <input
                type="text"
                placeholder="e.g. Priya Sharma"
                value={eventOrganizer}
                onChange={(e) => setEventOrganizer(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Phone</label>
              <input
                type="text"
                placeholder="+91 98765 43210"
                value={eventPhone}
                onChange={(e) => setEventPhone(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Expected Guests</label>
              <input
                type="number"
                placeholder="250"
                value={eventGuests}
                onChange={(e) => setEventGuests(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>

          {/* Catering Contract & Deposit Tracking */}
          <div className="p-3 bg-surface-subtle border border-line rounded-lg space-y-3">
            <p className="text-xs font-bold text-ink flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-purple-600" />
              Catering Contract & Deposit Breakdown
            </p>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-[11px] text-muted mb-1">Contract Value (₹)</label>
                <input
                  type="number"
                  placeholder="50000"
                  value={eventContractRs}
                  onChange={(e) => setEventContractRs(e.target.value)}
                  className="w-full rounded border border-line px-2 py-1 text-xs bg-surface font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Deposit Due (₹)</label>
                <input
                  type="number"
                  placeholder="20000"
                  value={eventDepositDueRs}
                  onChange={(e) => setEventDepositDueRs(e.target.value)}
                  className="w-full rounded border border-line px-2 py-1 text-xs bg-surface"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Deposit Paid (₹)</label>
                <input
                  type="number"
                  placeholder="20000"
                  value={eventDepositPaidRs}
                  onChange={(e) => setEventDepositPaidRs(e.target.value)}
                  className="w-full rounded border border-line px-2 py-1 text-xs bg-surface text-lime-700 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Balance Paid (₹)</label>
                <input
                  type="number"
                  placeholder="30000"
                  value={eventBalancePaidRs}
                  onChange={(e) => setEventBalancePaidRs(e.target.value)}
                  className="w-full rounded border border-line px-2 py-1 text-xs bg-surface text-lime-700 font-semibold"
                />
              </div>
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
