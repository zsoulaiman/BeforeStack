"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import ArchitecturePopup from "./ArchitecturePopup";

const ExampleScenarios = ({
  searchQuery = "",
  selectedStrategy = "All Strategies"
}: {
  searchQuery?: string;
  selectedStrategy?: string;
}) => {
  const [selectedScenario, setSelectedScenario] = useState<any>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [clickPosition, setClickPosition] = useState<{x: number, y: number} | null>(null);
  const scenarios = [
    {
      id: 1,
      title: "E-commerce Platform",
      description: "Complete online store with payment processing, inventory management, and customer analytics",
      image: "/images/blog/blog-01.png",
      services: ["Compute", "Database", "Storage", "CDN", "Security"],
      strategies: ["Greenfield Strategy", "Microservices Strategy", "CI/CD Strategy"],
      gradient: "from-pink-500 via-purple-500 to-indigo-500",
      icon: "🛒"
    },
    {
      id: 2,
      title: "Mobile App Backend",
      description: "Scalable backend infrastructure for mobile applications with real-time features",
      image: "/images/blog/blog-02.png",
      services: ["API Gateway", "Functions", "Database", "Caching", "Monitoring"],
      strategies: ["Serverless Strategy", "Event-Driven Strategy", "CI/CD Strategy"],
      gradient: "from-blue-500 via-cyan-500 to-teal-500",
      icon: "📱"
    },
    {
      id: 3,
      title: "Data Analytics Platform",
      description: "Big data processing and analytics platform for business intelligence",
      image: "/images/blog/blog-03.png",
      services: ["Data Warehouse", "Streaming", "ML Services", "Visualization", "Storage"],
      strategies: ["Data Strategy", "MLOps Strategy", "Event-Driven Strategy"],
      gradient: "from-green-500 via-emerald-500 to-teal-500",
      icon: "📊"
    },
    {
      id: 4,
      title: "Content Management System",
      description: "Modern CMS with headless architecture and multi-channel publishing",
      image: "/images/blog/blog-04.png",
      services: ["Web Hosting", "Database", "Storage", "CDN", "Search"],
      strategies: ["Greenfield Strategy", "Microservices Strategy", "CDP Strategy"],
      gradient: "from-orange-500 via-red-500 to-pink-500",
      icon: "📝"
    },
    {
      id: 5,
      title: "IoT Platform",
      description: "Internet of Things platform for device management and data collection",
      image: "/images/blog/blog-05.png",
      services: ["IoT Hub", "Streaming", "Database", "ML", "Monitoring"],
      strategies: ["IoT Strategy", "Event-Driven Strategy", "Data Strategy"],
      gradient: "from-purple-500 via-violet-500 to-indigo-500",
      icon: "🌐"
    },
    {
      id: 6,
      title: "Video Streaming Service",
      description: "High-performance video streaming platform with global content delivery",
      image: "/images/blog/blog-01.png",
      services: ["Media Services", "CDN", "Storage", "Compute", "Analytics"],
      strategies: ["Event-Driven Strategy", "Microservices Strategy", "Data Strategy"],
      gradient: "from-red-500 via-pink-500 to-purple-500",
      icon: "🎬"
    },
    {
      id: 7,
      title: "Machine Learning Pipeline",
      description: "End-to-end ML pipeline for training, deploying, and monitoring AI models",
      image: "/images/blog/blog-02.png",
      services: ["ML Services", "Compute", "Storage", "Monitoring", "API Gateway"],
      strategies: ["MLOps Strategy", "Data Strategy", "CI/CD Strategy"],
      gradient: "from-indigo-500 via-purple-500 to-pink-500",
      icon: "🤖"
    },
    {
      id: 8,
      title: "Microservices Architecture",
      description: "Scalable microservices platform with service discovery and load balancing",
      image: "/images/blog/blog-03.png",
      services: ["Containers", "API Gateway", "Database", "Monitoring", "Security"],
      strategies: ["Microservices Strategy", "CI/CD Strategy", "Kappa Architecture Strategy"],
      gradient: "from-teal-500 via-cyan-500 to-blue-500",
      icon: "⚙️"
    },
    {
      id: 9,
      title: "Real-time Chat Application",
      description: "Real-time messaging platform with WebSocket connections and push notifications",
      image: "/images/blog/blog-04.png",
      services: ["WebSocket", "Functions", "Database", "Caching", "Push Notifications"],
      strategies: ["Event-Driven Strategy", "Serverless Strategy", "Kappa Architecture Strategy"],
      gradient: "from-yellow-500 via-orange-500 to-red-500",
      icon: "💬"
    }
  ];

  // Filter scenarios based on search query and selected strategy
  const filteredScenarios = scenarios.filter(scenario => {
    // Filter by search query
    const matchesSearch = !searchQuery || (() => {
      const searchLower = searchQuery.toLowerCase();
      return (
        scenario.title.toLowerCase().includes(searchLower) ||
        scenario.description.toLowerCase().includes(searchLower) ||
        scenario.services.some(service => service.toLowerCase().includes(searchLower)) ||
        scenario.strategies.some(strategy => strategy.toLowerCase().includes(searchLower))
      );
    })();
    
    // Filter by selected strategy
    const matchesStrategy = selectedStrategy === "All Strategies" || 
      scenario.strategies.includes(selectedStrategy);
    
    return matchesSearch && matchesStrategy;
  });

  return (
    <>
      {filteredScenarios.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-16"
        >
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-[#f8f9fa] flex items-center justify-center">
            <svg className="w-10 h-10 text-[#6b7a99]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <h3 className="text-xl font-bold text-[#1e2a4a] mb-3">
            No scenarios found
          </h3>
          <p className="text-[#6b7a99] max-w-md mx-auto">
            Try adjusting your search terms or selecting a different strategy category
          </p>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredScenarios.map((scenario, index) => (
            <motion.div
              key={scenario.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ 
                duration: 0.4, 
                delay: index * 0.1
              }}
              whileHover={{ 
                y: -4,
                transition: { duration: 0.3 }
              }}
              className="group relative overflow-hidden rounded-xl bg-white hover:shadow-lg transition-all duration-300 border border-[#e5e7eb] flex flex-col h-full"
            >
              {/* Header */}
              <div className="relative p-6 pb-4">
                <h3 className="text-xl font-bold text-[#1e2a4a] mb-3">
                  {scenario.title}
                </h3>
                
                <p className="text-sm text-[#6b7a99] leading-relaxed">
                  {scenario.description}
                </p>
              </div>

              {/* Services Section */}
              <div className="px-6 pb-4">
                <h4 className="text-sm font-semibold text-[#1e2a4a] mb-3 flex items-center">
                  <span className="w-2 h-2 rounded-full bg-[#1e2a4a] mr-2"></span>
                  Key Services
                </h4>
                <div className="flex flex-wrap gap-2 mb-4">
                  {scenario.services.slice(0, 4).map((service, index) => (
                    <span
                      key={index}
                      className="px-3 py-1 rounded-full bg-[#f8f9fa] text-[#6b7a99] text-xs font-medium border border-[#e5e7eb]"
                    >
                      {service}
                    </span>
                  ))}
                  {scenario.services.length > 4 && (
                    <span className="px-3 py-1 rounded-full bg-[#f8f9fa] text-[#6b7a99] text-xs font-medium">
                      +{scenario.services.length - 4} more
                    </span>
                  )}
                </div>
              </div>

              {/* Strategies Section */}
              <div className="px-6 pb-5 flex-1">
                <h4 className="text-sm font-semibold text-[#1e2a4a] mb-3 flex items-center">
                  <span className="w-2 h-2 rounded-full bg-[#1e2a4a] mr-2"></span>
                  Strategies
                </h4>
                <div className="flex flex-wrap gap-2 mb-4">
                  {scenario.strategies.map((strategy, index) => (
                    <span
                      key={index}
                      className="px-3 py-1 rounded-full bg-[#f8f9fa] text-[#1e2a4a] text-xs font-medium border border-[#e5e7eb]"
                    >
                      {strategy}
                    </span>
                  ))}
                </div>
              </div>

              {/* Action Button */}
              <div className="px-6 pb-6 mt-auto">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
                    const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;

                    setClickPosition({
                      x: rect.left + rect.width / 2 + scrollLeft,
                      y: rect.top + rect.height / 2 + scrollTop
                    });
                    setSelectedScenario(scenario);
                    setIsPopupOpen(true);
                  }}
                  className="w-full py-3 px-4 rounded-lg text-white font-semibold transition-all duration-300 bg-[#1e2a4a] hover:bg-[#2d3a5a]"
                >
                  View Architecture
                </motion.button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Architecture Popup */}
      <ArchitecturePopup
        isOpen={isPopupOpen}
        onClose={() => {
          setIsPopupOpen(false);
          setSelectedScenario(null);
          setClickPosition(null);
        }}
        scenario={selectedScenario}
        clickPosition={clickPosition}
      />
    </>
  );
};

export default ExampleScenarios;

