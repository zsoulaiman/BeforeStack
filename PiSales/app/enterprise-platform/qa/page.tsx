"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { 
  MessageSquare,
  Plus,
  Trash2,
  Check,
  X,
  Edit2,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  ArrowLeft,
  Save
} from "lucide-react";
import Link from "next/link";

const API_BASE_URL = '';

type CloudProvider = 'gcp' | 'aws' | 'azure';

interface ProjectData {
  id: number;
  name: string;
  client_name: string;
  provider: CloudProvider;
  purpose?: string;
}

interface QAQuestion {
  id: string;
  question: string;
  answer: string;
  confirmed: boolean;
}

interface QASection {
  id: string;
  name: string;
  icon: string;
  questions: QAQuestion[];
}

// Q&A Templates based on project type and cloud provider
const getQATemplates = (purpose: string, provider: CloudProvider): QASection[] => {
  const isMigration = purpose?.toLowerCase().includes('migration');
  
  const baseNetworking: QAQuestion[] = [
    { id: 'net-1', question: 'What is the current network topology?', answer: '', confirmed: false },
    { id: 'net-2', question: 'Are there any VPN or Direct Connect requirements?', answer: '', confirmed: false },
    { id: 'net-3', question: 'What are the bandwidth requirements?', answer: '', confirmed: false },
    { id: 'net-4', question: 'Are there any specific firewall rules needed?', answer: '', confirmed: false },
    { id: 'net-5', question: 'What is the expected number of concurrent users?', answer: '', confirmed: false },
  ];
  
  const baseStorage: QAQuestion[] = [
    { id: 'stor-1', question: 'What is the total storage capacity required?', answer: '', confirmed: false },
    { id: 'stor-2', question: 'What type of storage is needed (block, object, file)?', answer: '', confirmed: false },
    { id: 'stor-3', question: 'What are the IOPS requirements?', answer: '', confirmed: false },
    { id: 'stor-4', question: 'Is data encryption at rest required?', answer: '', confirmed: false },
    { id: 'stor-5', question: 'What is the data retention policy?', answer: '', confirmed: false },
  ];
  
  const baseSecurity: QAQuestion[] = [
    { id: 'sec-1', question: 'What compliance requirements apply (GDPR, HIPAA, SOC2)?', answer: '', confirmed: false },
    { id: 'sec-2', question: 'What IAM policies are required?', answer: '', confirmed: false },
    { id: 'sec-3', question: 'Is multi-factor authentication required?', answer: '', confirmed: false },
    { id: 'sec-4', question: 'What are the data residency requirements?', answer: '', confirmed: false },
    { id: 'sec-5', question: 'Are there any specific encryption requirements?', answer: '', confirmed: false },
  ];
  
  const baseDataServices: QAQuestion[] = [
    { id: 'data-1', question: 'What databases are currently in use?', answer: '', confirmed: false },
    { id: 'data-2', question: 'What is the expected data volume?', answer: '', confirmed: false },
    { id: 'data-3', question: 'Are there any real-time analytics requirements?', answer: '', confirmed: false },
    { id: 'data-4', question: 'What backup and recovery RPO/RTO are required?', answer: '', confirmed: false },
    { id: 'data-5', question: 'Is data replication across regions needed?', answer: '', confirmed: false },
  ];
  
  const baseIngestion: QAQuestion[] = [
    { id: 'ing-1', question: 'What data sources need to be integrated?', answer: '', confirmed: false },
    { id: 'ing-2', question: 'What is the expected data ingestion rate?', answer: '', confirmed: false },
    { id: 'ing-3', question: 'Is real-time or batch processing required?', answer: '', confirmed: false },
    { id: 'ing-4', question: 'What data formats are being used?', answer: '', confirmed: false },
    { id: 'ing-5', question: 'Are there any data transformation requirements?', answer: '', confirmed: false },
  ];

  const baseCompute: QAQuestion[] = [
    { id: 'comp-1', question: 'What are the compute requirements (CPU, RAM)?', answer: '', confirmed: false },
    { id: 'comp-2', question: 'Is auto-scaling required?', answer: '', confirmed: false },
    { id: 'comp-3', question: 'What is the expected peak load?', answer: '', confirmed: false },
    { id: 'comp-4', question: 'Are there any GPU requirements?', answer: '', confirmed: false },
    { id: 'comp-5', question: 'What operating systems are needed?', answer: '', confirmed: false },
  ];
  
  // Add migration-specific questions
  if (isMigration) {
    baseNetworking.unshift(
      { id: 'mig-net-1', question: 'What is the current on-premise network configuration?', answer: '', confirmed: false },
      { id: 'mig-net-2', question: 'Will there be a hybrid connectivity period?', answer: '', confirmed: false }
    );
    baseStorage.unshift(
      { id: 'mig-stor-1', question: 'What is the current storage solution being migrated?', answer: '', confirmed: false },
      { id: 'mig-stor-2', question: 'What is the data migration strategy (lift-and-shift, re-platform)?', answer: '', confirmed: false }
    );
    baseDataServices.unshift(
      { id: 'mig-data-1', question: 'What is the database migration approach?', answer: '', confirmed: false },
      { id: 'mig-data-2', question: 'Is there a need for data transformation during migration?', answer: '', confirmed: false }
    );
  }
  
  // Add GCP-specific questions
  if (provider === 'gcp') {
    baseNetworking.push(
      { id: 'gcp-net-1', question: 'Will you use Shared VPC or standalone VPCs?', answer: '', confirmed: false },
      { id: 'gcp-net-2', question: 'Is Cloud Interconnect or Partner Interconnect needed?', answer: '', confirmed: false }
    );
    baseDataServices.push(
      { id: 'gcp-data-1', question: 'Will you use Cloud SQL, Cloud Spanner, or BigQuery?', answer: '', confirmed: false },
      { id: 'gcp-data-2', question: 'Is Dataflow or Dataproc needed for processing?', answer: '', confirmed: false }
    );
    baseCompute.push(
      { id: 'gcp-comp-1', question: 'Will you use GKE or Compute Engine?', answer: '', confirmed: false },
      { id: 'gcp-comp-2', question: 'Is Cloud Run or Cloud Functions needed for serverless?', answer: '', confirmed: false }
    );
  }
  
  // Add AWS-specific questions
  if (provider === 'aws') {
    baseNetworking.push(
      { id: 'aws-net-1', question: 'Will you use AWS Transit Gateway?', answer: '', confirmed: false },
      { id: 'aws-net-2', question: 'Is AWS Direct Connect required?', answer: '', confirmed: false }
    );
    baseDataServices.push(
      { id: 'aws-data-1', question: 'Will you use RDS, Aurora, or DynamoDB?', answer: '', confirmed: false },
      { id: 'aws-data-2', question: 'Is Redshift or Athena needed for analytics?', answer: '', confirmed: false }
    );
    baseCompute.push(
      { id: 'aws-comp-1', question: 'Will you use EKS or EC2?', answer: '', confirmed: false },
      { id: 'aws-comp-2', question: 'Is Lambda or Fargate needed for serverless?', answer: '', confirmed: false }
    );
  }
  
  // Add Azure-specific questions
  if (provider === 'azure') {
    baseNetworking.push(
      { id: 'azure-net-1', question: 'Will you use Azure Virtual WAN?', answer: '', confirmed: false },
      { id: 'azure-net-2', question: 'Is ExpressRoute required?', answer: '', confirmed: false }
    );
    baseDataServices.push(
      { id: 'azure-data-1', question: 'Will you use Azure SQL, Cosmos DB, or Synapse?', answer: '', confirmed: false },
      { id: 'azure-data-2', question: 'Is Azure Data Factory needed?', answer: '', confirmed: false }
    );
    baseCompute.push(
      { id: 'azure-comp-1', question: 'Will you use AKS or Virtual Machines?', answer: '', confirmed: false },
      { id: 'azure-comp-2', question: 'Is Azure Functions or Container Apps needed?', answer: '', confirmed: false }
    );
  }
  
  return [
    { id: 'networking', name: 'Networking', icon: '🌐', questions: baseNetworking },
    { id: 'storage', name: 'Storage', icon: '💾', questions: baseStorage },
    { id: 'security', name: 'Security', icon: '🔒', questions: baseSecurity },
    { id: 'data-services', name: 'Data Services', icon: '🗄️', questions: baseDataServices },
    { id: 'ingestion', name: 'Data Ingestion', icon: '📥', questions: baseIngestion },
    { id: 'compute', name: 'Compute', icon: '🖥️', questions: baseCompute },
  ];
};

