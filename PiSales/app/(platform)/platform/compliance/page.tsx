"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { 
  ShieldCheck, 
  Plus, 
  Search, 
  AlertTriangle,
  CheckCircle,
  XCircle,
  Info,
  ChevronDown,
  Edit2,
  Trash2,
  Play
} from "lucide-react";

interface ComplianceRule {
  id: number;
  name: string;
  description: string | null;
  rule_type: string;
  severity: string;
  category: string | null;
  active: boolean;
  created_by_name: string;
  created_at: string;
}

const severityStyles: Record<string, { bg: string; text: string; icon: any }> = {
  info: { bg: "bg-blue-100", text: "text-blue-600", icon: Info },
  warning: { bg: "bg-amber-100", text: "text-amber-600", icon: AlertTriangle },
  error: { bg: "bg-red-100", text: "text-red-600", icon: XCircle },
  block: { bg: "bg-red-200", text: "text-red-700", icon: XCircle },
};

const getSeverityStyle = (severity: string) => severityStyles[severity] || severityStyles.info;

const ruleTypeLabels: Record<string, string> = {
  keyword: "Keyword Match",
  regex: "Pattern Match",
  length: "Length Check",
  required: "Required Fields",
  ai: "AI Analysis",
  custom: "Custom Rule",
};

