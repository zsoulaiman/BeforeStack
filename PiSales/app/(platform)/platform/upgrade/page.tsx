"use client";

import { useState, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { 
  Plus, Trash2, Building2, FolderOpen, Link as LinkIcon, Calculator, Check, X, Sparkles,
  Bot, Mic, FileText, PenTool, Map, MessageSquare, BookOpen, LayoutDashboard, Lightbulb,
  ArrowRight, GripVertical, Crown, Calendar, Users, Headphones, Settings, Shield, Zap,
  Phone, Video, Clock, CheckCircle, Star, Loader2, CreditCard, Lock
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type PlanType = 'custom' | 'enterprise';

// Feature definitions with pricing for Custom plan
const FEATURES = [
  { id: "dashboard", name: "Dashboard", icon: LayoutDashboard, price: 0, included: true, mandatory: false },
  { id: "presales-bot", name: "Diana AI", icon: Bot, price: 15, included: true, mandatory: true },
  // Analysis & Design
  { id: "design-architecture", name: "Design Architecture", icon: PenTool, price: 20, included: false, mandatory: false },
  { id: "presales-cycle", name: "Presales Cycle", icon: FileText, price: 0, included: false, mandatory: false, enterpriseOnly: true },
  { id: "project-mapping", name: "Project Mapping", icon: Map, price: 3, included: false, mandatory: false },
  { id: "qa", name: "Project Q&A", icon: MessageSquare, price: 0, included: false, mandatory: false, enterpriseOnly: true },
  // Tools & Documents
  { id: "documentation", name: "Documentation", icon: BookOpen, price: 5, included: false, mandatory: false },
  { id: "rfp-preparation", name: "Proposal Preparation", icon: FileText, price: 15, included: false, mandatory: false },
  { id: "rfp-analysis", name: "RFP Analysis", icon: FileText, price: 12, included: false, mandatory: false },
  { id: "document-creator", name: "Document Creator", icon: PenTool, price: 0, included: true, mandatory: false },
  { id: "meeting-notes", name: "Meeting Notes", icon: Mic, price: 0, included: false, mandatory: false, enterpriseOnly: true },
  // Resources
  { id: "skus", name: "SKUs", icon: Lightbulb, price: 0, included: true, mandatory: false },
  { id: "knowledge-bank", name: "Knowledge Bank", icon: BookOpen, price: 0, included: false, mandatory: false, enterpriseOnly: true },
  { id: "storage", name: "Storage", icon: FolderOpen, price: 0, included: false, mandatory: false, enterpriseOnly: true },
];

// Enterprise features
const ENTERPRISE_FEATURES = [
  { id: "unified-platform", name: "Unified Platform for All Architects", icon: Users, description: "Centralized workspace for your entire team" },
  { id: "advanced-dashboard", name: "Advanced Dashboard with More KPIs", icon: LayoutDashboard, description: "Extended analytics and insights" },
  { id: "voice-chat", name: "Voice Chat with Diana", icon: Mic, description: "Talk to Diana AI directly" },
  { id: "infra-migration", name: "Infrastructure Migration Support", icon: Zap, description: "We migrate your infra to our system" },
  { id: "solution-architect", name: "Solution Architect Support", icon: Shield, description: "Expert support in client meetings" },
  { id: "project-setup", name: "Project Setup & Configuration", icon: Settings, description: "Best practices architecture setup" },
  { id: "implementation-team", name: "Implementation Team Available", icon: Headphones, description: "Our team for project implementation" },
  { id: "priority-support", name: "Priority Support 24/7", icon: Phone, description: "Dedicated support channel" },
];

// Base pricing
const FREE_ORGS = 2;
const EXTRA_ORG_PRICE = 2;
const PROJECT_PRICE = 5;
const MAX_PROJECTS_PER_ORG = 5;
const DIANA_DISCOUNT_THRESHOLD = 3;
const DIANA_DISCOUNT = 0.30;

interface Project {
  id: string;
  name: string;
  features: string[];
}

interface Organization {
  id: string;
  name: string;
  projects: Project[];
}

export default function UpgradePage() {
  const { user } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<PlanType | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [editingOrgId, setEditingOrgId] = useState<string | null>(null);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [draggedProject, setDraggedProject] = useState<{ projectId: string; orgId: string } | null>(null);
  const [showMeetingScheduler, setShowMeetingScheduler] = useState(false);
  const [meetingForm, setMeetingForm] = useState({ name: '', email: '', company: '', message: '', preferredDate: '' });
  const [meetingSubmitted, setMeetingSubmitted] = useState(false);
  
  // Checkout state
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);

  // Organization and project management functions
  const addOrganization = () => {
    const newOrg: Organization = { id: `org-${Date.now()}`, name: "New Organization", projects: [] };
    setOrganizations([...organizations, newOrg]);
    setEditingOrgId(newOrg.id);
  };

  const updateOrgName = (orgId: string, name: string) => {
    setOrganizations(orgs => orgs.map(org => org.id === orgId ? { ...org, name } : org));
  };

  const deleteOrganization = (orgId: string) => {
    setOrganizations(orgs => orgs.filter(org => org.id !== orgId));
    if (selectedProjectId) {
      const org = organizations.find(o => o.projects.some(p => p.id === selectedProjectId));
      if (org?.id === orgId) setSelectedProjectId(null);
    }
  };

  const addProject = (orgId: string) => {
    const org = organizations.find(o => o.id === orgId);
    if (org && org.projects.length >= MAX_PROJECTS_PER_ORG) return;
    const newProject: Project = { id: `proj-${Date.now()}`, name: "New Project", features: FEATURES.filter(f => f.included).map(f => f.id) };
    setOrganizations(orgs => orgs.map(org => org.id === orgId ? { ...org, projects: [...org.projects, newProject] } : org));
    setEditingProjectId(newProject.id);
    setSelectedProjectId(newProject.id);
  };

  const updateProjectName = (orgId: string, projectId: string, name: string) => {
    setOrganizations(orgs => orgs.map(org => org.id === orgId ? { ...org, projects: org.projects.map(p => p.id === projectId ? { ...p, name } : p) } : org));
  };

  const deleteProject = (orgId: string, projectId: string) => {
    setOrganizations(orgs => orgs.map(org => org.id === orgId ? { ...org, projects: org.projects.filter(p => p.id !== projectId) } : org));
    if (selectedProjectId === projectId) setSelectedProjectId(null);
  };

  const toggleFeature = (orgId: string, projectId: string, featureId: string) => {
    const feature = FEATURES.find(f => f.id === featureId);
    if (feature?.mandatory || feature?.enterpriseOnly) return;
    setOrganizations(orgs => orgs.map(org => org.id === orgId ? { ...org, projects: org.projects.map(p => p.id === projectId ? { ...p, features: p.features.includes(featureId) ? p.features.filter(f => f !== featureId) : [...p.features, featureId] } : p) } : org));
  };

  const handleDragStart = (projectId: string, orgId: string) => setDraggedProject({ projectId, orgId });

  const handleDrop = (targetOrgId: string) => {
    if (!draggedProject || draggedProject.orgId === targetOrgId) { setDraggedProject(null); return; }
    const sourceOrg = organizations.find(o => o.id === draggedProject.orgId);
    const project = sourceOrg?.projects.find(p => p.id === draggedProject.projectId);
    if (!project) { setDraggedProject(null); return; }
    setOrganizations(orgs => orgs.map(org => {
      if (org.id === draggedProject.orgId) return { ...org, projects: org.projects.filter(p => p.id !== draggedProject.projectId) };
      if (org.id === targetOrgId) return { ...org, projects: [...org.projects, project] };
      return org;
    }));
    setDraggedProject(null);
  };

  const DIANA_PRICE = FEATURES.find(f => f.id === 'presales-bot')?.price || 15;

  const calculateOrgCost = useCallback(() => Math.max(0, organizations.length - FREE_ORGS) * EXTRA_ORG_PRICE, [organizations.length]);
  const calculateProjectCost = useCallback(() => organizations.reduce((sum, org) => sum + org.projects.length, 0) * PROJECT_PRICE, [organizations]);
  const calculateDianaCost = useCallback(() => {
    const totalProjects = organizations.reduce((sum, org) => sum + org.projects.length, 0);
    const hasDiscount = totalProjects >= DIANA_DISCOUNT_THRESHOLD;
    return Math.round(totalProjects * (hasDiscount ? DIANA_PRICE * (1 - DIANA_DISCOUNT) : DIANA_PRICE) * 100) / 100;
  }, [organizations, DIANA_PRICE]);
  const hasDiscount = useCallback(() => organizations.reduce((sum, org) => sum + org.projects.length, 0) >= DIANA_DISCOUNT_THRESHOLD, [organizations]);

  const calculateCost = useCallback(() => {
    let total = calculateOrgCost() + calculateProjectCost() + calculateDianaCost();
    organizations.forEach(org => org.projects.forEach(project => project.features.forEach(featureId => {
      const feature = FEATURES.find(f => f.id === featureId);
      if (feature && !feature.mandatory && feature.price > 0) total += feature.price;
    })));
    return Math.round(total * 100) / 100;
  }, [organizations, calculateOrgCost, calculateProjectCost, calculateDianaCost]);

  const getSelectedProject = () => {
    for (const org of organizations) {
      const project = org.projects.find(p => p.id === selectedProjectId);
      if (project) return { org, project };
    }
    return null;
  };

  const handleMeetingSubmit = () => {
    // In production, this would send to your backend/calendar API
    console.log('Meeting request:', meetingForm);
    setMeetingSubmitted(true);
  };

  // Handle checkout with LemonSqueezy
  const handleCheckout = async () => {
    if (organizations.length === 0) return;
    
    setIsCheckoutLoading(true);
    setCheckoutError(null);
    setShowCheckoutModal(true);

    try {
      const response = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planType: selectedPlan || 'custom',
          monthlyAmount: calculateCost(),
          organizations: organizations.map(org => ({
            id: org.id,
            name: org.name,
            projects: org.projects.map(p => ({
              id: p.id,
              name: p.name,
              features: p.features,
            })),
          })),
          email: user?.email,
          name: user?.name,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create checkout');
      }

      // Redirect to LemonSqueezy checkout
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        throw new Error('No checkout URL received');
      }
    } catch (error) {
      console.error('Checkout error:', error);
      setCheckoutError(error instanceof Error ? error.message : 'Failed to start checkout');
      setIsCheckoutLoading(false);
    }
  };

  const selectedData = getSelectedProject();

  // Plan Selection View
  if (!selectedPlan) {
    return (
      <div className="min-h-[calc(100vh-120px)] bg-gradient-to-br from-slate-50 to-slate-100 py-8">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-12">
            <h1 className="text-4xl font-bold text-slate-900 mb-4">Choose Your Plan</h1>
            <p className="text-xl text-slate-600">Select the plan that best fits your needs</p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            {/* Custom Plan */}
            <motion.div
              whileHover={{ scale: 1.02, y: -5 }}
              className="bg-white rounded-3xl shadow-xl border-2 border-slate-200 overflow-hidden cursor-pointer"
              onClick={() => setSelectedPlan('custom')}
            >
              <div className="p-8 bg-gradient-to-br from-amber-500 to-orange-600 text-white">
                <div className="flex items-center gap-3 mb-4">
                  <Settings className="w-8 h-8" />
                  <h2 className="text-2xl font-bold">Custom</h2>
                </div>
                <p className="text-amber-100 mb-4">Build your own plan with the features you need</p>
                <div className="text-3xl font-bold">Pay as you go</div>
                <p className="text-amber-200 text-sm mt-1">Based on your configuration</p>
              </div>
              <div className="p-8">
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700">Choose your own features per project</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700">First 2 organizations free</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700">Diana AI included ($15/project)</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700">30% discount on 3+ projects</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700">Scale as you grow</span>
                  </li>
                </ul>
                <button className="w-full mt-8 py-4 bg-gradient-to-r from-amber-500 to-orange-600 text-white rounded-xl font-semibold flex items-center justify-center gap-2 hover:from-amber-600 hover:to-orange-700 transition-all">
                  Configure Custom Plan
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </motion.div>

            {/* Enterprise Plan */}
            <motion.div
              whileHover={{ scale: 1.02, y: -5 }}
              className="bg-white rounded-3xl shadow-xl border-2 border-purple-300 overflow-hidden cursor-pointer relative"
              onClick={() => setSelectedPlan('enterprise')}
            >
              <div className="absolute top-4 right-4 bg-purple-600 text-white px-3 py-1 rounded-full text-sm font-medium flex items-center gap-1">
                <Star className="w-4 h-4" /> Most Popular
              </div>
              <div className="p-8 bg-gradient-to-br from-purple-600 to-indigo-700 text-white">
                <div className="flex items-center gap-3 mb-4">
                  <Crown className="w-8 h-8" />
                  <h2 className="text-2xl font-bold">Enterprise</h2>
                </div>
                <p className="text-purple-200 mb-4">Complete solution with dedicated support</p>
                <div className="text-3xl font-bold">Custom Pricing</div>
                <p className="text-purple-200 text-sm mt-1">Contact us for a quote</p>
              </div>
              <div className="p-8">
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-purple-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700"><strong>Unified platform</strong> for all architects</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-purple-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700"><strong>Advanced dashboard</strong> with extended KPIs</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-purple-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700"><strong>Voice Chat</strong> with Diana AI</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-purple-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700"><strong>Infrastructure migration</strong> to our system</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-purple-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700"><strong>Solution Architect</strong> for client meetings</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-purple-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700"><strong>Project setup</strong> with best practices</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-purple-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700"><strong>Implementation team</strong> available</span>
                  </li>
                </ul>
                <button className="w-full mt-8 py-4 bg-gradient-to-r from-purple-600 to-indigo-700 text-white rounded-xl font-semibold flex items-center justify-center gap-2 hover:from-purple-700 hover:to-indigo-800 transition-all">
                  Schedule a Meeting
                  <Calendar className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          </div>

          {/* Comparison Table */}
          <div className="mt-16 max-w-4xl mx-auto">
            <h3 className="text-2xl font-bold text-slate-900 text-center mb-8">Feature Comparison</h3>
            <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="text-left px-6 py-4 text-slate-700 font-semibold">Feature</th>
                    <th className="text-center px-6 py-4 text-amber-600 font-semibold">Custom</th>
                    <th className="text-center px-6 py-4 text-purple-600 font-semibold">Enterprise</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr><td className="px-6 py-4 text-slate-700">Diana AI Assistant</td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td></tr>
                  <tr><td className="px-6 py-4 text-slate-700">Dashboard</td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td><td className="text-center px-6 py-4"><span className="text-purple-600 font-medium">Advanced</span></td></tr>
                  <tr><td className="px-6 py-4 text-slate-700">Design Architecture</td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td></tr>
                  <tr><td className="px-6 py-4 text-slate-700">Presales Cycle</td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td></tr>
                  <tr><td className="px-6 py-4 text-slate-700">Voice Chat with Diana</td><td className="text-center px-6 py-4"><X className="w-5 h-5 text-slate-300 mx-auto" /></td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td></tr>
                  <tr><td className="px-6 py-4 text-slate-700">Unified Team Platform</td><td className="text-center px-6 py-4"><X className="w-5 h-5 text-slate-300 mx-auto" /></td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td></tr>
                  <tr><td className="px-6 py-4 text-slate-700">Infrastructure Migration</td><td className="text-center px-6 py-4"><X className="w-5 h-5 text-slate-300 mx-auto" /></td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td></tr>
                  <tr><td className="px-6 py-4 text-slate-700">Solution Architect Support</td><td className="text-center px-6 py-4"><X className="w-5 h-5 text-slate-300 mx-auto" /></td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td></tr>
                  <tr><td className="px-6 py-4 text-slate-700">Implementation Team</td><td className="text-center px-6 py-4"><X className="w-5 h-5 text-slate-300 mx-auto" /></td><td className="text-center px-6 py-4"><Check className="w-5 h-5 text-green-500 mx-auto" /></td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Enterprise Plan - Meeting Scheduler
  if (selectedPlan === 'enterprise') {
    return (
      <div className="min-h-[calc(100vh-120px)] bg-gradient-to-br from-purple-50 to-indigo-50 py-8">
        <div className="max-w-4xl mx-auto px-4">
          <button onClick={() => setSelectedPlan(null)} className="flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-6">
            <ArrowRight className="w-4 h-4 rotate-180" /> Back to Plans
          </button>

          <div className="bg-white rounded-3xl shadow-xl overflow-hidden">
            <div className="p-8 bg-gradient-to-br from-purple-600 to-indigo-700 text-white">
              <div className="flex items-center gap-3 mb-4">
                <Crown className="w-10 h-10" />
                <div>
                  <h1 className="text-3xl font-bold">Enterprise Plan</h1>
                  <p className="text-purple-200">Complete solution for your organization</p>
                </div>
              </div>
            </div>

            <div className="p-8">
              {/* Enterprise Features */}
              <div className="mb-8">
                <h3 className="text-xl font-semibold text-slate-900 mb-4">What's Included</h3>
                <div className="grid md:grid-cols-2 gap-4">
                  {ENTERPRISE_FEATURES.map((feature) => {
                    const Icon = feature.icon;
                    return (
                      <div key={feature.id} className="flex items-start gap-3 p-4 bg-purple-50 rounded-xl">
                        <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                          <Icon className="w-5 h-5 text-purple-600" />
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{feature.name}</p>
                          <p className="text-sm text-slate-600">{feature.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Meeting Scheduler */}
              {!meetingSubmitted ? (
                <div className="border-t border-slate-200 pt-8">
                  <h3 className="text-xl font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <Calendar className="w-6 h-6 text-purple-600" />
                    Schedule a Meeting
                  </h3>
                  <p className="text-slate-600 mb-6">Let's discuss your requirements and create a custom quote for your organization.</p>
                  
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Your Name *</label>
                      <input
                        type="text"
                        value={meetingForm.name}
                        onChange={(e) => setMeetingForm({ ...meetingForm, name: e.target.value })}
                        className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                        placeholder="John Doe"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Email *</label>
                      <input
                        type="email"
                        value={meetingForm.email}
                        onChange={(e) => setMeetingForm({ ...meetingForm, email: e.target.value })}
                        className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                        placeholder="john@company.com"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Company *</label>
                      <input
                        type="text"
                        value={meetingForm.company}
                        onChange={(e) => setMeetingForm({ ...meetingForm, company: e.target.value })}
                        className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                        placeholder="Acme Inc."
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Preferred Date</label>
                      <input
                        type="date"
                        value={meetingForm.preferredDate}
                        onChange={(e) => setMeetingForm({ ...meetingForm, preferredDate: e.target.value })}
                        className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 mb-1">Tell us about your needs</label>
                      <textarea
                        value={meetingForm.message}
                        onChange={(e) => setMeetingForm({ ...meetingForm, message: e.target.value })}
                        rows={4}
                        className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                        placeholder="Number of architects, projects, specific requirements..."
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleMeetingSubmit}
                    disabled={!meetingForm.name || !meetingForm.email || !meetingForm.company}
                    className="w-full mt-6 py-4 bg-gradient-to-r from-purple-600 to-indigo-700 text-white rounded-xl font-semibold flex items-center justify-center gap-2 hover:from-purple-700 hover:to-indigo-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Video className="w-5 h-5" />
                    Request Meeting
                  </button>
                </div>
              ) : (
                <div className="border-t border-slate-200 pt-8 text-center">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-green-600" />
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 mb-2">Meeting Request Sent!</h3>
                  <p className="text-slate-600 mb-6">We'll contact you at {meetingForm.email} within 24 hours to schedule your meeting.</p>
                  <button onClick={() => { setMeetingSubmitted(false); setMeetingForm({ name: '', email: '', company: '', message: '', preferredDate: '' }); }} className="text-purple-600 hover:text-purple-700 font-medium">
                    Submit Another Request
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Custom Plan - Original Configuration View
  return (
    <div className="min-h-[calc(100vh-120px)] bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="max-w-7xl mx-auto">
        <button onClick={() => setSelectedPlan(null)} className="flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-6">
          <ArrowRight className="w-4 h-4 rotate-180" /> Back to Plans
        </button>

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Settings className="w-8 h-8 text-amber-600" />
            <h1 className="text-3xl font-bold text-slate-900">Custom Plan</h1>
          </div>
          <p className="text-slate-600">Configure your organizations, projects, and features to build your perfect plan</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Panel - Organization Map */}
          <div className="lg:col-span-2 space-y-4">
            <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={addOrganization}
              className="w-full p-6 border-2 border-dashed border-amber-300 rounded-2xl bg-amber-50/50 hover:bg-amber-100/50 transition-colors flex items-center justify-center gap-3 text-amber-700 font-medium">
              <Plus className="w-5 h-5" /> Add Organization
            </motion.button>

            <AnimatePresence>
              {organizations.map((org) => (
                <motion.div key={org.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
                  className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden" onDragOver={(e) => e.preventDefault()} onDrop={() => handleDrop(org.id)}>
                  <div className="p-4 bg-gradient-to-r from-stone-800 to-stone-900 text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Building2 className="w-5 h-5 text-amber-400" />
                      {editingOrgId === org.id ? (
                        <input type="text" value={org.name} onChange={(e) => updateOrgName(org.id, e.target.value)} onBlur={() => setEditingOrgId(null)} onKeyDown={(e) => e.key === "Enter" && setEditingOrgId(null)} autoFocus className="bg-stone-700 px-2 py-1 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-400" />
                      ) : (
                        <span role="button" tabIndex={0} onClick={() => setEditingOrgId(org.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setEditingOrgId(org.id); } }} className="cursor-pointer hover:text-amber-300 transition-colors">{org.name}</span>
                      )}
                      <span className={`text-xs px-2 py-0.5 rounded-full ${organizations.indexOf(org) < FREE_ORGS ? 'bg-green-600' : 'bg-amber-600'}`}>
                        {organizations.indexOf(org) < FREE_ORGS ? 'Free' : `$${EXTRA_ORG_PRICE}/mo`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-stone-400">{org.projects.length}/{MAX_PROJECTS_PER_ORG}</span>
                      <button onClick={() => addProject(org.id)} disabled={org.projects.length >= MAX_PROJECTS_PER_ORG} className={`p-1.5 rounded-lg transition-colors ${org.projects.length >= MAX_PROJECTS_PER_ORG ? 'opacity-50 cursor-not-allowed' : 'hover:bg-stone-700'}`}><Plus className="w-4 h-4" /></button>
                      <button onClick={() => deleteOrganization(org.id)} className="p-1.5 hover:bg-red-600 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                  <div className="p-4">
                    {org.projects.length === 0 ? (
                      <div className="text-center py-8 text-slate-400"><FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-50" /><p className="text-sm">No projects yet. Click + to add one (max 5).</p></div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {org.projects.map((project) => (
                          <motion.div key={project.id} draggable onDragStart={() => handleDragStart(project.id, org.id)} whileHover={{ scale: 1.02 }} onClick={() => setSelectedProjectId(project.id)}
                            className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${selectedProjectId === project.id ? "border-amber-500 bg-amber-50" : "border-slate-200 hover:border-amber-300 bg-slate-50"}`}>
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <GripVertical className="w-4 h-4 text-slate-400 cursor-grab" />
                                <FolderOpen className={`w-4 h-4 ${selectedProjectId === project.id ? "text-amber-600" : "text-slate-500"}`} />
                                {editingProjectId === project.id ? (
                                  <input type="text" value={project.name} onChange={(e) => updateProjectName(org.id, project.id, e.target.value)} onBlur={() => setEditingProjectId(null)} onKeyDown={(e) => e.key === "Enter" && setEditingProjectId(null)} onClick={(e) => e.stopPropagation()} autoFocus className="bg-white px-2 py-0.5 rounded text-sm border focus:outline-none focus:ring-2 focus:ring-amber-400" />
                                ) : (
                                  <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); setEditingProjectId(project.id); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setEditingProjectId(project.id); } }} className="text-sm font-medium text-slate-700 hover:text-amber-600">{project.name}</span>
                                )}
                              </div>
                              <button onClick={(e) => { e.stopPropagation(); deleteProject(org.id, project.id); }} className="p-1 hover:bg-red-100 rounded text-red-500"><X className="w-3 h-3" /></button>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {project.features.filter(f => !FEATURES.find(feat => feat.id === f)?.included).slice(0, 3).map((featureId) => {
                                const feature = FEATURES.find(f => f.id === featureId);
                                return feature ? <span key={featureId} className="text-xs bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded">{feature.name.split(" ")[0]}</span> : null;
                              })}
                              {project.features.filter(f => !FEATURES.find(feat => feat.id === f)?.included).length > 3 && <span className="text-xs text-slate-500">+{project.features.filter(f => !FEATURES.find(feat => feat.id === f)?.included).length - 3} more</span>}
                            </div>
                            <div className="mt-2 text-xs text-slate-500">${PROJECT_PRICE + project.features.reduce((sum, fId) => { const f = FEATURES.find(feat => feat.id === fId); return sum + (f && !f.mandatory && f.price > 0 ? f.price : 0); }, 0)}/mo + Diana</div>
                          </motion.div>
                        ))}
                      </div>
                    )}
                  </div>
                  {org.projects.length > 0 && <div className="px-4 pb-4"><div className="flex items-center gap-2 text-xs text-slate-400"><LinkIcon className="w-3 h-3" /><span>{org.projects.length} project{org.projects.length > 1 ? "s" : ""} linked</span></div></div>}
                </motion.div>
              ))}
            </AnimatePresence>

            {organizations.length === 0 && <div className="text-center py-16 text-slate-400"><Building2 className="w-16 h-16 mx-auto mb-4 opacity-30" /><p className="text-lg font-medium mb-2">No organizations yet</p><p className="text-sm">Click "Add Organization" to start building your plan</p></div>}
          </div>

          {/* Right Panel */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
              <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2"><Sparkles className="w-5 h-5 text-amber-500" />Project Features</h3>
              {selectedData ? (
                <div>
                  <p className="text-sm text-slate-600 mb-4">Configure features for <span className="font-medium text-amber-600">{selectedData.project.name}</span></p>
                  <div className="space-y-2">
                    {FEATURES.map((feature) => {
                      const isEnabled = selectedData.project.features.includes(feature.id);
                      const FeatureIcon = feature.icon;
                      return (
                        <button key={feature.id} onClick={() => toggleFeature(selectedData.org.id, selectedData.project.id, feature.id)} disabled={feature.mandatory || feature.enterpriseOnly}
                          className={`w-full p-3 rounded-xl flex items-center justify-between transition-all ${feature.enterpriseOnly ? "bg-purple-50 border border-purple-200 cursor-not-allowed opacity-60" : feature.mandatory ? "bg-amber-50 border border-amber-200 cursor-default" : feature.included && feature.price === 0 ? "bg-green-50 border border-green-200" : isEnabled ? "bg-purple-50 border border-purple-200 hover:bg-purple-100" : "bg-slate-50 border border-slate-200 hover:bg-slate-100"}`}>
                          <div className="flex items-center gap-3">
                            <FeatureIcon className={`w-4 h-4 ${feature.enterpriseOnly ? "text-purple-400" : feature.mandatory ? "text-amber-600" : feature.included && feature.price === 0 ? "text-green-600" : isEnabled ? "text-purple-600" : "text-slate-400"}`} />
                            <span className={`text-sm ${feature.enterpriseOnly ? "text-purple-500" : feature.mandatory ? "text-amber-700" : feature.included && feature.price === 0 ? "text-green-700" : isEnabled ? "text-purple-700" : "text-slate-600"}`}>{feature.name}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {feature.price > 0 && !feature.enterpriseOnly && <span className="text-xs text-slate-500">${feature.price}/mo</span>}
                            {feature.enterpriseOnly ? <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">Enterprise</span> : feature.mandatory ? <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">Mandatory</span> : feature.included && feature.price === 0 ? <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Free</span> : isEnabled ? <Check className="w-4 h-4 text-purple-600" /> : <Plus className="w-4 h-4 text-slate-400" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-400"><FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-50" /><p className="text-sm">Select a project to configure its features</p></div>
              )}
            </div>

            <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl shadow-lg p-6 text-white">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2"><Calculator className="w-5 h-5" />Cost Summary</h3>
              <div className="space-y-3 mb-6">
                <div className="flex justify-between text-amber-100"><span>Organizations ({organizations.length})</span><span>{organizations.length <= FREE_ORGS ? <span className="text-green-300">Free</span> : `$${calculateOrgCost()}/mo`}</span></div>
                <div className="flex justify-between text-amber-100"><span>Projects ({organizations.reduce((sum, org) => sum + org.projects.length, 0)})</span><span>${calculateProjectCost()}/mo</span></div>
                <div className="flex justify-between text-amber-100"><span>Diana AI {hasDiscount() && <span className="text-green-300 text-xs">(30% off!)</span>}</span><span>${calculateDianaCost()}/mo</span></div>
                <div className="flex justify-between text-amber-100"><span>Optional Features</span><span>${organizations.reduce((sum, org) => sum + org.projects.reduce((pSum, proj) => pSum + proj.features.reduce((fSum, fId) => { const f = FEATURES.find(feat => feat.id === fId); return fSum + (f && !f.mandatory && f.price > 0 ? f.price : 0); }, 0), 0), 0)}/mo</span></div>
                <div className="border-t border-amber-400/30 pt-3"><div className="flex justify-between text-xl font-bold"><span>Total</span><span>${calculateCost()}/mo</span></div></div>
              </div>
              <button 
                onClick={handleCheckout}
                disabled={organizations.length === 0 || isCheckoutLoading} 
                className={`w-full py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all ${organizations.length === 0 || isCheckoutLoading ? "bg-white/20 text-white/50 cursor-not-allowed" : "bg-white text-amber-600 hover:bg-amber-50 hover:shadow-lg"}`}
              >
                {isCheckoutLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4" />
                    Proceed to Checkout <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
              
              {/* Security badge */}
              <div className="flex items-center justify-center gap-2 mt-3 text-amber-200 text-xs">
                <Lock className="w-3 h-3" />
                <span>Secure payment via LemonSqueezy</span>
              </div>
              
              {/* Error display */}
              {checkoutError && (
                <div className="mt-3 p-3 bg-red-500/20 border border-red-400/30 rounded-lg text-sm text-white">
                  {checkoutError}
                </div>
              )}
            </div>
            
            {/* Checkout Modal */}
            <AnimatePresence>
              {showCheckoutModal && isCheckoutLoading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50"
                >
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    className="bg-white rounded-2xl p-8 max-w-md mx-4 text-center shadow-2xl"
                  >
                    <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 mb-2">Preparing Checkout</h3>
                    <p className="text-slate-600 mb-4">
                      We&apos;re setting up your secure payment session...
                    </p>
                    <div className="flex items-center justify-center gap-2 text-sm text-slate-500">
                      <Lock className="w-4 h-4" />
                      <span>256-bit SSL encryption</span>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="bg-slate-100 rounded-xl p-4 text-sm text-slate-600">
              <p className="font-medium text-slate-700 mb-2">Pricing Breakdown:</p>
              <ul className="space-y-1">
                <li>• <span className="text-green-600">First 2 Organizations: Free</span>, then $2/mo each</li>
                <li>• Each project: $5/mo (max 5 per org)</li>
                <li>• <span className="text-amber-600">Diana AI:</span> $15/project</li>
                <li>• <span className="text-green-600">3+ projects:</span> 30% off Diana!</li>
                <li>• <span className="text-purple-600">Voice Chat:</span> Enterprise only</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
