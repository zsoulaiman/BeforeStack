"use client";
import { motion } from "framer-motion";
import { Network, GitBranch, Boxes, FileJson, FileCode, Database } from "lucide-react";

interface ArchitectureVariantProps {
  variant: "diagram" | "proposal" | "export";
}

export default function ArchitectureVariants({ variant }: ArchitectureVariantProps) {
  if (variant === "diagram") {
    return (
      <div className="relative rounded-2xl overflow-hidden bg-[#141414] border border-gray-800">
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[length:20px_20px]" />
        <div className="relative p-6">
          <div className="flex items-center justify-between mb-4 border-b border-gray-800 pb-4">
             <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-500/20 border border-red-500/50" />
                <div className="w-3 h-3 rounded-full bg-yellow-500/20 border border-yellow-500/50" />
                <div className="w-3 h-3 rounded-full bg-green-500/20 border border-green-500/50" />
             </div>
             <div className="px-2 py-1 rounded bg-gray-800 text-[10px] text-gray-400 font-mono">
                architecture.json
             </div>
          </div>
          
          <div className="flex gap-4">
             {/* Palette */}
             <div className="w-12 flex flex-col gap-3 items-center pt-2 border-r border-gray-800 pr-4">
                <div className="p-2 rounded bg-[#F97316]/10 text-[#F97316]"><Network className="w-4 h-4" /></div>
                <div className="p-2 rounded hover:bg-gray-800 text-gray-500"><Database className="w-4 h-4" /></div>
                <div className="p-2 rounded hover:bg-gray-800 text-gray-500"><Boxes className="w-4 h-4" /></div>
             </div>
             
             {/* Canvas Area */}
             <div className="flex-1 relative h-48">
                {/* Node A */}
                <motion.div 
                   className="absolute top-4 left-4 p-3 rounded-lg bg-[#1a1a1a] border border-gray-700 w-32"
                   initial={{ opacity: 0, scale: 0.8 }}
                   whileInView={{ opacity: 1, scale: 1 }}
                   transition={{ duration: 0.4 }}
                >
                   <div className="flex items-center gap-2 mb-2">
                      <Network className="w-3 h-3 text-[#F97316]" />
                      <div className="text-xs text-gray-200 font-medium">Load Balancer</div>
                   </div>
                   <div className="h-1 w-full bg-gray-800 rounded mb-1" />
                   <div className="h-1 w-2/3 bg-gray-800 rounded" />
                </motion.div>

                {/* Node B */}
                <motion.div 
                   className="absolute top-24 right-8 p-3 rounded-lg bg-[#1a1a1a] border border-gray-700 w-32"
                   initial={{ opacity: 0, scale: 0.8 }}
                   whileInView={{ opacity: 1, scale: 1 }}
                   transition={{ duration: 0.4, delay: 0.2 }}
                >
                   <div className="flex items-center gap-2 mb-2">
                      <Database className="w-3 h-3 text-orange-500" />
                      <div className="text-xs text-gray-200 font-medium">Cloud SQL</div>
                   </div>
                   <div className="h-1 w-full bg-gray-800 rounded mb-1" />
                   <div className="h-1 w-2/3 bg-gray-800 rounded" />
                </motion.div>
                
                {/* Connection Line Animation */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                   <motion.path
                      d="M 100 45 C 150 45, 150 120, 200 120"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                      initial={{ pathLength: 0, opacity: 0 }}
                      whileInView={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 1, delay: 0.5 }}
                   />
                </svg>
             </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "proposal") {
    return (
      <div className="relative rounded-2xl overflow-hidden bg-[#141414] border border-gray-800">
        <div className="flex">
           {/* Sidebar */}
           <div className="w-16 bg-[#1a1a1a] border-r border-gray-800 flex flex-col items-center py-6 gap-4">
              <div className="w-8 h-8 rounded bg-gray-800" />
              <div className="w-8 h-8 rounded bg-gray-800" />
              <div className="w-8 h-8 rounded bg-gray-800" />
           </div>
           
           {/* Document */}
           <div className="flex-1 p-6 relative">
              <motion.div
                 className="bg-white text-black p-6 rounded shadow-lg min-h-[200px] w-[90%] mx-auto origin-top"
                 initial={{ y: 20, opacity: 0 }}
                 whileInView={{ y: 0, opacity: 1 }}
                 transition={{ duration: 0.5 }}
              >
                 <div className="h-4 w-1/3 bg-gray-300 rounded mb-4" />
                 <div className="space-y-2">
                    <div className="h-2 w-full bg-gray-100 rounded" />
                    <div className="h-2 w-full bg-gray-100 rounded" />
                    <div className="h-2 w-2/3 bg-gray-100 rounded" />
                 </div>
                 
                 <div className="mt-6 flex gap-4">
                    <div className="w-1/2 h-20 bg-gray-50 border border-gray-200 rounded flex items-center justify-center">
                       <div className="w-8 h-8 rounded-full bg-gray-200" />
                    </div>
                    <div className="w-1/2 space-y-2">
                       <div className="h-2 w-full bg-gray-100 rounded" />
                       <div className="h-2 w-full bg-gray-100 rounded" />
                    </div>
                 </div>
              </motion.div>
              
              {/* Floating Badge */}
              <motion.div
                 className="absolute top-4 right-4 bg-orange-500 text-white text-xs font-bold px-3 py-1 rounded-full shadow-lg flex items-center gap-1"
                 initial={{ scale: 0, rotate: -10 }}
                 whileInView={{ scale: 1, rotate: 0 }}
                 transition={{ type: "spring", delay: 0.4 }}
              >
                 Generated in 2m
              </motion.div>
           </div>
        </div>
      </div>
    );
  }

  // export variant
  return (
    <div className="relative rounded-2xl overflow-hidden bg-[#141414] border border-gray-800 p-6">
       <div className="grid grid-cols-2 gap-4">
          <motion.div
             className="bg-[#1a1a1a] p-4 rounded-xl border border-gray-800 hover:border-[#F97316]/50 transition-colors group cursor-pointer"
             initial={{ opacity: 0, x: -20 }}
             whileInView={{ opacity: 1, x: 0 }}
             transition={{ duration: 0.3 }}
          >
             <FileJson className="w-8 h-8 text-yellow-500 mb-3" />
             <h4 className="text-white font-medium text-sm">Terraform</h4>
             <p className="text-gray-500 text-xs mt-1">Infrastructure as Code</p>
             <div className="mt-3 flex gap-1">
                <div className="h-1 w-8 bg-gray-700 rounded" />
                <div className="h-1 w-4 bg-gray-700 rounded" />
             </div>
          </motion.div>
          
          <motion.div
             className="bg-[#1a1a1a] p-4 rounded-xl border border-gray-800 hover:border-[#F97316]/50 transition-colors group cursor-pointer"
             initial={{ opacity: 0, x: 20 }}
             whileInView={{ opacity: 1, x: 0 }}
             transition={{ duration: 0.3, delay: 0.1 }}
          >
             <FileCode className="w-8 h-8 text-orange-500 mb-3" />
             <h4 className="text-white font-medium text-sm">Python Diagrams</h4>
             <p className="text-gray-500 text-xs mt-1">Diagrams as Code</p>
             <div className="mt-3 flex gap-1">
                <div className="h-1 w-6 bg-gray-700 rounded" />
                <div className="h-1 w-10 bg-gray-700 rounded" />
             </div>
          </motion.div>
          
          <motion.div
             className="bg-[#1a1a1a] p-4 rounded-xl border border-gray-800 hover:border-[#F97316]/50 transition-colors group cursor-pointer"
             initial={{ opacity: 0, y: 20 }}
             whileInView={{ opacity: 1, y: 0 }}
             transition={{ duration: 0.3, delay: 0.2 }}
          >
             <GitBranch className="w-8 h-8 text-red-500 mb-3" />
             <h4 className="text-white font-medium text-sm">Draw.io</h4>
             <p className="text-gray-500 text-xs mt-1">Editable XML</p>
             <div className="mt-3 flex gap-1">
                <div className="h-1 w-5 bg-gray-700 rounded" />
                <div className="h-1 w-3 bg-gray-700 rounded" />
             </div>
          </motion.div>

          <motion.div
             className="bg-[#1a1a1a] p-4 rounded-xl border border-gray-800 hover:border-[#F97316]/50 transition-colors group cursor-pointer"
             initial={{ opacity: 0, y: 20 }}
             whileInView={{ opacity: 1, y: 0 }}
             transition={{ duration: 0.3, delay: 0.3 }}
          >
             <Boxes className="w-8 h-8 text-green-500 mb-3" />
             <h4 className="text-white font-medium text-sm">Presentation</h4>
             <p className="text-gray-500 text-xs mt-1">PowerPoint / Google Slides</p>
             <div className="mt-3 flex gap-1">
                <div className="h-1 w-8 bg-gray-700 rounded" />
                <div className="h-1 w-8 bg-gray-700 rounded" />
             </div>
          </motion.div>
       </div>
    </div>
  );
}
