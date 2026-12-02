"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { 
  FilePlus, 
  FileText, 
  Table, 
  Download,
  Save,
  MoreHorizontal,
  Search,
  Clock,
  FileSpreadsheet,
  Folder,
  ArrowLeft,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  ListOrdered,
  Undo,
  Redo,
  Printer,
  Share2,
  Star,
  Check,
  Strikethrough,
  ChevronDown,
  Plus,
  Loader2,
  Trash2,
  Sparkles,
  Wand2
} from "lucide-react";

interface SavedDocument {
  id: string;
  name: string;
  type: 'document' | 'spreadsheet';
  content: string;
  lastModified: string;
  starred: boolean;
}

type ViewMode = 'list' | 'document' | 'spreadsheet';

export default function DocumentCreatorPage() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [documents, setDocuments] = useState<SavedDocument[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentDoc, setCurrentDoc] = useState<SavedDocument | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showAiPrompt, setShowAiPrompt] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);

  // Backend API URL (matches pattern used across the app)
  const API_BASE_URL = typeof window !== 'undefined' && window.location.port === '3000'
    ? 'http://localhost:8000'
    : '';

  // Load documents from DB
  const loadDocuments = useCallback(async () => {
    if (!user?.email) return;
    setIsLoadingDocs(true);
    try {
      const res = await fetch(`/api/documents?user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        const docs: SavedDocument[] = (data.documents || []).map((d: any) => ({
          id: String(d.id),
          name: d.name,
          type: d.type || 'document',
          content: d.content || '',
          lastModified: d.updated_at ? new Date(d.updated_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          starred: d.starred || false,
        }));
        setDocuments(docs);
      }
    } catch (err) {
      console.error('Failed to load documents:', err);
    } finally {
      setIsLoadingDocs(false);
    }
  }, [user?.email]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  // Document Editor State
  const editorRef = useRef<HTMLDivElement>(null);
  const [docTitle, setDocTitle] = useState('Untitled Document');
  const [fontSize, _setFontSize] = useState(11);
  const [fontFamily, _setFontFamily] = useState('Arial');
  // Note: _setFontSize and _setFontFamily reserved for future font toolbar implementation

  // Spreadsheet State
  const [sheetTitle, setSheetTitle] = useState('Untitled Spreadsheet');
  const [sheetData, setSheetData] = useState<string[][]>(
    Array(100).fill(null).map(() => Array(26).fill(''))
  );
  const [selectedCell, setSelectedCell] = useState<{row: number; col: number} | null>(null);
  const [selectedRange, setSelectedRange] = useState<{start: {row: number; col: number}; end: {row: number; col: number}} | null>(null);
  const [editingCell, setEditingCell] = useState<{row: number; col: number} | null>(null);
  const [formulaBarValue, setFormulaBarValue] = useState('');
  const [columnWidths, setColumnWidths] = useState<number[]>(Array(26).fill(100));

  const filteredDocuments = documents.filter(doc => 
    doc.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Document Editor Commands
  const execCommand = useCallback((command: string, value?: string) => {
    document.execCommand(command, false, value);
    editorRef.current?.focus();
  }, []);

  const formatBlock = useCallback((tag: string) => {
    document.execCommand('formatBlock', false, tag);
    editorRef.current?.focus();
  }, []);

  // Auto-save
  useEffect(() => {
    if (viewMode !== 'list' && currentDoc) {
      const timer = setTimeout(() => {
        handleSave();
      }, 2000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [sheetData, viewMode, currentDoc]);

  const handleSave = async () => {
    if (!user?.email) return;
    setIsSaving(true);
    try {
      let name = '';
      let content = '';
      let type: 'document' | 'spreadsheet' = 'document';

      if (viewMode === 'document' && editorRef.current) {
        name = docTitle;
        content = editorRef.current.innerHTML;
        type = 'document';
      } else if (viewMode === 'spreadsheet') {
        name = sheetTitle;
        content = JSON.stringify(sheetData);
        type = 'spreadsheet';
      }

      if (currentDoc) {
        // Update existing
        await fetch('/api/documents', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: currentDoc.id, name, content }),
        });
        setDocuments(prev => prev.map(d =>
          d.id === currentDoc.id
            ? { ...d, name, content, lastModified: new Date().toISOString().split('T')[0] as string }
            : d
        ));
      } else {
        // Create new
        const res = await fetch('/api/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_email: user.email, name, type, content }),
        });
        if (res.ok) {
          const saved = await res.json();
          const newDoc: SavedDocument = {
            id: String(saved.id),
            name: saved.name,
            type: saved.type,
            content: saved.content,
            lastModified: new Date().toISOString().split('T')[0],
            starred: false,
          };
          setDocuments(prev => [newDoc, ...prev]);
          setCurrentDoc(newDoc);
        }
      }
      setLastSaved(new Date());
    } catch (err) {
      console.error('Save failed:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await fetch(`/api/documents?id=${docId}`, { method: 'DELETE' });
      setDocuments(prev => prev.filter(d => d.id !== docId));
      setShowDeleteConfirm(null);
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleToggleStar = async (docId: string) => {
    const doc = documents.find(d => d.id === docId);
    if (!doc) return;
    try {
      await fetch('/api/documents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: docId, starred: !doc.starred }),
      });
      setDocuments(prev => prev.map(d =>
        d.id === docId ? { ...d, starred: !d.starred } : d
      ));
    } catch (err) {
      console.error('Star toggle failed:', err);
    }
  };

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim() || !user?.email) return;
    setIsGenerating(true);
    setShowAiPrompt(false);
    try {
      // Use Diana backend /chat endpoint to generate document content
      const res = await fetch(`${API_BASE_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Generate a professional document in HTML format (use h1, h2, h3, p, ul, li, strong, em tags) for the following request. Only output the HTML content, no markdown:\n\n${aiPrompt}`,
          session_id: `doc-gen-${Date.now()}`,
          user_email: user.email,
          provider: 'gcp',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const generatedContent = data.response || data.message || data.reply || '';
        // Clean up potential markdown wrapper
        const htmlContent = generatedContent
          .replace(/^```html\n?/i, '')
          .replace(/\n?```$/i, '')
          .replace(/^```\n?/, '')
          .replace(/\n?```$/, '');
        setDocTitle(aiPrompt.slice(0, 60) || 'AI Generated Document');
        setViewMode('document');
        setCurrentDoc(null);
        setTimeout(() => {
          if (editorRef.current) {
            editorRef.current.innerHTML = htmlContent;
          }
        }, 100);
      }
    } catch (err) {
      console.error('AI generation failed:', err);
    } finally {
      setIsGenerating(false);
      setAiPrompt('');
    }
  };

  const openDocument = (doc: SavedDocument) => {
    setCurrentDoc(doc);
    if (doc.type === 'document') {
      setDocTitle(doc.name);
      setViewMode('document');
      setTimeout(() => {
        if (editorRef.current) {
          editorRef.current.innerHTML = doc.content;
        }
      }, 0);
    } else {
      setSheetTitle(doc.name);
      try {
        setSheetData(JSON.parse(doc.content));
      } catch {
        setSheetData(Array(100).fill(null).map(() => Array(26).fill('')));
      }
      setViewMode('spreadsheet');
    }
  };

  const createNew = (type: 'document' | 'spreadsheet') => {
    setCurrentDoc(null);
    if (type === 'document') {
      setDocTitle('Untitled Document');
      setViewMode('document');
      setTimeout(() => {
        if (editorRef.current) {
          editorRef.current.innerHTML = '';
          editorRef.current.focus();
        }
      }, 0);
    } else {
      setSheetTitle('Untitled Spreadsheet');
      setSheetData(Array(100).fill(null).map(() => Array(26).fill('')));
      setSelectedCell(null);
      setViewMode('spreadsheet');
    }
  };

  const getColumnLetter = (index: number) => {
    let letter = '';
    while (index >= 0) {
      letter = String.fromCharCode(65 + (index % 26)) + letter;
      index = Math.floor(index / 26) - 1;
    }
    return letter;
  };

  const handleCellChange = (row: number, col: number, value: string) => {
    const newData = [...sheetData];
    if (!newData[row]) newData[row] = Array(26).fill('');
    newData[row][col] = value;
    setSheetData(newData);
  };

  const handleCellKeyDown = (e: React.KeyboardEvent, row: number, col: number) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      setEditingCell(null);
      setSelectedCell({ row: row + 1, col });
    } else if (e.key === 'Tab') {
      e.preventDefault();
      setEditingCell(null);
      setSelectedCell({ row, col: col + 1 });
    } else if (e.key === 'Escape') {
      setEditingCell(null);
    }
  };

  const handleCellClick = (row: number, col: number) => {
    setSelectedCell({ row, col });
    setFormulaBarValue(sheetData[row]?.[col] || '');
  };

  const handleCellDoubleClick = (row: number, col: number) => {
    setEditingCell({ row, col });
    setSelectedCell({ row, col });
  };

  // List View
  if (viewMode === 'list') {
    return (
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-orange-500 rounded-lg flex items-center justify-center">
              <FilePlus className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-2xl font-semibold text-slate-900">
              Document Creator
            </h1>
          </div>
          <p className="text-slate-600 text-sm ml-13">Create and manage your documents and spreadsheets</p>
        </div>

        {/* Create New Buttons */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <button
            onClick={() => createNew('document')}
            className="flex items-center gap-4 p-5 bg-white rounded-lg border border-slate-200 hover:border-orange-300 hover:bg-orange-50 transition-all group"
          >
            <div className="w-12 h-12 bg-orange-500 rounded-lg flex items-center justify-center">
              <FileText className="w-6 h-6 text-white" />
            </div>
            <div className="text-left">
              <h3 className="font-semibold text-slate-900">New Document</h3>
              <p className="text-slate-600 text-sm">Rich text editor</p>
            </div>
          </button>
          <button
            onClick={() => createNew('spreadsheet')}
            className="flex items-center gap-4 p-5 bg-white rounded-lg border border-slate-200 hover:border-orange-300 hover:bg-orange-50 transition-all group"
          >
            <div className="w-12 h-12 bg-orange-500 rounded-lg flex items-center justify-center">
              <Table className="w-6 h-6 text-white" />
            </div>
            <div className="text-left">
              <h3 className="font-semibold text-slate-900">New Spreadsheet</h3>
              <p className="text-slate-600 text-sm">Grid with formulas</p>
            </div>
          </button>
          <button
            onClick={() => setShowAiPrompt(true)}
            disabled={isGenerating}
            className="flex items-center gap-4 p-5 bg-gradient-to-br from-violet-50 to-purple-50 rounded-lg border border-violet-200 hover:border-violet-400 hover:from-violet-100 hover:to-purple-100 transition-all group"
          >
            <div className="w-12 h-12 bg-gradient-to-br from-violet-500 to-purple-600 rounded-lg flex items-center justify-center">
              {isGenerating ? <Loader2 className="w-6 h-6 text-white animate-spin" /> : <Sparkles className="w-6 h-6 text-white" />}
            </div>
            <div className="text-left">
              <h3 className="font-semibold text-slate-900">{isGenerating ? 'Generating...' : 'AI Generate'}</h3>
              <p className="text-slate-600 text-sm">Diana writes for you</p>
            </div>
          </button>
        </div>

        {/* AI Generation Prompt */}
        {showAiPrompt && (
          <div className="mb-6 bg-gradient-to-r from-violet-50 to-purple-50 border border-violet-200 rounded-lg p-5">
            <h3 className="font-semibold text-violet-900 mb-3 flex items-center gap-2">
              <Wand2 className="w-4 h-4" />
              Describe the document you want Diana to generate
            </h3>
            <textarea
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g., A technical proposal for migrating an e-commerce platform from on-premise to GCP, including architecture overview, timeline, and cost estimates..."
              className="w-full px-4 py-3 border border-violet-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none h-24 bg-white"
            />
            <div className="flex items-center gap-3 mt-3">
              <button
                onClick={() => { setShowAiPrompt(false); setAiPrompt(''); }}
                className="px-4 py-2 text-slate-600 hover:bg-white rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAiGenerate}
                disabled={!aiPrompt.trim()}
                className="flex items-center gap-2 px-5 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                Generate Document
              </button>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search documents..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Recent Documents */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-semibold text-slate-900">Recent Documents</h2>
          </div>
          {isLoadingDocs ? (
            <div className="p-12 text-center">
              <Loader2 className="w-8 h-8 text-orange-400 mx-auto mb-3 animate-spin" />
              <p className="text-slate-500 text-sm">Loading documents...</p>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="p-12 text-center">
              <Folder className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-600 text-sm">No documents yet. Create your first one!</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredDocuments.map((doc) => (
                <div
                  key={doc.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDocument(doc)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDocument(doc); } }}
                  className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                    doc.type === 'document' ? 'bg-orange-100' : 'bg-green-100'
                  }`}>
                    {doc.type === 'document' ? (
                      <FileText className="w-5 h-5 text-orange-600" />
                    ) : (
                      <FileSpreadsheet className="w-5 h-5 text-green-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-900 text-sm truncate">{doc.name}</h3>
                      {doc.starred && <Star className="w-4 h-4 text-orange-500 fill-orange-500 flex-shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {doc.lastModified}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleToggleStar(doc.id); }}
                      className="p-2 hover:bg-slate-100 rounded-lg"
                      title={doc.starred ? 'Unstar' : 'Star'}
                    >
                      <Star className={`w-4 h-4 ${doc.starred ? 'text-orange-500 fill-orange-500' : 'text-slate-400'}`} />
                    </button>
                    {showDeleteConfirm === doc.id ? (
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleDelete(doc.id)}
                          className="px-2 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600"
                        >
                          Delete
                        </button>
                        <button
                          onClick={() => setShowDeleteConfirm(null)}
                          className="px-2 py-1 text-xs bg-slate-200 text-slate-700 rounded hover:bg-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={(e) => { e.stopPropagation(); setShowDeleteConfirm(doc.id); }}
                        className="p-2 hover:bg-red-50 rounded-lg"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4 text-slate-400 hover:text-red-500" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Document Editor (Google Docs-like)
  if (viewMode === 'document') {
    return (
      <div className="h-screen flex flex-col bg-white -m-6">
        {/* Top Bar */}
        <div className="bg-white border-b border-slate-200 px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => { handleSave(); setViewMode('list'); }}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
              </button>
              <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center">
                <FileText className="w-4 h-4 text-white" />
              </div>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="text-base font-semibold text-slate-900 bg-transparent border-none focus:outline-none focus:ring-0 w-64"
              />
            </div>
            <div className="flex items-center gap-3">
              {isSaving ? (
                <span className="text-sm text-slate-500 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving
                </span>
              ) : lastSaved ? (
                <span className="text-sm text-slate-500 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-green-500" />
                  Saved
                </span>
              ) : null}
              <button 
                onClick={handleSave}
                className="px-3 py-1.5 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors text-sm font-medium"
              >
                Save
              </button>
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex items-center gap-1 overflow-x-auto">
          <button onClick={() => execCommand('bold')} className="p-1.5 hover:bg-white rounded transition-colors" title="Bold">
            <Bold className="w-4 h-4 text-slate-700" />
          </button>
          <button onClick={() => execCommand('italic')} className="p-1.5 hover:bg-white rounded transition-colors" title="Italic">
            <Italic className="w-4 h-4 text-slate-700" />
          </button>
          <button onClick={() => execCommand('underline')} className="p-1.5 hover:bg-white rounded transition-colors" title="Underline">
            <Underline className="w-4 h-4 text-slate-700" />
          </button>
          
          <div className="w-px h-5 bg-slate-300 mx-2" />
          
          <button onClick={() => formatBlock('h1')} className="px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white rounded transition-colors" title="Heading 1">
            H1
          </button>
          <button onClick={() => formatBlock('h2')} className="px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white rounded transition-colors" title="Heading 2">
            H2
          </button>
          
          <div className="w-px h-5 bg-slate-300 mx-2" />
          
          <button onClick={() => execCommand('justifyLeft')} className="p-1.5 hover:bg-white rounded transition-colors" title="Align Left">
            <AlignLeft className="w-4 h-4 text-slate-700" />
          </button>
          <button onClick={() => execCommand('justifyCenter')} className="p-1.5 hover:bg-white rounded transition-colors" title="Align Center">
            <AlignCenter className="w-4 h-4 text-slate-700" />
          </button>
          <button onClick={() => execCommand('justifyRight')} className="p-1.5 hover:bg-white rounded transition-colors" title="Align Right">
            <AlignRight className="w-4 h-4 text-slate-700" />
          </button>
          
          <div className="w-px h-5 bg-slate-300 mx-2" />
          
          <button onClick={() => execCommand('insertUnorderedList')} className="p-1.5 hover:bg-white rounded transition-colors" title="Bullet List">
            <List className="w-4 h-4 text-slate-700" />
          </button>
          <button onClick={() => execCommand('insertOrderedList')} className="p-1.5 hover:bg-white rounded transition-colors" title="Numbered List">
            <ListOrdered className="w-4 h-4 text-slate-700" />
          </button>
        </div>

        {/* Editor Content */}
        <div className="flex-1 overflow-auto bg-slate-50 p-8">
          <div 
            ref={editorRef}
            contentEditable
            className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-lg p-16 min-h-[11in] outline-none focus:ring-2 focus:ring-orange-500"
            style={{ fontFamily, fontSize: `${fontSize}pt`, lineHeight: '1.6' }}
          />
        </div>
      </div>
    );
  }

  // Spreadsheet Editor (Google Sheets-like)
  if (viewMode === 'spreadsheet') {
    return (
      <div className="h-screen flex flex-col bg-slate-100 -m-6">
        {/* Top Bar */}
        <div className="bg-white border-b border-slate-200 px-4 py-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => { handleSave(); setViewMode('list'); }}
                className="p-2 hover:bg-slate-100 rounded-lg"
              >
                <ArrowLeft className="w-5 h-5 text-slate-600" />
              </button>
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <Table className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <input
                  type="text"
                  value={sheetTitle}
                  onChange={(e) => setSheetTitle(e.target.value)}
                  className="text-lg font-medium text-slate-900 bg-transparent border-none focus:outline-none focus:ring-0 w-64"
                />
                <div className="flex items-center gap-4 text-xs text-slate-500">
                  <span>File</span>
                  <span>Edit</span>
                  <span>View</span>
                  <span>Insert</span>
                  <span>Format</span>
                  <span>Data</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isSaving ? (
                <span className="text-sm text-slate-500 flex items-center gap-1">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </span>
              ) : lastSaved ? (
                <span className="text-sm text-slate-500 flex items-center gap-1">
                  <Check className="w-4 h-4 text-green-500" />
                  Saved
                </span>
              ) : null}
              <button className="p-2 hover:bg-slate-100 rounded-lg">
                <Share2 className="w-5 h-5 text-slate-600" />
              </button>
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-1.5 flex items-center gap-1">
          <button className="p-2 hover:bg-slate-200 rounded"><Undo className="w-4 h-4 text-slate-600" /></button>
          <button className="p-2 hover:bg-slate-200 rounded"><Redo className="w-4 h-4 text-slate-600" /></button>
          <button className="p-2 hover:bg-slate-200 rounded"><Printer className="w-4 h-4 text-slate-600" /></button>
          <div className="w-px h-6 bg-slate-300 mx-1" />
          <select className="px-2 py-1 text-sm border border-slate-200 rounded bg-white">
            <option>$</option>
            <option>%</option>
            <option>.0</option>
          </select>
          <div className="w-px h-6 bg-slate-300 mx-1" />
          <button className="p-2 hover:bg-slate-200 rounded"><Bold className="w-4 h-4 text-slate-600" /></button>
          <button className="p-2 hover:bg-slate-200 rounded"><Italic className="w-4 h-4 text-slate-600" /></button>
          <button className="p-2 hover:bg-slate-200 rounded"><Strikethrough className="w-4 h-4 text-slate-600" /></button>
          <div className="w-px h-6 bg-slate-300 mx-1" />
          <button className="p-2 hover:bg-slate-200 rounded"><AlignLeft className="w-4 h-4 text-slate-600" /></button>
          <button className="p-2 hover:bg-slate-200 rounded"><AlignCenter className="w-4 h-4 text-slate-600" /></button>
          <button className="p-2 hover:bg-slate-200 rounded"><AlignRight className="w-4 h-4 text-slate-600" /></button>
        </div>

        {/* Formula Bar */}
        <div className="bg-white border-b border-slate-200 px-2 py-1 flex items-center gap-2">
          <div className="w-16 px-2 py-1 bg-slate-100 rounded text-sm font-mono text-center border border-slate-200">
            {selectedCell ? `${getColumnLetter(selectedCell.col)}${selectedCell.row + 1}` : ''}
          </div>
          <div className="text-slate-300">|</div>
          <input
            type="text"
            value={formulaBarValue}
            onChange={(e) => {
              setFormulaBarValue(e.target.value);
              if (selectedCell) {
                handleCellChange(selectedCell.row, selectedCell.col, e.target.value);
              }
            }}
            placeholder="Enter value or formula..."
            className="flex-1 px-2 py-1 text-sm border-none focus:outline-none focus:ring-0"
          />
        </div>

        {/* Spreadsheet Grid */}
        <div className="flex-1 overflow-auto bg-white">
          <table className="border-collapse w-full">
            <thead className="sticky top-0 z-20 bg-slate-100">
              <tr>
                <th className="w-10 h-6 border-r border-b border-slate-300 bg-slate-200 sticky left-0 z-30"></th>
                {Array(26).fill(null).map((_, i) => (
                  <th 
                    key={i} 
                    className="min-w-[100px] h-6 border-r border-b border-slate-300 text-xs font-medium text-slate-600 bg-slate-100"
                    style={{ width: columnWidths[i] }}
                  >
                    {getColumnLetter(i)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheetData.slice(0, 50).map((row, rowIndex) => (
                <tr key={rowIndex}>
                  <td className="w-10 h-6 border-r border-b border-slate-200 bg-slate-100 text-xs font-medium text-slate-600 text-center sticky left-0 z-10">
                    {rowIndex + 1}
                  </td>
                  {row.slice(0, 26).map((cell, colIndex) => {
                    const isSelected = selectedCell?.row === rowIndex && selectedCell?.col === colIndex;
                    const isEditing = editingCell?.row === rowIndex && editingCell?.col === colIndex;
                    
                    return (
                      <td
                        key={colIndex}
                        onClick={() => handleCellClick(rowIndex, colIndex)}
                        onDoubleClick={() => handleCellDoubleClick(rowIndex, colIndex)}
                        className={`min-w-[100px] h-6 border-r border-b border-slate-200 p-0 relative ${
                          isSelected ? 'outline outline-2 outline-blue-500 z-10' : ''
                        }`}
                        style={{ width: columnWidths[colIndex] }}
                      >
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={cell}
                            onChange={(e) => handleCellChange(rowIndex, colIndex, e.target.value)}
                            onBlur={() => setEditingCell(null)}
                            onKeyDown={(e) => handleCellKeyDown(e, rowIndex, colIndex)}
                            className="w-full h-full px-1 text-sm border-none focus:outline-none focus:ring-0 bg-white"
                          />
                        ) : (
                          <div className="w-full h-full px-1 text-sm truncate leading-6">
                            {cell}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Sheet Tabs */}
        <div className="bg-slate-100 border-t border-slate-200 px-4 py-1 flex items-center gap-2">
          <button className="p-1 hover:bg-slate-200 rounded">
            <Plus className="w-4 h-4 text-slate-600" />
          </button>
          <div className="px-4 py-1 bg-white border border-slate-200 rounded-t text-sm font-medium">
            Sheet1
          </div>
        </div>
      </div>
    );
  }

  return null;
}
