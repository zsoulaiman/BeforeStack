"use client";
import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, FolderOpen, Clock, Star, MoreVertical, Search, RefreshCw, ArrowLeft, Boxes } from "lucide-react";
import { useState, useEffect } from "react";

// Types
type CloudProvider = 'gcp' | 'aws' | 'azure';

interface Project {
  id: string;
  name: string;
  clientName: string;
  provider: CloudProvider;
  purpose: string;
  description: string;
  architects: string;
  createdAt: string;
  serviceAccountLoaded: boolean;
}

interface SavedArchitecture {
  id: string;
  name: string;
  lastModified: string;
  components: number;
  starred: boolean;
  projectId: string;
}

const templates = [
  { name: "Microservices", icon: "🔷" },
  { name: "Serverless", icon: "⚡" },
  { name: "Data Lake", icon: "🌊" },
  { name: "ML Pipeline", icon: "🤖" },
];

const getProviderInfo = (provider: CloudProvider) => {
  switch (provider) {
    case 'gcp': return { name: 'Google Cloud', icon: '☁️' };
    case 'aws': return { name: 'AWS', icon: '🔶' };
    case 'azure': return { name: 'Azure', icon: '🔷' };
  }
};

// Get project from localStorage
const getProjectById = (id: string): Project | null => {
  try {
    const projects = localStorage.getItem('projects');
    if (!projects) return null;
    const projectList: Project[] = JSON.parse(projects);
    return projectList.find(p => p.id === id) || null;
  } catch {
    return null;
  }
};

export default function DesignArchitecturePage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [project, setProject] = useState<Project | null>(null);
  const [architectures, setArchitectures] = useState<SavedArchitecture[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const projectId = localStorage.getItem('selectedProjectId');
    if (!projectId) {
      // Allow access without project selection
      setIsLoading(false);
      return;
    }

    const projectData = getProjectById(projectId);
    if (!projectData) {
      setIsLoading(false);
      return;
    }

    setProject(projectData);
    
    // Load architectures for this project (placeholder - would come from API)
    // For now, show empty state
    setArchitectures([]);
    setIsLoading(false);
  }, [router]);

  const filteredArchitectures = architectures.filter(arch =>
    arch.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 text-slate-600 animate-spin" />
      </div>
    );
  }

  const providerInfo = project ? getProviderInfo(project.provider) : null;

  return (
    <div className="space-y-6">
      {/* Header with Project Context */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/platform/dashboard">
            <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5 text-slate-600" />
            </button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-2xl">
              {providerInfo.icon}
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Design Architecture</h1>
              <p className="text-sm text-slate-500">{project.name} • {providerInfo.name}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* New Architecture Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-[#1e2a4a] to-[#2d3a5a] rounded-2xl p-6 text-white"
        >
          <h2 className="text-xl font-semibold mb-2">Create New Architecture</h2>
          <p className="text-white/70 text-sm mb-6">
            Design cloud infrastructure for {project.clientName}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/design-architecture/designer"
              className="inline-flex items-center gap-2 px-5 py-3 bg-white text-[#1e2a4a] rounded-xl font-medium hover:bg-gray-100 transition-colors"
            >
              <Plus className="w-5 h-5" />
              New Architecture
            </Link>
            <Link
              href="/design-architecture/discovery"
              className="inline-flex items-center gap-2 px-5 py-3 bg-white/10 text-white border border-white/20 rounded-xl font-medium hover:bg-white/20 transition-colors"
            >
              <Boxes className="w-5 h-5" />
              Import from Discovery
            </Link>
          </div>
        </motion.div>

        {/* Templates Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
        >
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Start from Template</h2>
          <div className="grid grid-cols-2 gap-3">
            {templates.map((template) => (
              <button
                key={template.name}
                className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors text-left"
              >
                <span className="text-2xl">{template.icon}</span>
                <span className="text-sm font-medium text-gray-700">{template.name}</span>
              </button>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Saved Architectures for this Project */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FolderOpen className="w-5 h-5 text-gray-400" />
            <h2 className="text-lg font-semibold text-gray-900">Saved Architectures</h2>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search architectures..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1e2a4a]/20"
            />
          </div>
        </div>

        <div className="divide-y divide-gray-100">
          {filteredArchitectures.map((arch, index) => (
            <motion.div
              key={arch.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-purple-100 rounded-xl flex items-center justify-center">
                  <span className="text-xl">📐</span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium text-gray-900">{arch.name}</h3>
                    {arch.starred && <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />}
                  </div>
                  <div className="flex items-center gap-3 text-sm text-gray-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {arch.lastModified}
                    </span>
                    <span>{arch.components} components</span>
                  </div>
                </div>
              </div>
              <button className="p-2 text-gray-400 hover:text-gray-600 opacity-0 group-hover:opacity-100 transition-all">
                <MoreVertical className="w-5 h-5" />
              </button>
            </motion.div>
          ))}
        </div>

        {filteredArchitectures.length === 0 && (
          <div className="px-6 py-12 text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-4">
              <FolderOpen className="w-8 h-8 text-slate-400" />
            </div>
            <p className="text-gray-500 mb-2">No architectures yet</p>
            <p className="text-sm text-gray-400">Create your first architecture for {project.name}</p>
          </div>
        )}
      </div>
    </div>
  );
}