export default function CompliancePage() {
  const { user } = useAuth();
  const [rules, setRules] = useState<ComplianceRule[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<{ category: string; count: number }[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRule, setNewRule] = useState({
    name: "",
    description: "",
    rule_type: "keyword",
    severity: "warning",
    category: "",
    keywords: "",
  });

  const getTenantId = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('currentTenantId') || 'default';
    }
    return 'default';
  };

  const fetchRules = async () => {
    if (!user?.email) return;
    setIsLoading(true);
    
    try {
      const params = new URLSearchParams({
        tenant_id: getTenantId(),
        user_email: user.email,
      });
      
      if (selectedCategory) params.append('category', selectedCategory);

      const res = await fetch(`/api/compliance/rules?${params}`);
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules || []);
        setCategories(data.categories || []);
      }
    } catch (err) {
      console.error('Failed to fetch compliance rules:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, [user?.email, selectedCategory]);

  const handleCreateRule = async () => {
    if (!newRule.name || !user?.email) return;

    try {
      const ruleConfig: any = {};
      if (newRule.rule_type === 'keyword' && newRule.keywords) {
        ruleConfig.keywords = newRule.keywords.split(',').map(k => k.trim());
        ruleConfig.block_if_found = newRule.severity === 'block';
      }

      const res = await fetch('/api/compliance/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: getTenantId(),
          name: newRule.name,
          description: newRule.description || null,
          rule_type: newRule.rule_type,
          rule_config: ruleConfig,
          severity: newRule.severity,
          category: newRule.category || null,
        }),
      });

      if (res.ok) {
        // Also save compliance rule as CSV to GCS
        try {
          const projectId = localStorage.getItem('selectedProjectId');
          if (projectId) {
            const projectRes = await fetch(`/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}`);
            if (projectRes.ok) {
              const projectData = await projectRes.json();
              const orgRes = await fetch(`/api/organizations/${projectData.organization_id}?user_email=${encodeURIComponent(user.email)}`);
              if (orgRes.ok) {
                const orgData = await orgRes.json();
                const csvContent = `"Name","Description","Type","Severity","Category","Keywords","Created At"\n"${newRule.name.replace(/"/g, '""')}","${(newRule.description || '').replace(/"/g, '""')}","${newRule.rule_type}","${newRule.severity}","${newRule.category || ''}","${newRule.keywords}","${new Date().toISOString()}"`;
                const csvBlob = new Blob([csvContent], { type: 'text/csv' });
                const csvFile = new File([csvBlob], `compliance_rule_${Date.now()}.csv`, { type: 'text/csv' });
                const formData = new FormData();
                formData.append('file', csvFile);
                formData.append('user_email', user.email);
                formData.append('org_name', orgData.name);
                formData.append('project_name', projectData.name);
                formData.append('type', 'file');
                await fetch('/api/storage/upload', { method: 'POST', body: formData });
              }
            }
          }
        } catch (saveErr) {
          console.error('Failed to save compliance rule to storage:', saveErr);
        }

        setShowCreateModal(false);
        setNewRule({ name: "", description: "", rule_type: "keyword", severity: "warning", category: "", keywords: "" });
        fetchRules();
      }
    } catch (err) {
      console.error('Failed to create rule:', err);
    }
  };

  const filteredRules = rules.filter(rule => 
    rule.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    rule.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-amber-600" />
            Compliance
          </h1>
          <p className="text-slate-500 mt-1">
            Manage compliance rules and automated checks
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Rule
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{rules.length}</div>
              <div className="text-sm text-slate-500">Total Rules</div>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{rules.filter(r => r.active).length}</div>
              <div className="text-sm text-slate-500">Active</div>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{rules.filter(r => r.severity === 'warning').length}</div>
              <div className="text-sm text-slate-500">Warnings</div>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
              <XCircle className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{rules.filter(r => r.severity === 'block' || r.severity === 'error').length}</div>
              <div className="text-sm text-slate-500">Blockers</div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6">
        <div className="flex gap-4">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search rules..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>
          <div className="relative">
            <select
              value={selectedCategory || ""}
              onChange={(e) => setSelectedCategory(e.target.value || null)}
              className="appearance-none pl-4 pr-10 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.category} value={cat.category}>
                  {cat.category} ({cat.count})
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Rules List */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-slate-300 border-t-amber-600 rounded-full animate-spin" />
        </div>
      ) : filteredRules.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <ShieldCheck className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-900 mb-2">No compliance rules</h3>
          <p className="text-slate-500 mb-4">
            Create rules to automatically check content for compliance
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700"
          >
            <Plus className="w-4 h-4" />
            Create First Rule
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRules.map((rule) => {
            const severity = getSeverityStyle(rule.severity);
            const SeverityIcon = severity.icon;

            return (
              <div
                key={rule.id}
                className="bg-white rounded-xl border border-slate-200 p-5 hover:border-amber-200 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${severity.bg} ${severity.text}`}>
                        <SeverityIcon className="w-3 h-3" />
                        {rule.severity}
                      </span>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs rounded-full">
                        {ruleTypeLabels[rule.rule_type] || rule.rule_type}
                      </span>
                      {rule.category && (
                        <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-xs rounded-full">
                          {rule.category}
                        </span>
                      )}
                      {!rule.active && (
                        <span className="px-2 py-0.5 bg-slate-200 text-slate-500 text-xs rounded-full">
                          Inactive
                        </span>
                      )}
                    </div>
                    <h3 className="font-medium text-slate-900 mb-1">{rule.name}</h3>
                    {rule.description && (
                      <p className="text-sm text-slate-500">{rule.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button className="p-2 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-lg" title="Test Rule">
                      <Play className="w-4 h-4" />
                    </button>
                    <button className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="Edit">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
            <h2 className="text-xl font-semibold mb-4">Create Compliance Rule</h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Rule Name *</label>
                <input
                  type="text"
                  value={newRule.name}
                  onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                  placeholder="e.g., Block Competitor Mentions"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  value={newRule.description}
                  onChange={(e) => setNewRule({ ...newRule, description: e.target.value })}
                  placeholder="What does this rule check for?"
                  rows={2}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Rule Type</label>
                  <select
                    value={newRule.rule_type}
                    onChange={(e) => setNewRule({ ...newRule, rule_type: e.target.value })}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="keyword">Keyword Match</option>
                    <option value="regex">Pattern Match</option>
                    <option value="length">Length Check</option>
                    <option value="required">Required Fields</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Severity</label>
                  <select
                    value={newRule.severity}
                    onChange={(e) => setNewRule({ ...newRule, severity: e.target.value })}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="info">Info</option>
                    <option value="warning">Warning</option>
                    <option value="error">Error</option>
                    <option value="block">Block</option>
                  </select>
                </div>
              </div>

              {newRule.rule_type === 'keyword' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Keywords (comma-separated)</label>
                  <input
                    type="text"
                    value={newRule.keywords}
                    onChange={(e) => setNewRule({ ...newRule, keywords: e.target.value })}
                    placeholder="e.g., competitor1, competitor2, banned-term"
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  value={newRule.category}
                  onChange={(e) => setNewRule({ ...newRule, category: e.target.value })}
                  placeholder="e.g., Legal, Security, Brand"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateRule}
                  disabled={!newRule.name}
                  className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50"
                >
                  Create Rule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
