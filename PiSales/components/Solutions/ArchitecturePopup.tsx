"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { useRouter } from "next/navigation";

interface ArchitectureExample {
  provider: string;
  icon: string;
  pattern: {
    name: string;
    description: string;
    category: string;
  };
  useCases: string[];
  realWorldExamples: string[];
  whenToUse: string[];
  implementation: {
    overview: string;
    keyComponents: string[];
    architecture: string;
  };
  benefits: string[];
  considerations: string[];
}

interface Scenario {
  id: number;
  title: string;
  description: string;
  icon: string;
  services: string[];
  strategies: string[];
  gradient: string;
}

interface ArchitecturePopupProps {
  isOpen: boolean;
  onClose: () => void;
  scenario: Scenario | null;
  clickPosition?: {x: number, y: number} | null;
}

const ArchitecturePopup = ({ isOpen, onClose, scenario }: ArchitecturePopupProps) => {
  const [selectedProvider, setSelectedProvider] = useState("AWS");
  const [scrollPosition, setScrollPosition] = useState(0);
  const router = useRouter();

  // Track scroll position
  useEffect(() => {
    if (!isOpen) return;

    const updateScrollPosition = () => {
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      setScrollPosition(scrollTop);
    };

    // Set initial position
    updateScrollPosition();

    // Listen for scroll events
    window.addEventListener('scroll', updateScrollPosition);

    return () => {
      window.removeEventListener('scroll', updateScrollPosition);
    };
  }, [isOpen]);

  if (!scenario || !isOpen) return null;

  // Architecture examples for each scenario and provider
  const getArchitectureExamples = (scenarioId: number): Record<string, ArchitectureExample> => {
    const examples: Record<number, Record<string, ArchitectureExample>> = {
      1: { // E-commerce Platform - CDP (Customer Data Platform)
        AWS: {
          provider: "AWS",
          icon: "/images/cloud/aws-logo.svg",
          pattern: {
            name: "Customer Data Platform (CDP)",
            description: "A unified customer data platform that collects, processes, and activates customer data from multiple touchpoints",
            category: "Data Architecture Pattern"
          },
          useCases: [
            "Unified customer profile creation across channels",
            "Real-time personalization and recommendations",
            "Customer journey analytics and optimization",
            "Targeted marketing campaign automation",
            "Customer lifetime value optimization"
          ],
          realWorldExamples: [
            "Amazon's product recommendation engine",
            "Netflix's personalized content delivery",
            "Shopify's merchant analytics platform",
            "Airbnb's dynamic pricing system"
          ],
          whenToUse: [
            "Multi-channel customer interactions",
            "Need for real-time personalization",
            "Complex customer data from various sources",
            "Requirement for 360-degree customer view",
            "Advanced analytics and ML requirements"
          ],
          implementation: {
            overview: "AWS CDP implementation using event-driven architecture with real-time data processing and machine learning capabilities for customer insights.",
            keyComponents: [
              "Amazon Kinesis for real-time data streaming",
              "AWS Lambda for event processing",
              "Amazon Redshift for data warehousing",
              "Amazon Personalize for ML recommendations",
              "Amazon QuickSight for analytics dashboards"
            ],
            architecture: "Event-driven microservices architecture with real-time streaming, batch processing, and ML-powered insights"
          },
          benefits: [
            "Real-time customer data unification",
            "Scalable event-driven architecture",
            "Built-in ML and AI capabilities",
            "Pay-as-you-scale pricing model",
            "Enterprise-grade security and compliance"
          ],
          considerations: [
            "Complex initial setup and configuration",
            "Requires AWS expertise for optimization",
            "Data governance and privacy compliance",
            "Multi-service integration complexity"
          ]
        },
        Azure: {
          provider: "Azure",
          icon: "/images/cloud/azure-logo.svg",
          pattern: {
            name: "Customer Data Platform (CDP)",
            description: "Enterprise-grade CDP leveraging Azure's comprehensive data platform and Microsoft ecosystem integration",
            category: "Data Architecture Pattern"
          },
          useCases: [
            "Enterprise customer data unification",
            "Microsoft 365 and Dynamics integration",
            "Advanced Power BI analytics and reporting",
            "Hybrid cloud data processing",
            "Compliance-focused data governance"
          ],
          realWorldExamples: [
            "Microsoft's own customer insights platform",
            "H&M's customer personalization system",
            "Progressive Insurance's customer analytics",
            "ASOS's recommendation engine"
          ],
          whenToUse: [
            "Existing Microsoft ecosystem",
            "Enterprise compliance requirements",
            "Hybrid cloud deployments",
            "Advanced analytics with Power BI",
            "Integration with Office 365 and Dynamics"
          ],
          implementation: {
            overview: "Azure CDP using Event Hubs for real-time ingestion, Azure Synapse for analytics, and Power BI for insights with strong enterprise integration.",
            keyComponents: [
              "Azure Event Hubs for data ingestion",
              "Azure Synapse Analytics for data processing",
              "Azure Cognitive Services for AI insights",
              "Power BI for business intelligence",
              "Azure Data Factory for data orchestration"
            ],
            architecture: "Hybrid enterprise architecture with strong Microsoft ecosystem integration and comprehensive compliance features"
          },
          benefits: [
            "Deep Microsoft ecosystem integration",
            "Enterprise-grade compliance and security",
            "Hybrid cloud capabilities",
            "Advanced Power BI integration",
            "Comprehensive data governance"
          ],
          considerations: [
            "Best for Microsoft-centric organizations",
            "Higher licensing costs for premium features",
            "Learning curve for non-Microsoft users",
            "Complex enterprise feature configuration"
          ]
        },
        GCP: {
          provider: "GCP",
          icon: "/images/cloud/gcp-logo.svg",
          pattern: {
            name: "Customer Data Platform (CDP)",
            description: "AI-first CDP leveraging Google's advanced machine learning and data analytics capabilities for intelligent customer insights",
            category: "Data Architecture Pattern"
          },
          useCases: [
            "AI-powered customer behavior prediction",
            "Real-time recommendation engines",
            "Advanced customer segmentation with ML",
            "Predictive customer lifetime value",
            "Intelligent marketing automation"
          ],
          realWorldExamples: [
            "Google's own advertising platform",
            "Spotify's music recommendation system",
            "The Home Depot's customer insights platform",
            "Snapchat's advertising optimization"
          ],
          whenToUse: [
            "AI/ML-heavy customer analytics requirements",
            "Real-time data processing at scale",
            "Advanced predictive modeling needs",
            "Cost-optimized cloud solutions",
            "Google services integration requirements"
          ],
          implementation: {
            overview: "GCP CDP utilizing BigQuery for analytics, Dataflow for processing, and AI Platform for machine learning with Google's best-in-class AI services.",
            keyComponents: [
              "Cloud Pub/Sub for real-time messaging",
              "BigQuery for data warehousing and analytics",
              "Dataflow for stream and batch processing",
              "AI Platform for machine learning models",
              "Data Studio for visualization and reporting"
            ],
            architecture: "Cloud-native architecture optimized for AI/ML workloads with serverless data processing and advanced analytics"
          },
          benefits: [
            "Best-in-class AI and machine learning",
            "Superior data analytics with BigQuery",
            "Cost-effective serverless architecture",
            "Real-time processing capabilities",
            "Google ecosystem integration"
          ],
          considerations: [
            "Smaller ecosystem compared to AWS/Azure",
            "Limited enterprise features in some areas",
            "Learning curve for Google-specific services",
            "Regional availability limitations"
          ]
        }
      },
      2: { // Mobile App Backend
        AWS: {
          provider: "AWS",
          icon: "/images/cloud/aws-logo.svg",
          pattern: {
            name: "Serverless Mobile Backend",
            description: "Scalable serverless architecture for mobile applications with real-time features and push notifications",
            category: "Serverless Architecture Pattern"
          },
          useCases: [
            "Mobile app API backends",
            "Real-time chat and messaging",
            "Push notification systems",
            "User authentication and authorization",
            "File upload and media processing"
          ],
          realWorldExamples: [
            "Instagram's photo processing pipeline",
            "Uber's real-time location tracking",
            "WhatsApp's message delivery system",
            "Spotify's playlist synchronization"
          ],
          whenToUse: [
            "Variable or unpredictable traffic patterns",
            "Need for rapid scaling",
            "Cost optimization for mobile backends",
            "Real-time data synchronization",
            "Event-driven workflows"
          ],
          implementation: {
            overview: "AWS serverless backend using API Gateway, Lambda functions, and DynamoDB for scalable mobile app infrastructure.",
            keyComponents: [
              "Amazon API Gateway for RESTful APIs",
              "AWS Lambda for serverless compute",
              "Amazon DynamoDB for NoSQL database",
              "Amazon Cognito for user authentication",
              "Amazon SNS for push notifications"
            ],
            architecture: "Event-driven serverless architecture with automatic scaling and pay-per-use pricing"
          },
          benefits: [
            "Zero server management",
            "Automatic scaling",
            "Pay only for actual usage",
            "Built-in high availability",
            "Fast development cycles"
          ],
          considerations: [
            "Cold start latency",
            "Vendor lock-in concerns",
            "Debugging complexity",
            "Stateless function constraints"
          ]
        },
        Azure: {
          provider: "Azure",
          icon: "/images/cloud/azure-logo.svg",
          pattern: {
            name: "Serverless Mobile Backend",
            description: "Azure Functions-based mobile backend with seamless Microsoft ecosystem integration",
            category: "Serverless Architecture Pattern"
          },
          useCases: [
            "Cross-platform mobile backends",
            "Integration with Microsoft services",
            "Enterprise mobile applications",
            "Xamarin app backends",
            "Progressive Web Apps"
          ],
          realWorldExamples: [
            "Xbox mobile companion app",
            "Microsoft Teams mobile backend",
            "Outlook mobile sync services",
            "OneDrive mobile file sync"
          ],
          whenToUse: [
            "Microsoft ecosystem integration",
            "Enterprise compliance requirements",
            "Xamarin or .NET mobile apps",
            "Hybrid cloud scenarios",
            "Active Directory integration"
          ],
          implementation: {
            overview: "Azure Functions with Cosmos DB and App Service for mobile backend with strong enterprise features.",
            keyComponents: [
              "Azure Functions for serverless compute",
              "Azure Cosmos DB for global distribution",
              "Azure API Management for API gateway",
              "Azure Active Directory B2C for auth",
              "Azure Notification Hubs for push"
            ],
            architecture: "Globally distributed serverless backend with enterprise-grade security and compliance"
          },
          benefits: [
            "Strong Microsoft integration",
            "Global distribution with Cosmos DB",
            "Enterprise security features",
            "Hybrid cloud support",
            "Comprehensive monitoring"
          ],
          considerations: [
            "Higher costs for premium features",
            "Complexity in configuration",
            "Learning curve for Azure services",
            "Limited free tier"
          ]
        },
        GCP: {
          provider: "GCP",
          icon: "/images/cloud/gcp-logo.svg",
          pattern: {
            name: "Serverless Mobile Backend",
            description: "Cloud Functions and Firebase-powered mobile backend with real-time capabilities",
            category: "Serverless Architecture Pattern"
          },
          useCases: [
            "Real-time mobile applications",
            "Firebase-integrated apps",
            "Gaming backends",
            "Social media applications",
            "Location-based services"
          ],
          realWorldExamples: [
            "Pokemon GO backend infrastructure",
            "Snapchat's cloud messaging",
            "Duolingo's learning platform",
            "The New York Times mobile app"
          ],
          whenToUse: [
            "Firebase integration requirements",
            "Real-time database needs",
            "Cost-effective solutions",
            "Rapid prototyping",
            "Gaming applications"
          ],
          implementation: {
            overview: "Cloud Functions with Firebase for real-time mobile backend with excellent developer experience.",
            keyComponents: [
              "Cloud Functions for serverless logic",
              "Firebase Realtime Database",
              "Cloud Firestore for NoSQL",
              "Firebase Authentication",
              "Firebase Cloud Messaging"
            ],
            architecture: "Firebase-centric serverless architecture optimized for mobile and real-time applications"
          },
          benefits: [
            "Excellent Firebase integration",
            "Real-time database capabilities",
            "Simple developer experience",
            "Cost-effective pricing",
            "Fast time to market"
          ],
          considerations: [
            "Firebase vendor lock-in",
            "Limited enterprise features",
            "Scaling limitations for large apps",
            "Less control over infrastructure"
          ]
        }
      },
      3: { // Data Analytics Platform
        AWS: {
          provider: "AWS",
          icon: "/images/cloud/aws-logo.svg",
          pattern: {
            name: "Data Lake Analytics",
            description: "Comprehensive data analytics platform with data lake, warehousing, and ML capabilities",
            category: "Data Architecture Pattern"
          },
          useCases: [
            "Business intelligence and reporting",
            "Big data processing and analytics",
            "Machine learning model training",
            "Real-time streaming analytics",
            "Data warehousing and ETL"
          ],
          realWorldExamples: [
            "Netflix's content recommendation analytics",
            "Airbnb's pricing optimization",
            "Lyft's demand forecasting",
            "Capital One's fraud detection"
          ],
          whenToUse: [
            "Large-scale data processing needs",
            "Complex ETL workflows",
            "ML and AI requirements",
            "Real-time and batch analytics",
            "Multi-source data integration"
          ],
          implementation: {
            overview: "AWS data lake architecture using S3, Glue, Athena, and Redshift for comprehensive analytics.",
            keyComponents: [
              "Amazon S3 for data lake storage",
              "AWS Glue for ETL and cataloging",
              "Amazon Athena for SQL queries",
              "Amazon Redshift for data warehousing",
              "Amazon QuickSight for visualization"
            ],
            architecture: "Scalable data lake architecture with serverless query engine and managed data warehouse"
          },
          benefits: [
            "Scalable data lake storage",
            "Serverless query capabilities",
            "Integrated ML services",
            "Cost-effective storage",
            "Comprehensive analytics tools"
          ],
          considerations: [
            "Complex architecture setup",
            "Data governance challenges",
            "Cost management for large datasets",
            "Learning curve for multiple services"
          ]
        },
        Azure: {
          provider: "Azure",
          icon: "/images/cloud/azure-logo.svg",
          pattern: {
            name: "Data Lake Analytics",
            description: "Azure Synapse-powered analytics platform with unified data and AI capabilities",
            category: "Data Architecture Pattern"
          },
          useCases: [
            "Enterprise data warehousing",
            "Power BI integration",
            "Hybrid analytics workloads",
            "Advanced AI and ML",
            "Real-time analytics"
          ],
          realWorldExamples: [
            "Walmart's supply chain analytics",
            "BMW's manufacturing analytics",
            "Adobe's customer analytics",
            "GE's industrial IoT analytics"
          ],
          whenToUse: [
            "Microsoft ecosystem integration",
            "Power BI requirements",
            "Enterprise data governance",
            "Hybrid cloud analytics",
            "SQL Server migration"
          ],
          implementation: {
            overview: "Azure Synapse Analytics with Data Lake Storage for unified analytics and AI platform.",
            keyComponents: [
              "Azure Synapse Analytics for unified analytics",
              "Azure Data Lake Storage Gen2",
              "Azure Databricks for big data",
              "Power BI for visualization",
              "Azure Machine Learning"
            ],
            architecture: "Unified analytics platform combining data warehouse and big data capabilities"
          },
          benefits: [
            "Unified analytics experience",
            "Strong Power BI integration",
            "Enterprise security and compliance",
            "Hybrid cloud support",
            "Integrated AI capabilities"
          ],
          considerations: [
            "Higher costs for enterprise features",
            "Complexity in setup",
            "Microsoft-centric approach",
            "Learning curve for Synapse"
          ]
        },
        GCP: {
          provider: "GCP",
          icon: "/images/cloud/gcp-logo.svg",
          pattern: {
            name: "Data Lake Analytics",
            description: "BigQuery-powered analytics platform with best-in-class data warehouse and ML integration",
            category: "Data Architecture Pattern"
          },
          useCases: [
            "Petabyte-scale analytics",
            "Real-time business intelligence",
            "ML model training on big data",
            "Log and event analytics",
            "Ad-hoc data exploration"
          ],
          realWorldExamples: [
            "Spotify's user behavior analytics",
            "The New York Times content analytics",
            "Twitter's tweet analytics",
            "Snapchat's engagement metrics"
          ],
          whenToUse: [
            "Massive dataset analytics",
            "Real-time query requirements",
            "ML-heavy workloads",
            "Cost-effective analytics",
            "Serverless data warehouse needs"
          ],
          implementation: {
            overview: "BigQuery-centric analytics with Dataflow for ETL and AI Platform for machine learning.",
            keyComponents: [
              "BigQuery for data warehousing",
              "Cloud Storage for data lake",
              "Dataflow for ETL pipelines",
              "AI Platform for ML",
              "Data Studio for visualization"
            ],
            architecture: "Serverless analytics platform optimized for speed, scale, and ML integration"
          },
          benefits: [
            "Exceptional query performance",
            "Serverless and scalable",
            "Best-in-class ML integration",
            "Cost-effective pricing",
            "Real-time analytics"
          ],
          considerations: [
            "Smaller ecosystem than AWS/Azure",
            "Limited enterprise features",
            "Google-specific query syntax",
            "Data egress costs"
          ]
        }
      }
      // Scenarios 4-9 would follow similar pattern...
    };

    return examples[scenarioId] || {};
  };

  const architectureExamples = getArchitectureExamples(scenario.id);
  const currentExample = architectureExamples[selectedProvider];

  const handleMoveToCanvas = () => {
    // Store the selected architecture in localStorage for the designer to pick up
    const architectureData = {
      scenario: scenario,
      provider: selectedProvider,
      example: currentExample,
      timestamp: Date.now()
    };

    localStorage.setItem('selectedArchitecture', JSON.stringify(architectureData));

    // Navigate to the designer page
    router.push('/design-architecture/designer?loadArchitecture=true');
    onClose();
  };

  return (
    <AnimatePresence mode="wait">
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="absolute left-0 right-0 z-50 flex items-center justify-center p-4"
          style={{
            top: `${scrollPosition + 50}px`,
            height: '100vh'
          }}
          onClick={onClose}
        >
          {/* Floating particles background */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {[...Array(12)].map((_, i) => (
              <motion.div
                key={i}
                initial={{
                  opacity: 0,
                  scale: 0,
                  x: Math.random() * window.innerWidth,
                  y: Math.random() * window.innerHeight
                }}
                animate={{
                  opacity: [0, 0.6, 0],
                  scale: [0, 1, 0],
                  x: Math.random() * window.innerWidth,
                  y: Math.random() * window.innerHeight,
                }}
                transition={{
                  duration: 3 + Math.random() * 2,
                  repeat: Infinity,
                  delay: Math.random() * 2,
                  ease: "easeInOut"
                }}
                className="absolute w-2 h-2 bg-blue-400/30 rounded-full blur-sm"
              />
            ))}
          </div>

          <motion.div
            initial={{
              opacity: 0,
              scale: 0.9,
              y: 30,
              rotateX: -10,
              rotateY: 3
            }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              rotateX: 0,
              rotateY: 0
            }}
            exit={{
              opacity: 0,
              scale: 0.95,
              y: 20,
              rotateX: 10
            }}
            transition={{
              type: "spring",
              damping: 30,
              stiffness: 400,
              duration: 0.4
            }}
            className="relative w-full max-w-5xl max-h-[90vh] rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-100 dark:border-gray-800 flex flex-col mx-4"
            style={{
              perspective: "1000px",
              transformStyle: "preserve-3d"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header - Clean Modern Design */}
            <div className="relative border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900">
              {/* Close Button */}
              <motion.button
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="absolute top-4 right-4 z-50 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 p-2 text-gray-600 dark:text-gray-400 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </motion.button>

              {/* Header Content */}
              <div className="p-6 pr-16">
                <div className="flex items-start gap-4">
                  {/* Icon with gradient background */}
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 200 }}
                    className="flex-shrink-0 w-14 h-14 rounded-xl bg-[#1e2a4a] flex items-center justify-center text-2xl"
                  >
                    {scenario.icon}
                  </motion.div>
                  
                  {/* Title and Description */}
                  <div className="flex-1 min-w-0">
                    <motion.h2
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-2xl font-bold text-[#1e2a4a] mb-2"
                    >
                      {scenario.title}
                    </motion.h2>
                    <motion.p
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 }}
                      className="text-sm text-[#6b7a99] leading-relaxed"
                    >
                      {scenario.description}
                    </motion.p>
                  </div>
                </div>
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.3 }}
              className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 dark:scrollbar-thumb-gray-600 scrollbar-track-transparent"
              style={{ maxHeight: 'calc(90vh - 200px)' }}
            >
              {/* Cloud Provider Tabs */}
              <div className="px-6 pt-6 pb-4 bg-gray-50 dark:bg-gray-800/50">
                <div className="flex gap-2 overflow-x-auto">
                  {Object.keys(architectureExamples).map((provider, index) => (
                    <motion.button
                      key={provider}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 + index * 0.05 }}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedProvider(provider)}
                      className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold transition-all whitespace-nowrap ${
                        selectedProvider === provider
                          ? 'bg-white text-[#1e2a4a] shadow-md border-2 border-[#1e2a4a]'
                          : 'bg-white/50 text-[#6b7a99] hover:bg-white border-2 border-transparent'
                      }`}
                    >
                      <motion.div
                        whileHover={{ rotate: [0, -10, 10, 0] }}
                        transition={{ duration: 0.5 }}
                      >
                        <Image
                          src={architectureExamples[provider]!.icon}
                          alt={provider}
                          width={20}
                          height={20}
                          className="sm:w-6 sm:h-6"
                        />
                      </motion.div>
                      <span className="text-sm">{provider}</span>
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Architecture Content */}
              <AnimatePresence mode="wait">
                {currentExample && (
                  <motion.div
                    key={selectedProvider}
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -50 }}
                    transition={{
                      type: "spring",
                      stiffness: 200,
                      damping: 30,
                      duration: 0.5
                    }}
                    className="p-3 sm:p-6 space-y-4 sm:space-y-6"
                  >
                    {/* Architecture Pattern */}
                    <motion.div
                      initial={{ opacity: 0, y: 20, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        delay: 0.5,
                        duration: 0.3,
                        type: "spring",
                        stiffness: 200
                      }}
                      className="bg-[#f8f9fa] rounded-lg p-4 border border-[#e5e7eb]"
                    >
                      <div className="flex items-start space-x-3">
                        <motion.div
                          initial={{ scale: 0, rotate: -45 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{
                            delay: 0.55,
                            type: "spring",
                            stiffness: 300,
                            damping: 20
                          }}
                          className="w-8 h-8 rounded-lg bg-[#1e2a4a]/10 flex items-center justify-center flex-shrink-0"
                        >
                          <span className="text-lg">🏗️</span>
                        </motion.div>
                        <div className="flex-1">
                          <motion.h3
                            initial={{ opacity: 0, x: -15 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.6, duration: 0.3 }}
                            className="text-lg font-bold text-[#1e2a4a] mb-2"
                          >
                            {currentExample.pattern.name}
                          </motion.h3>
                          <motion.p
                            initial={{ opacity: 0, x: -15 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.65, duration: 0.3 }}
                            className="text-sm text-[#6b7a99] leading-relaxed"
                          >
                            {currentExample.pattern.description}
                          </motion.p>
                          <motion.span
                            initial={{ opacity: 0, scale: 0 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: 0.7, duration: 0.3 }}
                            className="inline-block mt-2 px-3 py-1 bg-[#1e2a4a]/10 text-[#1e2a4a] text-xs rounded-full"
                          >
                            {currentExample.pattern.category}
                          </motion.span>
                        </div>
                      </div>
                    </motion.div>

                    {/* Two-Column Layout for Better Space Usage */}
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.75, duration: 0.3 }}
                      className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6"
                    >
                      {/* Use Cases */}
                      <motion.div
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.8, duration: 0.3 }}
                      >
                        <motion.h3
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.85, duration: 0.3 }}
                          className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center"
                        >
                          <motion.span
                            initial={{ scale: 0, rotate: -90 }}
                            animate={{ scale: 1, rotate: 0 }}
                            transition={{ delay: 0.9, type: "spring" }}
                            className="mr-2"
                          >
                            🎯
                          </motion.span>
                          Primary Use Cases
                        </motion.h3>
                        <div className="space-y-2">
                          {currentExample.useCases.map((useCase, index) => (
                            <motion.div
                              key={index}
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.95 + index * 0.05, duration: 0.3 }}
                              whileHover={{ x: 5, transition: { duration: 0.2 } }}
                              className="flex items-start space-x-2 p-2 bg-gray-50 dark:bg-gray-800 rounded-lg"
                            >
                              <motion.span
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{ delay: 1.0 + index * 0.03, type: "spring" }}
                                className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 flex-shrink-0"
                              />
                              <span className="text-sm text-gray-600 dark:text-gray-400">{useCase}</span>
                            </motion.div>
                          ))}
                        </div>
                      </motion.div>

                      {/* Real World Examples */}
                      <motion.div
                        initial={{ opacity: 0, x: 30 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 2.0, duration: 0.5 }}
                      >
                        <motion.h3
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 2.1, duration: 0.4 }}
                          className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center"
                        >
                          <motion.span
                            initial={{ scale: 0, rotate: -180 }}
                            animate={{ scale: 1, rotate: 0 }}
                            transition={{ delay: 2.2, type: "spring" }}
                            className="mr-2"
                          >
                            🌟
                          </motion.span>
                          Real-World Examples
                        </motion.h3>
                        <div className="space-y-2">
                          {currentExample.realWorldExamples.map((example, index) => (
                            <motion.div
                              key={index}
                              initial={{ opacity: 0, x: 20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.95 + index * 0.05, duration: 0.3 }}
                              whileHover={{
                                scale: 1.02,
                                x: -5,
                                transition: { duration: 0.2 }
                              }}
                              className="flex items-center space-x-2 p-2 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 rounded-lg border border-green-200 dark:border-green-700/50"
                            >
                              <motion.span
                                initial={{ scale: 0, rotate: -45 }}
                                animate={{ scale: 1, rotate: 0 }}
                                transition={{ delay: 1.0 + index * 0.03, type: "spring" }}
                                className="text-green-600 dark:text-green-400 text-sm"
                              >
                                ✨
                              </motion.span>
                              <span className="text-sm text-gray-700 dark:text-gray-300 font-medium">{example}</span>
                            </motion.div>
                          ))}
                        </div>
                      </motion.div>
                    </motion.div>

                    {/* When to Use */}
                    <motion.div
                      initial={{ opacity: 0, y: 30 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 1.1, duration: 0.3 }}
                    >
                      <motion.h3
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.15, duration: 0.3 }}
                        className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center"
                      >
                        <motion.span
                          initial={{ scale: 0, rotate: -180 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ delay: 1.2, type: "spring" }}
                          className="mr-2"
                        >
                          🤔
                        </motion.span>
                        When to Use This Pattern
                      </motion.h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {currentExample.whenToUse.map((criteria, index) => (
                          <motion.div
                            key={index}
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: 1.25 + index * 0.03, duration: 0.3 }}
                            whileHover={{ scale: 1.02, transition: { duration: 0.2 } }}
                            className="flex items-start space-x-2 p-2 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-700/50"
                          >
                            <motion.span
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ delay: 1.3 + index * 0.03, type: "spring" }}
                              className="w-1.5 h-1.5 rounded-full bg-yellow-500 mt-2 flex-shrink-0"
                            />
                            <span className="text-sm text-gray-700 dark:text-gray-300">{criteria}</span>
                          </motion.div>
                        ))}
                      </div>
                    </motion.div>

                    {/* Implementation Overview */}
                    <motion.div
                      initial={{ opacity: 0, y: 30 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 1.35, duration: 0.3 }}
                    >
                      <motion.h3
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.4, duration: 0.3 }}
                        className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center"
                      >
                        <motion.span
                          initial={{ scale: 0, rotate: -90 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ delay: 1.45, type: "spring" }}
                          className="mr-2"
                        >
                          ⚙️
                        </motion.span>
                        {selectedProvider} Implementation
                      </motion.h3>
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 1.5, duration: 0.3 }}
                        className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border border-gray-200 dark:border-gray-700"
                      >
                        <motion.p
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 1.55, duration: 0.3 }}
                          className="text-sm text-gray-600 dark:text-gray-400 mb-3 leading-relaxed"
                        >
                          {currentExample.implementation.overview}
                        </motion.p>
                        <div className="space-y-2">
                          <motion.h4
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 1.6, duration: 0.3 }}
                            className="font-semibold text-gray-900 dark:text-white text-sm"
                          >
                            Key Components:
                          </motion.h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                            {currentExample.implementation.keyComponents.map((component, index) => (
                              <motion.div
                                key={index}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 1.65 + index * 0.03, duration: 0.25 }}
                                className="flex items-center space-x-2 text-xs text-gray-600 dark:text-gray-400"
                              >
                                <motion.span
                                  initial={{ scale: 0 }}
                                  animate={{ scale: 1 }}
                                  transition={{ delay: 1.7 + index * 0.03, type: "spring" }}
                                  className="w-1 h-1 rounded-full bg-purple-500"
                                />
                                <span>{component}</span>
                              </motion.div>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    </motion.div>

                    {/* Benefits & Considerations */}
                    <motion.div
                      initial={{ opacity: 0, y: 30 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 1.75, duration: 0.3 }}
                      className="grid grid-cols-1 lg:grid-cols-2 gap-4"
                    >
                      <motion.div
                        initial={{ opacity: 0, x: -30 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 1.8, duration: 0.3 }}
                      >
                        <motion.h4
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 1.85, duration: 0.3 }}
                          className="text-base font-semibold text-gray-900 dark:text-white mb-3 flex items-center"
                        >
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ delay: 1.9, type: "spring" }}
                            className="mr-2"
                          >
                            ✅
                          </motion.span>
                          Benefits
                        </motion.h4>
                        <ul className="space-y-1">
                          {currentExample.benefits.map((benefit, index) => (
                            <motion.li
                              key={index}
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 1.95 + index * 0.03, duration: 0.3 }}
                              whileHover={{ x: 5, transition: { duration: 0.2 } }}
                              className="flex items-start space-x-2"
                            >
                              <motion.span
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{ delay: 2.0 + index * 0.03, type: "spring" }}
                                className="w-1.5 h-1.5 rounded-full bg-green-500 mt-2 flex-shrink-0"
                              />
                              <span className="text-sm text-gray-600 dark:text-gray-400">{benefit}</span>
                            </motion.li>
                          ))}
                        </ul>
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, x: 30 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 1.8, duration: 0.3 }}
                      >
                        <motion.h4
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 1.85, duration: 0.3 }}
                          className="text-base font-semibold text-gray-900 dark:text-white mb-3 flex items-center"
                        >
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ delay: 1.9, type: "spring" }}
                            className="mr-2"
                          >
                            ⚠️
                          </motion.span>
                          Considerations
                        </motion.h4>
                        <ul className="space-y-1">
                          {currentExample.considerations.map((consideration, index) => (
                            <motion.li
                              key={index}
                              initial={{ opacity: 0, x: 20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 1.95 + index * 0.03, duration: 0.3 }}
                              whileHover={{ x: -5, transition: { duration: 0.2 } }}
                              className="flex items-start space-x-2"
                            >
                              <motion.span
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{ delay: 2.0 + index * 0.03, type: "spring" }}
                                className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-2 flex-shrink-0"
                              />
                              <span className="text-sm text-gray-600 dark:text-gray-400">{consideration}</span>
                            </motion.li>
                          ))}
                        </ul>
                      </motion.div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            {/* Footer Actions - Fixed at bottom */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.6 }}
              className="flex-shrink-0 border-t border-gray-200 dark:border-gray-700 p-4 sm:p-6 bg-white dark:bg-gray-900"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5, duration: 0.5 }}
                  className="text-sm text-gray-600 dark:text-gray-400 text-center sm:text-left"
                >
                  Ready to design this architecture?
                </motion.div>
                <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
                  <motion.button
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    transition={{ delay: 0.6, duration: 0.4 }}
                    onClick={onClose}
                    className="px-4 py-2 border border-[#e5e7eb] rounded-lg text-[#6b7a99] hover:bg-[#f8f9fa] transition-colors text-sm sm:text-base"
                  >
                    Close
                  </motion.button>
                  <motion.button
                    initial={{ opacity: 0, y: 20, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    whileHover={{
                      scale: 1.02,
                      transition: { duration: 0.2 }
                    }}
                    whileTap={{
                      scale: 0.98,
                      transition: { duration: 0.1 }
                    }}
                    transition={{
                      delay: 0.7,
                      duration: 0.6,
                      type: "spring",
                      stiffness: 200
                    }}
                    onClick={handleMoveToCanvas}
                    className="relative px-8 py-3 bg-[#1e2a4a] hover:bg-[#2d3a5a] text-white rounded-lg font-bold flex items-center justify-center space-x-2 text-lg overflow-hidden group"
                  >
                    {/* Animated background particles */}
                    <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                      {[...Array(8)].map((_, i) => (
                        <motion.div
                          key={i}
                          initial={{ scale: 0, x: "50%", y: "50%" }}
                          animate={{
                            scale: [0, 1, 0],
                            x: ["50%", `${Math.random() * 100}%`],
                            y: ["50%", `${Math.random() * 100}%`],
                          }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            delay: i * 0.2,
                            ease: "easeOut"
                          }}
                          className="absolute w-1 h-1 bg-white/40 rounded-full"
                        />
                      ))}
                    </div>

                    <motion.span
                      initial={{ rotate: 0 }}
                      whileHover={{ rotate: [0, -10, 10, 0] }}
                      transition={{ duration: 0.5 }}
                      className="relative z-10"
                    >
                      🎨
                    </motion.span>
                    <span className="relative z-10">Move to Canvas</span>

                    {/* Shimmer effect */}
                    <motion.div
                      initial={{ x: "-100%" }}
                      whileHover={{ x: "100%" }}
                      transition={{ duration: 0.6, ease: "easeInOut" }}
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -skew-x-12"
                    />
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ArchitecturePopup;