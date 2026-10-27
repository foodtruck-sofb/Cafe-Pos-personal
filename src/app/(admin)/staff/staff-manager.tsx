"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  Edit2,
  LogOut,
  Plus,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { BulkBar, BulkButton, downloadCsv, ExportButton, ListPager, ListToolbar, SelectPageCheckbox, SelectRowCheckbox, useListView } from "@/components/ui/list-kit";
import {
  clockInAction,
  clockOutAction,
  bulkDecideAttendanceAction,
  decideAttendanceAction,
  saveShiftAction,
  saveStaffProfileAction,
} from "./actions";

export type StaffMember = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: "active" | "suspended" | "invited";
  isOwner: boolean;
  jobTitle: string | null;
  payType: "hourly" | "daily" | "monthly" | null;
  payRatePaise: number | null;
  overtimeAfterMinutes: number | null;
  overtimeMultiplierBps: number | null;
  emergencyContact: string | null;
  joinedOn: string | null;
  notes: string | null;
  roles: string[];
  createdAt: Date;
};

export type ShiftRow = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  truckId: string | null;
  truckName: string | null;
  locationId: string | null;
  locationName: string | null;
  startsAt: Date;
  endsAt: Date;
  role: string | null;
  notes: string | null;
  status: "scheduled" | "cancelled";
  createdAt: Date;
};

export type AttendanceRow = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  shiftId: string | null;
  clockInAt: Date;
  clockOutAt: Date | null;
  breakMinutes: number;
  source: "self" | "manager";
  status: "open" | "submitted" | "approved" | "rejected";
  approvedById: string | null;
  notes: string | null;
  createdAt: Date;
};

export type TruckOption = {
  id: string;
  name: string;
};

export type LocationOption = {
  id: string;
  name: string;
};

