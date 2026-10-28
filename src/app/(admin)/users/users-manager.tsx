"use client";

import { useState } from "react";
import {
  Check,
  Edit2,
  Lock,
  Plus,
  Shield,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { PERMISSIONS, type Permission } from "@/server/auth/permissions";
import { BulkBar, BulkButton, downloadCsv, ExportButton, ListPager, ListToolbar, SelectPageCheckbox, SelectRowCheckbox, useListView } from "@/components/ui/list-kit";
import { bulkUserStatusAction, saveRoleAction, saveUserAction } from "./actions";
import { ResetLinkButton } from "./reset-link-button";
import { useFmt } from "@/components/ui/format";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: "active" | "invited" | "suspended";
  isOwner: boolean;
  mfaEnabled: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: { id: string; name: string }[];
};

export type RoleRow = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: Permission[];
};

const PERMISSION_GROUPS: { name: string; keys: Permission[] }[] = [
  {
    name: "Dashboard & Operations",
    keys: ["dashboard.view", "pos.operate", "kitchen.operate", "checklists.operate", "checklists.manage", "attendance.self"],
  },
  {
    name: "Orders & Payments",
    keys: ["orders.view", "orders.manage", "orders.cancel", "orders.refund", "orders.refund_approve", "cash.manage", "cash.approve"],
  },
  {
    name: "Menu & Pricing",
    keys: ["menu.view", "menu.manage", "pricing.manage", "pricing.approve", "promotions.manage", "recipes.manage"],
  },
  {
    name: "Inventory & Purchasing",
    keys: ["inventory.view", "inventory.adjust", "purchasing.manage", "purchasing.approve", "suppliers.manage", "suppliers.pay"],
  },
  {
    name: "Finance, Reports & People",
    keys: ["finance.view", "expenses.manage", "expenses.approve", "settlements.manage", "reports.view", "reports.export", "customers.view", "customers.manage", "staff.view", "staff.manage", "locations.manage"],
  },
  {
    name: "System, Security & Integrations",
    keys: ["devices.manage", "integrations.manage", "settings.manage", "users.manage", "audit.view", "data.import", "data.export", "backup.manage", "system.view"],
  },
];