const getProviderInfo = (provider: CloudProvider) => {
  switch (provider) {
    case 'gcp': return { name: 'Google Cloud', icon: '🔴', color: 'bg-red-100 text-red-700' };
    case 'aws': return { name: 'AWS', icon: '🟠', color: 'bg-orange-100 text-orange-700' };
    case 'azure': return { name: 'Azure', icon: '🔵', color: 'bg-blue-100 text-blue-700' };
  }
};

export default function QAPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [project, setProject] = useState<ProjectData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  // Q&A State
  const [qaSections, setQASections] = useState<QASection[]>([]);
  const [expandedQASections, setExpandedQASections] = useState<Set<string>>(new Set(['networking']));
  const [editingQuestion, setEditingQuestion] = useState<string | null>(null);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [addingToSection, setAddingToSection] = useState<string | null>(null);
  const [newSectionName, setNewSectionName] = useState('');
  const [showAddSection, setShowAddSection] = useState(false);

  useEffect(() => {
    const fetchProject = async () => {
      const projectId = localStorage.getItem('selectedProjectId');
      
      if (!projectId) {
        router.push('/enterprise-platform');
        return;
      }
      
      if (!user?.email) {
        return;
      }
      
      try {
        const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`);
        if (res.ok) {
          const data = await res.json();
          setProject(data);
          
          // Initialize Q&A sections based on project type and provider
          const templates = getQATemplates(data.purpose || '', data.provider);
          setQASections(templates);
        } else {
          router.push('/enterprise-platform');
        }
      } catch (err) {
        console.error('Failed to fetch project:', err);
        router.push('/enterprise-platform');
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchProject();
  }, [router, user?.email]);

  // Calculate total progress
  const totalQuestions = qaSections.reduce((acc, s) => acc + s.questions.length, 0);
  const answeredQuestions = qaSections.reduce((acc, s) => acc + s.questions.filter(q => q.confirmed).length, 0);
  const progressPercent = totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-slate-500">Project not found</p>
      </div>
    );
  }

  const providerInfo = getProviderInfo(project.provider);

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/enterprise-platform/project-mapping">
                <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
                  <ArrowLeft className="w-5 h-5 text-slate-600" />
                </button>
              </Link>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center">
                  <MessageSquare className="w-6 h-6 text-indigo-600" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Project Q&A</h1>
                  <p className="text-sm text-slate-500">
                    {project.name} • {providerInfo.name} • {project.purpose || 'General'}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              {/* Progress */}
              <div className="text-right">
                <p className="text-sm font-medium text-slate-700">{answeredQuestions}/{totalQuestions} answered</p>
                <div className="w-32 h-2 bg-slate-200 rounded-full mt-1">
                  <div 
                    className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
              <button
                onClick={() => setShowAddSection(true)}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm"
              >
                <Plus className="w-4 h-4" />
                Add Section
              </button>
            </div>
          </div>
        </div>

        {/* Add New Section Form */}
        {showAddSection && (
          <div className="bg-indigo-50 rounded-xl border border-indigo-200 p-4">
            <div className="flex items-center gap-3">
              <input
                type="text"
                placeholder="New section name..."
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
              <button
                onClick={() => {
                  if (newSectionName.trim()) {
                    setQASections([...qaSections, {
                      id: `custom-${Date.now()}`,
                      name: newSectionName.trim(),
                      icon: '📋',
                      questions: []
                    }]);
                    setNewSectionName('');
                    setShowAddSection(false);
                  }
                }}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                Add
              </button>
              <button
                onClick={() => { setShowAddSection(false); setNewSectionName(''); }}
                className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Q&A Sections */}
        <div className="space-y-4">
          {qaSections.map((section) => (
            <div key={section.id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              {/* Section Header */}
              <button
                onClick={() => {
                  const newExpanded = new Set(expandedQASections);
                  if (newExpanded.has(section.id)) {
                    newExpanded.delete(section.id);
                  } else {
                    newExpanded.add(section.id);
                  }
                  setExpandedQASections(newExpanded);
                }}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{section.icon}</span>
                  <span className="font-semibold text-slate-900">{section.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    section.questions.filter(q => q.confirmed).length === section.questions.length && section.questions.length > 0
                      ? 'bg-green-100 text-green-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {section.questions.filter(q => q.confirmed).length}/{section.questions.length} answered
                  </span>
                </div>
                {expandedQASections.has(section.id) ? (
                  <ChevronUp className="w-5 h-5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400" />
                )}
              </button>

              {/* Section Questions */}
              {expandedQASections.has(section.id) && (
                <div className="px-6 pb-6 space-y-4">
                  {section.questions.map((question) => (
                    <div
                      key={question.id}
                      className={`p-4 rounded-lg border ${
                        question.confirmed
                          ? 'bg-green-50 border-green-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <p className="text-sm font-medium text-slate-700 flex items-center gap-2">
                          <HelpCircle className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          {question.question}
                        </p>
                        <button
                          onClick={() => {
                            const updatedSections = qaSections.map(s => {
                              if (s.id === section.id) {
                                return {
                                  ...s,
                                  questions: s.questions.filter(q => q.id !== question.id)
                                };
                              }
                              return s;
                            });
                            setQASections(updatedSections);
                          }}
                          className="text-slate-400 hover:text-red-500 transition-colors flex-shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      
                      {editingQuestion === question.id ? (
                        <div className="space-y-3">
                          <textarea
                            value={question.answer}
                            onChange={(e) => {
                              const updatedSections = qaSections.map(s => {
                                if (s.id === section.id) {
                                  return {
                                    ...s,
                                    questions: s.questions.map(q =>
                                      q.id === question.id ? { ...q, answer: e.target.value } : q
                                    )
                                  };
                                }
                                return s;
                              });
                              setQASections(updatedSections);
                            }}
                            placeholder="Type your answer..."
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                            rows={4}
                          />
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                const updatedSections = qaSections.map(s => {
                                  if (s.id === section.id) {
                                    return {
                                      ...s,
                                      questions: s.questions.map(q =>
                                        q.id === question.id ? { ...q, confirmed: true } : q
                                      )
                                    };
                                  }
                                  return s;
                                });
                                setQASections(updatedSections);
                                setEditingQuestion(null);
                              }}
                              className="flex items-center gap-1 px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700"
                            >
                              <Check className="w-4 h-4" />
                              Confirm Answer
                            </button>
                            <button
                              onClick={() => setEditingQuestion(null)}
                              className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg text-sm hover:bg-slate-300"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-4">
                          {question.answer ? (
                            <p className="text-sm text-slate-600 flex-1 whitespace-pre-wrap">{question.answer}</p>
                          ) : (
                            <p className="text-sm text-slate-400 italic">No answer yet</p>
                          )}
                          <button
                            onClick={() => setEditingQuestion(question.id)}
                            className="flex items-center gap-1 px-3 py-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg text-sm transition-colors flex-shrink-0"
                          >
                            <Edit2 className="w-4 h-4" />
                            {question.answer ? 'Edit' : 'Answer'}
                          </button>
                        </div>
                      )}
                      
                      {question.confirmed && !editingQuestion && (
                        <div className="mt-3 flex items-center gap-1 text-green-600 text-xs">
                          <CheckCircle className="w-3 h-3" />
                          Confirmed
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Add Question to Section */}
                  {addingToSection === section.id ? (
                    <div className="p-4 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                      <input
                        type="text"
                        placeholder="Type your question..."
                        value={newQuestionText}
                        onChange={(e) => setNewQuestionText(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm mb-3"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            if (newQuestionText.trim()) {
                              const updatedSections = qaSections.map(s => {
                                if (s.id === section.id) {
                                  return {
                                    ...s,
                                    questions: [...s.questions, {
                                      id: `custom-q-${Date.now()}`,
                                      question: newQuestionText.trim(),
                                      answer: '',
                                      confirmed: false
                                    }]
                                  };
                                }
                                return s;
                              });
                              setQASections(updatedSections);
                              setNewQuestionText('');
                              setAddingToSection(null);
                            }
                          }}
                          className="flex items-center gap-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700"
                        >
                          <Plus className="w-4 h-4" />
                          Add Question
                        </button>
                        <button
                          onClick={() => { setAddingToSection(null); setNewQuestionText(''); }}
                          className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg text-sm hover:bg-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setAddingToSection(section.id)}
                      className="w-full p-3 border border-dashed border-slate-300 rounded-lg text-slate-500 hover:border-indigo-400 hover:text-indigo-600 transition-colors flex items-center justify-center gap-2 text-sm"
                    >
                      <Plus className="w-4 h-4" />
                      Add Question
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}

          {qaSections.length === 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-4">
                <HelpCircle className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-medium text-slate-700 mb-2">No Q&A sections yet</h3>
              <p className="text-slate-500 text-sm max-w-md mx-auto mb-4">
                Add sections and questions to document project requirements.
              </p>
              <button
                onClick={() => setShowAddSection(true)}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm"
              >
                Add First Section
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