export function StaffManager({
  staff,
  shifts,
  attendance,
  trucks,
  locations,
  currentUserId,
  canManage,
}: {
  staff: StaffMember[];
  shifts: ShiftRow[];
  attendance: AttendanceRow[];
  trucks: TruckOption[];
  locations: LocationOption[];
  currentUserId: string;
  canManage: boolean;
}) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"roster" | "shifts" | "attendance">("roster");

  // Profile Edit Dialog
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [jobTitle, setJobTitle] = useState("");
  const [payType, setPayType] = useState<"hourly" | "daily" | "monthly">("hourly");
  const [payRateRs, setPayRateRs] = useState("");
  const [overtimeMinutes, setOvertimeMinutes] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [joinedOn, setJoinedOn] = useState("");
  const [staffNotes, setStaffNotes] = useState("");

  // Shift Modal
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftUserId, setShiftUserId] = useState(staff[0]?.id || "");
  const [shiftTruckId, setShiftTruckId] = useState("");
  const [shiftLocId, setShiftLocId] = useState("");
  const [shiftStartsAt, setShiftStartsAt] = useState("");
  const [shiftEndsAt, setShiftEndsAt] = useState("");
  const [shiftRole, setShiftRole] = useState("Kitchen Chef");
  const [shiftNotes, setShiftNotes] = useState("");

  // Clock Out Dialog
  const [clockOutModalOpen, setClockOutModalOpen] = useState(false);
  const [selectedAttendance, setSelectedAttendance] = useState<AttendanceRow | null>(null);
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [clockOutNotes, setClockOutNotes] = useState("");

  const { run: runSaveProfile, pending: savingProfile } = useAction(saveStaffProfileAction, {
    onSuccess: () => {
      setProfileModalOpen(false);
      toast({ tone: "success", message: "Staff wage profile updated." });
    },
  });

  const { run: runSaveShift, pending: savingShift } = useAction(saveShiftAction, {
    onSuccess: () => {
      setShiftModalOpen(false);
      toast({ tone: "success", message: "Shift schedule created." });
    },
  });

  const { run: runClockIn, pending: clockingIn } = useAction(clockInAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Clock-in recorded successfully." });
    },
  });

  const { run: runClockOut, pending: clockingOut } = useAction(clockOutAction, {
    onSuccess: () => {
      setClockOutModalOpen(false);
      toast({ tone: "success", message: "Clock-out submitted." });
    },
  });

  const { run: runDecideAttendance, pending: deciding } = useAction(decideAttendanceAction, {
    onSuccess: (data) => {
      toast({ tone: "success", message: `Timecard marked as ${data?.status}.` });
    },
  });

  const roster = useListView(staff, {
    getId: (m) => m.id,
    searchText: (m) => [m.name, m.email, m.phone, m.jobTitle, ...m.roles].filter(Boolean).join(" "),
    filters: {
      status: (m, v) => m.status === v,
      role: (m, v) => m.roles.includes(v),
      pay: (m, v) => (v === "none" ? !m.payRatePaise : m.payType === v),
    },
    sorts: {
      name: (a, b) => a.name.localeCompare(b.name),
      rate: (a, b) => (a.payRatePaise ?? 0) - (b.payRatePaise ?? 0),
      joined: (a, b) => (a.joinedOn ?? "").localeCompare(b.joinedOn ?? ""),
    },
    defaultSort: "name",
    defaultDir: "asc",
  });
  const roleNames = [...new Set(staff.flatMap((m) => m.roles))].sort();
  const exportStaff = (rows: StaffMember[]) =>
    downloadCsv(
      `staff-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Name", "Email", "Phone", "Job title", "Roles", "Status", "Pay type", "Pay rate (Rs)", "Joined", "Emergency contact"],
      rows.map((m) => [m.name, m.email, m.phone, m.jobTitle, m.roles.join("; "), m.status, m.payType, m.payRatePaise ? (m.payRatePaise / 100).toFixed(2) : "", m.joinedOn, m.emergencyContact]),
    );

  const netHours = (a: AttendanceRow) => (a.clockOutAt ? (new Date(a.clockOutAt).getTime() - new Date(a.clockInAt).getTime()) / 3600000 - a.breakMinutes / 60 : 0);
  const timecards = useListView(attendance, {
    getId: (a) => a.id,
    searchText: (a) => [a.userName, a.userEmail, a.notes].filter(Boolean).join(" "),
    filters: {
      status: (a, v) => (v === "open" ? !a.clockOutAt : a.status === v && !!a.clockOutAt),
      person: (a, v) => a.userId === v,
      month: (a, v) => new Date(a.clockInAt).toISOString().startsWith(v),
    },
    sorts: {
      clockIn: (a, b) => +new Date(a.clockInAt) - +new Date(b.clockInAt),
      hours: (a, b) => netHours(a) - netHours(b),
      name: (a, b) => a.userName.localeCompare(b.userName),
    },
    defaultSort: "clockIn",
  });
  const cardMonths = [...new Set(attendance.map((a) => new Date(a.clockInAt).toISOString().slice(0, 7)))].sort().reverse();
  const exportTimecards = (rows: AttendanceRow[]) =>
    downloadCsv(
      `timecards-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Name", "Email", "Clock in", "Clock out", "Break (min)", "Net hours", "Status", "Source", "Notes"],
      rows.map((a) => [a.userName, a.userEmail, new Date(a.clockInAt).toISOString(), a.clockOutAt ? new Date(a.clockOutAt).toISOString() : "", a.breakMinutes, netHours(a).toFixed(2), a.clockOutAt ? a.status : "open", a.source, a.notes]),
    );
  const submittedCards = timecards.selectedRows.filter((a) => a.status === "submitted" && a.clockOutAt).map((a) => a.id);
  const { run: runBulkDecide, pending: bulkDeciding } = useAction(bulkDecideAttendanceAction, {
    onSuccess: (n) => {
      timecards.clearSelection();
      toast({ tone: "success", message: `${n ?? 0} timecard(s) updated.` });
    },
  });

  // Check if current logged-in user is currently clocked in
  const myActiveClockIn = useMemo(
    () => attendance.find((a) => a.userId === currentUserId && a.clockOutAt === null),
    [attendance, currentUserId],
  );

  const openEditProfile = (s: StaffMember) => {
    setSelectedStaff(s);
    setJobTitle(s.jobTitle || "");
    setPayType(s.payType || "hourly");
    setPayRateRs(s.payRatePaise ? (s.payRatePaise / 100).toString() : "0");
    setOvertimeMinutes(s.overtimeAfterMinutes ? s.overtimeAfterMinutes.toString() : "480");
    setEmergencyContact(s.emergencyContact || "");
    setJoinedOn(s.joinedOn || "");
    setStaffNotes(s.notes || "");
    setProfileModalOpen(true);
  };

  const handleSaveProfile = () => {
    if (!selectedStaff) return;
    runSaveProfile({
      userId: selectedStaff.id,
      jobTitle: jobTitle.trim() || null,
      payType,
      payRatePaise: Math.round((parseFloat(payRateRs) || 0) * 100),
      overtimeAfterMinutes: overtimeMinutes ? parseInt(overtimeMinutes, 10) : null,
      overtimeMultiplierBps: 15000, // 1.5x default
      emergencyContact: emergencyContact.trim() || null,
      joinedOn: joinedOn || null,
      notes: staffNotes.trim() || null,
    });
  };

  const openNewShift = () => {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86400000);
    tomorrow.setHours(11, 0, 0, 0);
    const end = new Date(tomorrow.getTime() + 8 * 3600000);

    setShiftUserId(staff[0]?.id || "");
    setShiftTruckId(trucks[0]?.id || "");
    setShiftLocId(locations[0]?.id || "");
    setShiftStartsAt(tomorrow.toISOString().slice(0, 16));
    setShiftEndsAt(end.toISOString().slice(0, 16));
    setShiftRole("Line Cook");
    setShiftNotes("");
    setShiftModalOpen(true);
  };

  const handleSaveShift = () => {
    if (!shiftUserId || !shiftStartsAt || !shiftEndsAt) return;
    runSaveShift({
      userId: shiftUserId,
      truckId: shiftTruckId || null,
      locationId: shiftLocId || null,
      startsAt: new Date(shiftStartsAt),
      endsAt: new Date(shiftEndsAt),
      role: shiftRole.trim() || null,
      notes: shiftNotes.trim() || null,
      status: "scheduled",
    });
  };

  const openClockOut = (att: AttendanceRow) => {
    setSelectedAttendance(att);
    setBreakMinutes(att.breakMinutes.toString());
    setClockOutNotes("");
    setClockOutModalOpen(true);
  };

  const handleClockOut = () => {
    if (!selectedAttendance) return;
    runClockOut({
      attendanceId: selectedAttendance.id,
      breakMinutes: parseInt(breakMinutes, 10) || 0,
      notes: clockOutNotes.trim() || undefined,
    });
  };

  const activeStaffCount = useMemo(() => staff.filter((s) => s.status === "active").length, [staff]);
  const activeClockIns = useMemo(() => attendance.filter((a) => a.clockOutAt === null).length, [attendance]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Staff, Shifts & Wages</h1>
          <p className="text-sm text-muted">
            Manage your kitchen & truck crew, wage rates, shift scheduling, and timecards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Clock-in/Clock-out for Current User */}
          {myActiveClockIn ? (
            <Button
              size="sm"
              variant="danger"
              onClick={() => openClockOut(myActiveClockIn)}
              disabled={clockingOut}
            >
              <LogOut className="h-4 w-4 mr-1.5" />
              Clock Out (In since {new Date(myActiveClockIn.clockInAt).toLocaleTimeString()})
            </Button>
          ) : (
            <Button
              size="sm"
              variant="accent"
              onClick={() => runClockIn({ targetUserId: currentUserId })}
              disabled={clockingIn}
            >
              <Clock className="h-4 w-4 mr-1.5" />
              {clockingIn ? "Clocking In..." : "Clock In Now"}
            </Button>
          )}

          {canManage && activeTab === "shifts" && (
            <Button size="sm" variant="primary" onClick={openNewShift}>
              <Plus className="h-4 w-4 mr-1.5" />
              Schedule Shift
            </Button>
          )}
        </div>
      </div>

      {/* KPI Overview */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Active Staff</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{activeStaffCount}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-lime-50 text-lime-700">
              <Users className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Clocked In Now</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{activeClockIns}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Upcoming Shifts</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{shifts.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
              <Calendar className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Pending Approval</p>
              <p className="text-2xl font-bold text-ink mt-0.5">
                {attendance.filter((a) => a.status === "submitted").length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-700">
              <Clock className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 overflow-x-auto border-b border-line text-sm font-medium [scrollbar-width:none]">
        <button
          onClick={() => setActiveTab("roster")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "roster"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Users className="h-4 w-4" />
          Staff Roster & Wages ({staff.length})
        </button>
        <button
          onClick={() => setActiveTab("shifts")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "shifts"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Calendar className="h-4 w-4" />
          Shift Schedules ({shifts.length})
        </button>
        <button
          onClick={() => setActiveTab("attendance")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "attendance"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Clock className="h-4 w-4" />
          Attendance & Timecards ({attendance.length})
        </button>
      </div>

      {/* TAB 1: STAFF ROSTER & WAGES */}
      {activeTab === "roster" && (
        <Card>
          <CardHeader
            title="Staff Members & Compensation"
            description="Configured hourly/daily wage rates, overtime thresholds, and access permissions."
          />
          <ListToolbar
            view={roster}
            placeholder="Search name, email, title, role…"
            filters={[
              { key: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "invited", label: "Invited" }, { value: "suspended", label: "Suspended" }] },
              { key: "role", label: "Role", options: roleNames.map((r) => ({ value: r, label: r })) },
              { key: "pay", label: "Pay", options: [{ value: "hourly", label: "Hourly" }, { value: "daily", label: "Daily" }, { value: "monthly", label: "Monthly" }, { value: "none", label: "Wage not set" }] },
            ]}
            sorts={[
              { key: "name", label: "Name" },
              { key: "rate", label: "Pay rate" },
              { key: "joined", label: "Joined" },
            ]}
          >
            <ExportButton onClick={() => exportStaff(roster.filtered)} label={roster.activeFilterCount ? `Export ${roster.filtered.length}` : "Export all"} />
          </ListToolbar>
          <BulkBar view={roster}>
            <BulkButton onClick={() => exportStaff(roster.selectedRows)}>Export selected</BulkButton>
          </BulkBar>
          <CardBody className="p-0">
            <div className="divide-y divide-line">
              {roster.filtered.length === 0 ? <div className="p-8 text-center text-sm text-muted">No staff match these filters.</div> : null}
              {roster.visible.length ? (
                <label className="flex items-center gap-3 bg-surface-subtle px-4 py-2 text-xs font-semibold text-muted">
                  <SelectPageCheckbox view={roster} /> Select this page
                </label>
              ) : null}
              {roster.visible.map((s) => (
                <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <SelectRowCheckbox view={roster} id={s.id} label={s.name} />
                    <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-800 font-bold flex items-center justify-center text-sm">
                      {s.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">{s.name}</span>
                        {s.roles.map((r) => (
                          <Badge key={r} tone={r === "Owner" ? "amber" : "neutral"}>
                            {r}
                          </Badge>
                        ))}
                        <Badge tone={s.status === "active" ? "green" : "red"}>
                          {s.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted mt-0.5">
                        {s.email} {s.phone && `• ${s.phone}`} • Title: {s.jobTitle || "Team Member"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-sm font-bold text-ink">
                        {s.payRatePaise
                          ? `₹${(s.payRatePaise / 100).toFixed(0)} / ${s.payType || "hr"}`
                          : "Wage not configured"}
                      </p>
                      {s.overtimeAfterMinutes && (
                        <p className="text-[11px] text-muted">
                          OT after {Math.round(s.overtimeAfterMinutes / 60)} hrs (1.5x)
                        </p>
                      )}
                    </div>

                    {canManage && (
                      <Button size="sm" variant="ghost" onClick={() => openEditProfile(s)}>
                        <Edit2 className="h-4 w-4 mr-1" />
                        Wage & Profile
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
          <ListPager view={roster} />
        </Card>
      )}

      {/* TAB 2: SHIFT SCHEDULES */}
      {activeTab === "shifts" && (
        <Card>
          <CardHeader
            title="Scheduled Crew Shifts"
            description="Shift roster by day, vehicle, and operational station."
          />
          <CardBody className="p-0">
            {shifts.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No shifts scheduled yet.</div>
            ) : (
              <div className="divide-y divide-line">
                {shifts.map((sh) => (
                  <div key={sh.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="p-2.5 rounded-lg bg-lime-50 text-lime-800 flex flex-col items-center">
                        <Clock className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{sh.userName}</span>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-surface border border-line">
                            {sh.role || "Crew"}
                          </span>
                          {sh.truckName && <Badge tone="green">{sh.truckName}</Badge>}
                          {sh.locationName && <Badge tone="blue">{sh.locationName}</Badge>}
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {new Date(sh.startsAt).toLocaleString()} - {new Date(sh.endsAt).toLocaleTimeString()}
                          {sh.notes && <span className="ml-2 font-mono text-ink">• {sh.notes}</span>}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* TAB 3: ATTENDANCE & TIMECARDS */}
      {activeTab === "attendance" && (
        <Card>
          <CardHeader
            title="Timecard Ledger & Approvals"
            description="Clock-in/out timestamps, recorded break minutes, and manager verification for payroll."
          />
          <ListToolbar
            view={timecards}
            placeholder="Search staff or notes…"
            filters={[
              { key: "status", label: "Status", options: [{ value: "submitted", label: "Awaiting approval" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }, { value: "open", label: "Clocked in now" }] },
              { key: "person", label: "Staff", options: staff.map((m) => ({ value: m.id, label: m.name })) },
              { key: "month", label: "Month", options: cardMonths.map((m) => ({ value: m, label: m })) },
            ]}
            sorts={[
              { key: "clockIn", label: "Clock-in" },
              { key: "hours", label: "Hours" },
              { key: "name", label: "Name" },
            ]}
          >
            <ExportButton onClick={() => exportTimecards(timecards.filtered)} label={timecards.activeFilterCount ? `Export ${timecards.filtered.length}` : "Export all"} />
          </ListToolbar>
          <BulkBar view={timecards}>
            <BulkButton onClick={() => exportTimecards(timecards.selectedRows)}>Export selected</BulkButton>
            {canManage ? (
              <>
                <BulkButton disabled={bulkDeciding || !submittedCards.length} onClick={() => runBulkDecide({ attendanceIds: submittedCards, decision: "approved" })}>
                  Approve {submittedCards.length || ""}
                </BulkButton>
                <BulkButton
                  tone="danger"
                  disabled={bulkDeciding || !submittedCards.length}
                  onClick={() => {
                    if (confirm(`Reject ${submittedCards.length} timecard(s)?`)) runBulkDecide({ attendanceIds: submittedCards, decision: "rejected" });
                  }}
                >
                  Reject {submittedCards.length || ""}
                </BulkButton>
              </>
            ) : null}
          </BulkBar>
          <CardBody className="p-0">
            {timecards.filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No timecards match these filters.</div>
            ) : (
              <div className="divide-y divide-line">
                <label className="flex items-center gap-3 bg-surface-subtle px-4 py-2 text-xs font-semibold text-muted">
                  <SelectPageCheckbox view={timecards} /> Select this page
                </label>
                {timecards.visible.map((att) => {
                  const hoursWorked = att.clockOutAt
                    ? (
                        (new Date(att.clockOutAt).getTime() - new Date(att.clockInAt).getTime()) /
                          3600000 -
                        att.breakMinutes / 60
                      ).toFixed(1)
                    : null;

                  return (
                    <div key={att.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <SelectRowCheckbox view={timecards} id={att.id} label={att.userName} />
                        <div
                          className={`p-2.5 rounded-lg ${
                            att.clockOutAt ? "bg-surface-subtle text-muted" : "bg-lime-50 text-lime-800 animate-pulse"
                          }`}
                        >
                          <UserCheck className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-ink">{att.userName}</span>
                            <Badge
                              tone={
                                att.status === "approved"
                                  ? "green"
                                  : att.status === "rejected"
                                  ? "red"
                                  : att.clockOutAt
                                  ? "amber"
                                  : "blue"
                              }
                            >
                              {att.clockOutAt ? att.status.toUpperCase() : "CURRENTLY CLOCKED IN"}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted mt-0.5">
                            In: {new Date(att.clockInAt).toLocaleString()}
                            {att.clockOutAt && ` • Out: ${new Date(att.clockOutAt).toLocaleTimeString()}`}
                            {att.breakMinutes > 0 && ` • Break: ${att.breakMinutes}m`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        {hoursWorked && (
                          <div className="text-right">
                            <p className="text-sm font-bold text-ink">{hoursWorked} hrs</p>
                            <p className="text-[11px] text-muted">Worked Net</p>
                          </div>
                        )}

                        {/* If session is open, allow clock out */}
                        {!att.clockOutAt && (canManage || att.userId === currentUserId) && (
                          <Button size="sm" variant="danger" onClick={() => openClockOut(att)}>
                            Clock Out
                          </Button>
                        )}

                        {/* Manager approval actions */}
                        {canManage && att.status === "submitted" && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={deciding}
                              onClick={() => runDecideAttendance({ attendanceId: att.id, decision: "approved" })}
                            >
                              <Check className="h-4 w-4 mr-1" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={deciding}
                              onClick={() => runDecideAttendance({ attendanceId: att.id, decision: "rejected" })}
                            >
                              <X className="h-4 w-4 mr-1" />
                              Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
          <ListPager view={timecards} />
        </Card>
      )}

      {/* Staff Wage Profile Modal */}
      <Dialog
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title={`Edit Compensation Profile: ${selectedStaff?.name}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setProfileModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveProfile} disabled={savingProfile}>
              {savingProfile ? "Saving..." : "Save Profile"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Job Title</label>
              <input
                type="text"
                placeholder="e.g. Head Grill Chef"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Pay Type *</label>
              <select
                value={payType}
                onChange={(e) => setPayType(e.target.value as "hourly" | "daily" | "monthly")}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="hourly">Hourly Rate</option>
                <option value="daily">Daily Flat Rate</option>
                <option value="monthly">Monthly Fixed Salary</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Pay Rate (₹)</label>
              <input
                type="number"
                placeholder="e.g. 150"
                value={payRateRs}
                onChange={(e) => setPayRateRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Overtime After (Minutes)</label>
              <input
                type="number"
                placeholder="480 (8 hours)"
                value={overtimeMinutes}
                onChange={(e) => setOvertimeMinutes(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Emergency Contact</label>
              <input
                type="text"
                placeholder="e.g. Brother: +91 98765 00000"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Joined Date</label>
              <input
                type="date"
                value={joinedOn}
                onChange={(e) => setJoinedOn(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Internal Notes</label>
            <input
              type="text"
              placeholder="e.g. Food handler certification verified"
              value={staffNotes}
              onChange={(e) => setStaffNotes(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
        </div>
      </Dialog>

      {/* Shift Schedule Modal */}
      <Dialog
        open={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        title="Schedule Crew Shift"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShiftModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveShift} disabled={savingShift || !shiftUserId}>
              {savingShift ? "Scheduling..." : "Save Shift"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Select Staff Member *</label>
            <select
              value={shiftUserId}
              onChange={(e) => setShiftUserId(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.jobTitle || "Crew"})</option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Food Truck</label>
              <select
                value={shiftTruckId}
                onChange={(e) => setShiftTruckId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="">-- No specific truck --</option>
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Location</label>
              <select
                value={shiftLocId}
                onChange={(e) => setShiftLocId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="">-- No specific location --</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Starts At *</label>
              <input
                type="datetime-local"
                value={shiftStartsAt}
                onChange={(e) => setShiftStartsAt(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Ends At *</label>
              <input
                type="datetime-local"
                value={shiftEndsAt}
                onChange={(e) => setShiftEndsAt(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Role on Shift</label>
            <input
              type="text"
              placeholder="e.g. Line Cook / Register"
              value={shiftRole}
              onChange={(e) => setShiftRole(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
        </div>
      </Dialog>

      {/* Clock Out Dialog */}
      <Dialog
        open={clockOutModalOpen}
        onClose={() => setClockOutModalOpen(false)}
        title="Record Clock Out"
        footer={
          <>
            <Button variant="ghost" onClick={() => setClockOutModalOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={handleClockOut} disabled={clockingOut}>
              {clockingOut ? "Submitting..." : "Confirm Clock Out"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <p className="text-sm text-ink">
            Completing work session for <strong>{selectedAttendance?.userName}</strong>.
          </p>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Unpaid Break Time (Minutes)</label>
            <input
              type="number"
              placeholder="0"
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Shift Notes / Handover</label>
            <input
              type="text"
              placeholder="e.g. Closed fryer and cleaned prep table"
              value={clockOutNotes}
              onChange={(e) => setClockOutNotes(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