export function UsersManager({
  users,
  roles,
  canManage,
}: {
  users: UserRow[];
  roles: RoleRow[];
  canManage: boolean;
}) {
  const fmt = useFmt();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"users" | "roles">("users");

  // User Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"active" | "invited" | "suspended">("active");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);

  // Role Modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleRow | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<Permission[]>([]);

  const { run: runSaveUser, pending: savingUser } = useAction(saveUserAction, {
    onSuccess: () => {
      setUserModalOpen(false);
      toast({ tone: "success", message: "User account saved." });
    },
  });

  const { run: runSaveRole, pending: savingRole } = useAction(saveRoleAction, {
    onSuccess: () => {
      setRoleModalOpen(false);
      toast({ tone: "success", message: "Role definition and permissions saved." });
    },
  });

  const openNewUser = () => {
    setEditingUser(null);
    setName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setStatus("active");
    setSelectedRoleIds(roles[0] ? [roles[0].id] : []);
    setUserModalOpen(true);
  };

  const openEditUser = (u: UserRow) => {
    setEditingUser(u);
    setName(u.name);
    setEmail(u.email);
    setPhone(u.phone || "");
    setPassword("");
    setStatus(u.status);
    setSelectedRoleIds(u.roles.map((r) => r.id));
    setUserModalOpen(true);
  };

  const handleSaveUser = () => {
    if (!name.trim() || !email.trim()) return;
    if (!editingUser && !password.trim()) {
      toast({ tone: "error", message: "A password is required for new accounts." });
      return;
    }
    if (selectedRoleIds.length === 0) {
      toast({ tone: "error", message: "Select at least one role for this user." });
      return;
    }

    runSaveUser({
      id: editingUser?.id,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || undefined,
      password: password.trim() || undefined,
      status,
      roleIds: selectedRoleIds,
    });
  };

  const openNewRole = () => {
    setEditingRole(null);
    setRoleName("");
    setRoleDesc("");
    setSelectedPerms(["orders.view", "pos.operate"]);
    setRoleModalOpen(true);
  };

  const openEditRole = (r: RoleRow) => {
    setEditingRole(r);
    setRoleName(r.name);
    setRoleDesc(r.description || "");
    setSelectedPerms([...r.permissions]);
    setRoleModalOpen(true);
  };

  const handleSaveRole = () => {
    if (!roleName.trim()) return;
    if (selectedPerms.length === 0) {
      toast({ tone: "error", message: "Select at least one permission." });
      return;
    }

    runSaveRole({
      id: editingRole?.id,
      name: roleName.trim(),
      description: roleDesc.trim() || undefined,
      permissions: selectedPerms,
    });
  };

  const toggleRoleSelection = (roleId: string) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  };

  const togglePermission = (perm: Permission) => {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const toggleGroupPermissions = (groupKeys: Permission[]) => {
    const allSelected = groupKeys.every((k) => selectedPerms.includes(k));
    if (allSelected) {
      setSelectedPerms((prev) => prev.filter((p) => !groupKeys.includes(p)));
    } else {
      setSelectedPerms((prev) => Array.from(new Set([...prev, ...groupKeys])));
    }
  };

  const userView = useListView(users, {
    getId: (u) => u.id,
    searchText: (u) => [u.name, u.email, u.phone, ...u.roles.map((r) => r.name)].filter(Boolean).join(" "),
    filters: {
      status: (u, v) => u.status === v,
      role: (u, v) => u.roles.some((r) => r.id === v),
      mfa: (u, v) => (v === "on" ? u.mfaEnabled : !u.mfaEnabled),
      login: (u, v) => (v === "never" ? !u.lastLoginAt : !!u.lastLoginAt),
    },
    sorts: {
      name: (a, b) => a.name.localeCompare(b.name),
      lastLogin: (a, b) => (a.lastLoginAt ? +new Date(a.lastLoginAt) : 0) - (b.lastLoginAt ? +new Date(b.lastLoginAt) : 0),
      created: (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
    },
    defaultSort: "name",
    defaultDir: "asc",
  });
  const exportUsers = (rows: UserRow[]) =>
    downloadCsv(
      `users-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Name", "Email", "Phone", "Status", "Owner", "MFA", "Roles", "Last login", "Created"],
      rows.map((u) => [u.name, u.email, u.phone, u.status, u.isOwner ? "Yes" : "No", u.mfaEnabled ? "On" : "Off", u.roles.map((r) => r.name).join("; "), u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : "", new Date(u.createdAt).toISOString()]),
    );
  // The owner account is never bulk-changed; the server skips it (and your own account) too.
  const bulkTargets = userView.selectedRows.filter((u) => !u.isOwner).map((u) => u.id);
  const { run: runBulkStatus, pending: bulkStatusPending } = useAction(bulkUserStatusAction, {
    onSuccess: (r) => {
      userView.clearSelection();
      toast({ tone: "success", message: `${r?.updated ?? 0} user(s) updated${r?.skipped ? `, ${r.skipped} skipped (owner, yourself or unchanged)` : ""}.` });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Users, Staff Accounts & Role Matrix</h1>
          <p className="text-sm text-muted">
            Manage authenticated users, system access credentials, role definitions, and granular RBAC permissions.
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            {activeTab === "users" ? (
              <Button size="sm" variant="primary" onClick={openNewUser}>
                <UserPlus className="h-4 w-4 mr-1.5" />
                Add User
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={openNewRole}>
                <Plus className="h-4 w-4 mr-1.5" />
                Create Role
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
              <p className="text-xs text-muted uppercase font-semibold">Total Users</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{users.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-lime-50 text-lime-700">
              <Users className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Active Accounts</p>
              <p className="text-2xl font-bold text-brand-700 mt-0.5">
                {users.filter((u) => u.status === "active").length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Configured Roles</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{roles.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-700">
              <Shield className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">MFA Enrolled</p>
              <p className="text-2xl font-bold text-amber-700 mt-0.5">
                {users.filter((u) => u.mfaEnabled).length} / {users.length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
              <Lock className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 overflow-x-auto border-b border-line text-sm font-medium [scrollbar-width:none]">
        <button
          onClick={() => setActiveTab("users")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "users"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Users className="h-4 w-4" />
          Staff User Accounts ({users.length})
        </button>
        <button
          onClick={() => setActiveTab("roles")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "roles"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Roles & Permissions Matrix ({roles.length})
        </button>
      </div>

      {/* TAB 1: USERS LIST */}
      {activeTab === "users" && (
        <Card>
          <CardHeader
            title="User Directory"
            description="Manage login access, assigned roles, and MFA security status."
          />
          <ListToolbar
            view={userView}
            placeholder="Search name, email, role…"
            filters={[
              { key: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "invited", label: "Invited" }, { value: "suspended", label: "Suspended" }] },
              { key: "role", label: "Role", options: roles.map((r) => ({ value: r.id, label: r.name })) },
              { key: "mfa", label: "MFA", options: [{ value: "on", label: "MFA on" }, { value: "off", label: "MFA off" }] },
              { key: "login", label: "Login", options: [{ value: "never", label: "Never logged in" }, { value: "yes", label: "Has logged in" }] },
            ]}
            sorts={[
              { key: "name", label: "Name" },
              { key: "lastLogin", label: "Last login" },
              { key: "created", label: "Created" },
            ]}
          >
            <ExportButton onClick={() => exportUsers(userView.filtered)} label={userView.activeFilterCount ? `Export ${userView.filtered.length}` : "Export all"} />
          </ListToolbar>
          <BulkBar view={userView}>
            <BulkButton onClick={() => exportUsers(userView.selectedRows)}>Export selected</BulkButton>
            {canManage ? (
              <>
                <BulkButton disabled={bulkStatusPending || !bulkTargets.length} onClick={() => runBulkStatus({ userIds: bulkTargets, status: "active" })}>
                  Activate
                </BulkButton>
                <BulkButton
                  tone="danger"
                  disabled={bulkStatusPending || !bulkTargets.length}
                  onClick={() => {
                    if (confirm(`Suspend ${bulkTargets.length} user(s)? They are signed out everywhere and cannot log in until reactivated.`)) runBulkStatus({ userIds: bulkTargets, status: "suspended" });
                  }}
                >
                  Suspend
                </BulkButton>
              </>
            ) : null}
          </BulkBar>
          <CardBody className="p-0">
            {userView.filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No users match these filters.</div>
            ) : (
              <div className="divide-y divide-line">
                <label className="flex items-center gap-3 bg-surface-subtle px-4 py-2 text-xs font-semibold text-muted">
                  <SelectPageCheckbox view={userView} /> Select this page
                </label>
                {userView.visible.map((u) => (
                  <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <SelectRowCheckbox view={userView} id={u.id} label={u.name} />
                      <div className="w-10 h-10 rounded-full bg-lime-100 text-lime-800 font-bold flex items-center justify-center text-sm">
                        {u.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{u.name}</span>
                          {u.isOwner && <Badge tone="amber">Owner</Badge>}
                          <Badge tone={u.status === "active" ? "green" : u.status === "invited" ? "blue" : "red"}>
                            {u.status.toUpperCase()}
                          </Badge>
                          {u.mfaEnabled && <Badge tone="green">MFA ON</Badge>}
                        </div>
                        <p className="text-xs text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span>✉️ {u.email}</span>
                          {u.phone && <span>📞 {u.phone}</span>}
                          {u.lastLoginAt && (
                            <span>• Last login: {fmt.date(u.lastLoginAt)}</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex flex-wrap gap-1 max-w-xs justify-end">
                        {u.roles.map((r) => (
                          <Badge key={r.id} tone="neutral">{r.name}</Badge>
                        ))}
                      </div>

                      {canManage && (
                        <>
                          <ResetLinkButton userId={u.id} name={u.name} />
                          <Button size="sm" variant="ghost" onClick={() => openEditUser(u)}>
                            <Edit2 className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
          <ListPager view={userView} />
        </Card>
      )}

      {/* TAB 2: ROLES & MATRIX */}
      {activeTab === "roles" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            {roles.map((r) => (
              <Card key={r.id}>
                <CardHeader
                  title={
                    <div className="flex items-center justify-between w-full">
                      <span className="font-bold text-ink">{r.name}</span>
                      {r.isSystem && <Badge tone="blue">System</Badge>}
                    </div>
                  }
                  description={r.description || "Custom defined staff role."}
                  actions={
                    canManage && !r.isSystem && (
                      <Button size="sm" variant="ghost" onClick={() => openEditRole(r)}>
                        Edit
                      </Button>
                    )
                  }
                />
                <CardBody className="pt-0">
                  <p className="text-xs font-semibold text-muted mb-2">
                    {r.permissions.length} Assigned Permissions
                  </p>
                  <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto">
                    {r.permissions.map((p) => (
                      <span key={p} className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface border border-line text-ink">
                        {p}
                      </span>
                    ))}
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* User Edit / Create Modal */}
      <Dialog
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Edit Account: ${editingUser.name}` : "Create Staff Account"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setUserModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveUser} disabled={savingUser}>
              {savingUser ? "Saving..." : "Save Account"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Full Name *</label>
              <input
                type="text"
                placeholder="Rohan Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Email Address *</label>
              <input
                type="email"
                placeholder="rohan@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!!editingUser}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Phone Number</label>
              <input
                type="text"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Account Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "active" | "invited" | "suspended")}
                disabled={editingUser?.isOwner}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="active">Active (Full Access)</option>
                <option value="invited">Invited</option>
                <option value="suspended">Suspended (Blocked)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">
              {editingUser ? "Change Password (leave blank to keep current)" : "Initial Password *"}
            </label>
            <input
              type="password"
              placeholder="Min 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>

          {/* Role Checkboxes */}
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1.5">
              Assigned Roles *
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {roles.map((r) => {
                const selected = selectedRoleIds.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleRoleSelection(r.id)}
                    className={`p-3 rounded-lg border text-left flex items-start justify-between transition-colors ${
                      selected
                        ? "bg-brand-50 border-brand-500 text-brand-900"
                        : "bg-surface border-line text-ink hover:border-brand-200"
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-xs">{r.name}</p>
                      <p className="text-[11px] text-muted line-clamp-1">{r.description}</p>
                    </div>
                    {selected && <Check className="h-4 w-4 text-brand-700 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Dialog>

      {/* Role Builder Modal */}
      <Dialog
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={editingRole ? `Edit Role: ${editingRole.name}` : "Create New Staff Role"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRoleModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveRole} disabled={savingRole}>
              {savingRole ? "Saving..." : "Save Role Definition"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2 max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Role Name *</label>
              <input
                type="text"
                placeholder="e.g. Shift Lead"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Description</label>
              <input
                type="text"
                placeholder="e.g. Supervises shift, cash closes and orders"
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="border-t border-line pt-3">
            <h4 className="text-xs font-bold text-ink uppercase mb-3">
              Role Permissions Matrix ({selectedPerms.length} selected)
            </h4>

            <div className="space-y-4">
              {PERMISSION_GROUPS.map((grp) => {
                const groupSelectedCount = grp.keys.filter((k) => selectedPerms.includes(k)).length;
                const isAllGroupSelected = groupSelectedCount === grp.keys.length;

                return (
                  <div key={grp.name} className="border border-line rounded-lg p-3 bg-surface">
                    <div className="flex items-center justify-between border-b border-line pb-2 mb-2">
                      <span className="font-bold text-xs text-ink">{grp.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleGroupPermissions(grp.keys)}
                        className="text-[11px] font-semibold text-brand-700 hover:underline"
                      >
                        {isAllGroupSelected ? "Deselect All" : "Select All"}
                      </button>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      {grp.keys.map((k) => {
                        const checked = selectedPerms.includes(k);
                        return (
                          <label
                            key={k}
                            className={`flex items-start gap-2 p-1.5 rounded cursor-pointer text-xs transition-colors ${
                              checked ? "bg-brand-50/50 text-brand-900 font-medium" : "text-ink hover:bg-surface-subtle"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePermission(k)}
                              className="mt-0.5 rounded border-line"
                            />
                            <div>
                              <p className="font-mono text-[11px] font-semibold">{k}</p>
                              <p className="text-[11px] text-muted">{PERMISSIONS[k]}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
