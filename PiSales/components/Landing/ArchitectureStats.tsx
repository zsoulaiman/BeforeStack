"use client";
import { motion } from "framer-motion";
import { TrendingUp, FileText, Share2 } from "lucide-react";

const chartData = [
  { day: "Mon", manual: 45, diana: 120 },
  { day: "Tue", manual: 50, diana: 135 },
  { day: "Wed", manual: 40, diana: 150 },
  { day: "Thu", manual: 60, diana: 180 },
  { day: "Fri", manual: 55, diana: 165 },
  { day: "Sat", manual: 30, diana: 90 },
  { day: "Sun", manual: 25, diana: 80 },
];

const maxValue = 200;

export default function ArchitectureStats() {
  return (
    <div className="bg-[#141414] border border-gray-800 rounded-2xl p-6 shadow-2xl">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-white font-semibold text-lg">Design Velocity</h3>
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-gray-600" />
            <span className="text-gray-400">Manual</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#F97316]" />
            <span className="text-gray-400">Diana AI</span>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="relative h-48 flex items-end gap-3">
        {/* Y-axis labels */}
        <div className="absolute left-0 top-0 bottom-0 flex flex-col justify-between text-xs text-gray-500 pr-2">
          <span>200</span>
          <span>150</span>
          <span>100</span>
          <span>50</span>
        </div>

        {/* Bars */}
        <div className="flex-1 flex items-end justify-between gap-2 pl-10">
          {chartData.map((item, idx) => (
            <div key={idx} className="flex-1 flex items-end gap-1">
              {/* Manual bar */}
              <motion.div
                className="flex-1 bg-gray-700/50 rounded-t"
                initial={{ height: 0 }}
                animate={{ height: `${(item.manual / maxValue) * 100}%` }}
                transition={{ duration: 0.8, delay: idx * 0.1, ease: "easeOut" }}
              />
              {/* Diana bar */}
              <motion.div
                className="flex-1 bg-gradient-to-t from-[#F97316] to-[#FB923C] rounded-t"
                initial={{ height: 0 }}
                animate={{ height: `${(item.diana / maxValue) * 100}%` }}
                transition={{ duration: 0.8, delay: idx * 0.1 + 0.1, ease: "easeOut" }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* X-axis labels */}
      <div className="flex justify-between pl-10 mt-2 text-xs text-gray-500">
        {chartData.map((item, idx) => (
          <span key={idx} className="flex-1 text-center">{item.day}</span>
        ))}
      </div>

      {/* Stats row */}
      <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-orange-500/10 flex items-center justify-center">
            <TrendingUp className="w-5 h-5 text-orange-500" />
          </div>
          <div>
            <div className="text-white font-semibold">3x Faster</div>
            <div className="text-xs text-gray-500">Proposal turnaround</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-white">124</div>
          <div className="text-xs text-gray-500">Diagrams generated</div>
        </div>
      </div>

      {/* Floating tooltip */}
      <motion.div
        className="absolute top-1/3 left-1/2 bg-[#1a1a1a] border border-gray-700 rounded-lg px-3 py-2 shadow-xl"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.5, duration: 0.3 }}
      >
        <div className="text-xs text-gray-400">Wednesday</div>
        <div className="flex items-center justify-between gap-4 mt-1">
          <div className="flex items-center gap-1.5">
             <FileText className="w-3 h-3 text-gray-400" />
             <span className="text-gray-300 text-xs">Manual: 40</span>
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 mt-1">
          <div className="flex items-center gap-1.5">
             <Share2 className="w-3 h-3 text-[#F97316]" />
             <span className="text-white text-xs font-medium">Diana: 150</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
