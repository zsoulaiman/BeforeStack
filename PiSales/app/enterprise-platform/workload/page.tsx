"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";

type Priority = "low" | "medium" | "high";

type Member = {
  id: string;
  name: string;
  title?: string;
};

type Organization = {
  id: number;
  name: string;
  settings?: any;
};

type ProjectMetadata = {
  presales_owner?: string;
  supporting_presales?: string;
  account_manager?: string;
  priority?: Priority;
  expected_submission_date?: string;
  selling_value?: number;
  note?: string;
  country?: string;
};

type Project = {
  id: number;
  name: string;
  client_name?: string;
  description?: string;
  created_at?: string;
  status?: string;
  metadata?: ProjectMetadata;
};

const PRIORITY_CONFIG: Record<Priority, { cellBg: string; cellText: string }> = {
  high: { cellBg: "bg-red-500", cellText: "text-white" },
  medium: { cellBg: "bg-amber-500", cellText: "text-white" },
  low: { cellBg: "bg-yellow-300", cellText: "text-slate-900" },
};

function isoToDateOnly(iso: string | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function WorkloadPage() {
  const { user } = useAuth();

  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectFilter, setProjectFilter] = useState<string>("all");

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [members, setMembers] = useState<Member[]>([]);

  const [query, setQuery] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "all">("all");

  const orgCountry = useMemo(() => {
    const org = organizations.find((o) => String(o.id) === String(organizationId));
    const v =
      org?.settings?.country ||
      org?.settings?.location?.country ||
      org?.settings?.region ||
      org?.settings?.geo?.country ||
      "";
    return String(v || "");
  }, [organizations, organizationId]);

  // Load / persist by selectedProjectId (same logic as enterprise layout gating)
  useEffect(() => {
    const org = typeof window !== "undefined" ? localStorage.getItem("selectedOrganizationId") : null;
    const id = typeof window !== "undefined" ? localStorage.getItem("selectedProjectId") : null;
    setOrganizationId(org);
    setProjectId(id);
    setProjectFilter(id || "all");
  }, []);

  useEffect(() => {
    const loadOrgs = async () => {
      if (!user?.email) return;
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(
          `/api/organizations?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`
        );
        if (!res.ok) throw new Error("Failed to load organizations");
        const data = (await res.json()) as any[];
        const normalized: Organization[] = (data || []).map((o) => ({
          id: Number(o.id),
          name: String(o.name),
          settings: o.settings || undefined,
        }));
        setOrganizations(normalized);

        const nextOrgId =
          (organizationId && normalized.some((o) => String(o.id) === organizationId) && organizationId) ||
          (normalized[0] ? String(normalized[0].id) : null);
        if (nextOrgId && nextOrgId !== organizationId) {
          setOrganizationId(nextOrgId);
          if (typeof window !== "undefined") localStorage.setItem("selectedOrganizationId", nextOrgId);
        }
      } catch (e: any) {
        setLoadError(e?.message || "Failed to load data");
      } finally {
        setIsLoading(false);
      }
    };

    void loadOrgs();
  }, [user?.email]);

  useEffect(() => {
    const loadProjectsAndTeam = async () => {
      if (!user?.email || !organizationId) return;
      setIsLoading(true);
      setLoadError(null);

      try {
        const projRes = await fetch(
          `/api/projects?user_email=${encodeURIComponent(user.email)}&organization_id=${encodeURIComponent(
            organizationId
          )}&platform=enterprise_platform`
        );
        if (!projRes.ok) throw new Error("Failed to load projects");
        const projData = (await projRes.json()) as any[];
        const normalizedProjects: Project[] = (projData || []).map((p) => ({
          id: Number(p.id),
          name: String(p.name),
          client_name: p.client_name,
          description: p.description || p.purpose || "",
          created_at: p.created_at,
          status: p.status || "active",
          metadata: p.metadata || {},
        }));
        setProjects(normalizedProjects);

        const validSelected = projectId && normalizedProjects.some((p) => String(p.id) === projectId);
        if (projectFilter !== "all" && !validSelected) {
          setProjectFilter("all");
        }

        const teamRes = await fetch(`/api/team?organization_id=${encodeURIComponent(organizationId)}`);
        if (teamRes.ok) {
          const teamJson = await teamRes.json();
          const raw = (teamJson?.members || []) as any[];
          if (raw.length > 0) {
            setMembers(
              raw.map((m) => ({
                id: String(m.email || m.user_id || m.id),
                name: String(m.name || m.email || "Member"),
                title: m.job_title || m.department || "",
              }))
            );
          }
        }
      } catch (e: any) {
        setLoadError(e?.message || "Failed to load data");
      } finally {
        setIsLoading(false);
      }
    };

    void loadProjectsAndTeam();
  }, [organizationId, user?.email]);

  const updateProjectLocal = (id: number, metaUpdates: Partial<ProjectMetadata>) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, metadata: { ...p.metadata, ...metaUpdates } } : p
      )
    );
  };

  const updateProject = (id: number, metaUpdates: Partial<ProjectMetadata>) => {
    updateProjectLocal(id, metaUpdates);
    const run = async () => {
      if (!user?.email) return;
      await fetch(
        `/api/projects/${id}?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ metadata: metaUpdates }),
        }
      );
    };
    void run();
  };

  const filteredProjects = useMemo(() => {
    const q = query.toLowerCase().trim();
    return projects.filter((p) => {
      const meta = p.metadata || {};
      const ownerMatch = assigneeFilter === "all" || meta.presales_owner === assigneeFilter;
      const priorityMatch = priorityFilter === "all" || meta.priority === priorityFilter;
      if (!ownerMatch || !priorityMatch) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q) ||
        (meta.account_manager || "").toLowerCase().includes(q) ||
        (meta.note || "").toLowerCase().includes(q)
      );
    });
  }, [projects, query, assigneeFilter, priorityFilter]);

  if (true) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-6">
        <div className="max-w-[1600px] mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Workload</h1>
              <p className="text-sm text-slate-500 mt-1">
                {organizationId
                  ? `Organization: ${organizations.find((o) => String(o.id) === organizationId)?.name || organizationId}`
                  : "Select an organization to view projects"}
              </p>
              {isLoading && <p className="text-xs text-blue-600 mt-1">Loading…</p>}
              {loadError && <p className="text-xs text-red-600 mt-1">{loadError}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={organizationId || ""}
                onChange={(e) => {
                  const next = e.target.value || null;
                  setOrganizationId(next);
                  if (typeof window !== "undefined" && next) localStorage.setItem("selectedOrganizationId", next);
                }}
                className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 shadow-sm hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                <option value="">Select organization</option>
                {organizations.map((o) => (
                  <option key={o.id} value={String(o.id)}>{o.name}</option>
                ))}
              </select>

              <select
                value={projectFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setProjectFilter(next);
                  setProjectId(next === "all" ? null : next);
                  if (typeof window !== "undefined") {
                    if (next && next !== "all") localStorage.setItem("selectedProjectId", next);
                    if (next === "all") localStorage.removeItem("selectedProjectId");
                  }
                }}
                className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 shadow-sm hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                <option value="all">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Main Card */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            {/* Toolbar */}
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-800">Projects</span>
                  <span className="px-2 py-0.5 text-xs font-medium bg-slate-200 text-slate-600 rounded-full">
                    {filteredProjects.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search projects..."
                      className="h-9 w-56 pl-9 pr-4 rounded-lg border border-slate-200 bg-white text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <select
                    value={assigneeFilter}
                    onChange={(e) => setAssigneeFilter(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="all">All presales owners</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>

                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value as Priority | "all")}
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="all">All priorities</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1400px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Receiving Date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Country</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Presales Owner</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Supporting Presales</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Customer Name</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Project Description</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Expected Submission</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Account Manager</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Priority</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Selling Value</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Note</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProjects.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-12 text-center text-sm text-slate-400">
                        {projects.length === 0 ? "No projects found. Create a project to get started." : "No projects match your filters."}
                      </td>
                    </tr>
                  ) : (
                    filteredProjects.map((p) => {
                      const meta = p.metadata || {};
                      const priority = meta.priority || "medium";
                      const pr = PRIORITY_CONFIG[priority];
                      const statusVal = p.status === "won" ? "won" : p.status === "lost" ? "lost" : "active";
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">
                            {isoToDateOnly(p.created_at)}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">
                            {meta.country || orgCountry || "—"}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={meta.presales_owner || ""}
                              onChange={(e) => updateProject(p.id, { presales_owner: e.target.value })}
                              className="w-full h-8 px-2 text-sm rounded-md border border-slate-200 bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            >
                              <option value="">Unassigned</option>
                              {members.map((m) => (
                                <option key={m.id} value={m.id}>{m.name}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={meta.supporting_presales || ""}
                              onChange={(e) => updateProject(p.id, { supporting_presales: e.target.value })}
                              className="w-full h-8 px-2 text-sm rounded-md border border-slate-200 bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            >
                              <option value="">None</option>
                              {members.map((m) => (
                                <option key={m.id} value={m.id}>{m.name}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 text-sm font-medium text-slate-900 max-w-[160px] truncate" title={p.name}>
                            {p.name}
                          </td>
                          <td className="px-4 py-3">
                            <input
                              value={p.description || ""}
                              readOnly
                              className="w-full h-8 px-2 text-sm rounded-md border border-slate-100 bg-slate-50 text-slate-600 cursor-default"
                              title={p.description}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="date"
                              value={meta.expected_submission_date || ""}
                              onChange={(e) => updateProject(p.id, { expected_submission_date: e.target.value })}
                              className="h-8 px-2 text-sm rounded-md border border-slate-200 bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              value={meta.account_manager || ""}
                              onChange={(e) => updateProjectLocal(p.id, { account_manager: e.target.value })}
                              onBlur={(e) => updateProject(p.id, { account_manager: e.target.value })}
                              placeholder="—"
                              className="w-full h-8 px-2 text-sm rounded-md border border-slate-200 bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={priority}
                              onChange={(e) => updateProject(p.id, { priority: e.target.value as Priority })}
                              className={`h-8 px-2 text-xs font-semibold rounded-full border-0 ${pr.cellBg} ${pr.cellText} focus:outline-none focus:ring-2 focus:ring-offset-1`}
                            >
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              value={meta.selling_value ?? ""}
                              onChange={(e) => updateProjectLocal(p.id, { selling_value: Number(e.target.value) || 0 })}
                              onBlur={(e) => updateProject(p.id, { selling_value: Number(e.target.value) || 0 })}
                              placeholder="0"
                              className="w-24 h-8 px-2 text-sm rounded-md border border-slate-200 bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              value={meta.note || ""}
                              onChange={(e) => updateProjectLocal(p.id, { note: e.target.value })}
                              onBlur={(e) => updateProject(p.id, { note: e.target.value })}
                              placeholder="Add note..."
                              className="w-full h-8 px-2 text-sm rounded-md border border-slate-200 bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-full ${
                              statusVal === "won" ? "bg-green-100 text-green-700" :
                              statusVal === "lost" ? "bg-red-100 text-red-700" :
                              "bg-blue-100 text-blue-700"
                            }`}>
                              {statusVal === "won" ? "Won" : statusVal === "lost" ? "Lost" : "Active"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
