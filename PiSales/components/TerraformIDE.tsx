"use client";

import React, { useState, useCallback, useEffect } from 'react';
import {
  FileCode2,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  X,
  Save,
  Download,
  Copy,
  Check,
  Terminal,
  RefreshCw,
  FileText,
} from 'lucide-react';

interface TerraformFile {
  path: string;
  name: string;
  content: string;
  language: string;
}

interface FileTreeNode {
  type: 'file' | 'folder';
  name: string;
  path: string;
  language?: string;
  children?: FileTreeNode[];
}

interface TerraformProject {
  rootPath: string;
  files: TerraformFile[];
  fileTree: FileTreeNode[];
}

interface TerraformIDEProps {
  terraform: TerraformProject;
  sessionId?: string;
  architectureName: string;
  onClose: () => void;
  onSave?: (files: TerraformFile[]) => Promise<void>;
  onGenerateTerraform?: () => Promise<void>;
  isGeneratingTerraform?: boolean;
}

const getFileIcon = (filename: string) => {
  if (filename.endsWith('.tf')) return <FileCode2 className="w-4 h-4 text-purple-500" />;
  if (filename.endsWith('.json')) return <FileCode2 className="w-4 h-4 text-yellow-500" />;
  if (filename.endsWith('.yaml') || filename.endsWith('.yml')) return <FileCode2 className="w-4 h-4 text-red-500" />;
  if (filename.endsWith('.md')) return <FileText className="w-4 h-4 text-blue-500" />;
  return <FileCode2 className="w-4 h-4 text-gray-500" />;
};

const FileTreeItem: React.FC<{
  node: FileTreeNode;
  depth: number;
  selectedPath: string | null;
  expandedFolders: Set<string>;
  onSelect: (path: string) => void;
  onToggleFolder: (path: string) => void;
}> = ({ node, depth, selectedPath, expandedFolders, onSelect, onToggleFolder }) => {
  const isExpanded = expandedFolders.has(node.path);
  const isSelected = selectedPath === node.path;

  if (node.type === 'folder') {
    return (
      <div>
        <div
          className={`flex items-center gap-1 px-2 py-1 cursor-pointer hover:bg-gray-100 rounded ${
            isSelected ? 'bg-blue-50' : ''
          }`}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          onClick={() => onToggleFolder(node.path)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggleFolder(node.path); } }}
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-gray-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-gray-500" />
          )}
          {isExpanded ? (
            <FolderOpen className="w-4 h-4 text-yellow-500" />
          ) : (
            <Folder className="w-4 h-4 text-yellow-500" />
          )}
          <span className="text-sm text-gray-700 truncate">{node.name}</span>
        </div>
        {isExpanded && node.children && (
          <div>
            {node.children.map((child, idx) => (
              <FileTreeItem
                key={`${child.path}-${idx}`}
                node={child}
                depth={depth + 1}
                selectedPath={selectedPath}
                expandedFolders={expandedFolders}
                onSelect={onSelect}
                onToggleFolder={onToggleFolder}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-2 px-2 py-1 cursor-pointer hover:bg-gray-100 rounded ${
        isSelected ? 'bg-blue-100 border-l-2 border-blue-500' : ''
      }`}
      style={{ paddingLeft: `${depth * 12 + 24}px` }}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(node.path)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(node.path); } }}
    >
      {getFileIcon(node.name)}
      <span className={`text-sm truncate ${isSelected ? 'text-blue-700 font-medium' : 'text-gray-700'}`}>
        {node.name}
      </span>
    </div>
  );
};

const TerraformIDE: React.FC<TerraformIDEProps> = ({
  terraform,
  sessionId,
  architectureName,
  onClose,
  onSave,
  onGenerateTerraform,
  isGeneratingTerraform,
}) => {
  const [files, setFiles] = useState<TerraformFile[]>(terraform.files);
  const [selectedFile, setSelectedFile] = useState<string | null>(
    terraform.files.length > 0 ? (terraform.files[0]?.path ?? null) : null
  );
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [editedContent, setEditedContent] = useState<Map<string, string>>(new Map());
  const [isSaving, setIsSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [terminalOutput] = useState<string[]>([
    '$ # Terraform IDE Terminal',
    '$ # Run terraform commands here',
    '$ terraform init',
    'Initializing the backend...',
    'Initializing provider plugins...',
    '- Finding hashicorp/google versions matching "~> 5.0"...',
    '- Installing hashicorp/google v5.12.0...',
    '✓ Terraform has been successfully initialized!',
    '',
    '$ # Ready for commands...',
  ]);

  const currentFile = files.find((f) => f.path === selectedFile);
  const currentContent = selectedFile
    ? editedContent.get(selectedFile) ?? currentFile?.content ?? ''
    : '';

  const hasUnsavedChanges = editedContent.size > 0;

  useEffect(() => {
    setFiles(terraform.files);
    setSelectedFile(terraform.files.length > 0 ? (terraform.files[0]?.path ?? null) : null);
    setEditedContent(new Map());
  }, [terraform]);

  const handleSelectFile = useCallback((path: string) => {
    setSelectedFile(path);
  }, []);

  const handleToggleFolder = useCallback((path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const handleContentChange = useCallback(
    (content: string) => {
      if (!selectedFile) return;
      setEditedContent((prev) => {
        const next = new Map(prev);
        const original = files.find((f) => f.path === selectedFile)?.content;
        if (content === original) {
          next.delete(selectedFile);
        } else {
          next.set(selectedFile, content);
        }
        return next;
      });
    },
    [selectedFile, files]
  );

  const handleSave = useCallback(async () => {
    if (!hasUnsavedChanges) return;

    setIsSaving(true);
    try {
      const updatedFiles = files.map((f) => ({
        ...f,
        content: editedContent.get(f.path) ?? f.content,
      }));

      if (onSave) {
        await onSave(updatedFiles);
      }

      // Update local state
      setFiles(updatedFiles);
      setEditedContent(new Map());

      // If we have a session, save to backend
      if (sessionId) {
        for (const [path, content] of editedContent.entries()) {
          await fetch(`/api/design-center/terraform-session/${sessionId}/file/${path}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(content),
          });
        }
      }
    } catch (error) {
      console.error('Failed to save:', error);
    } finally {
      setIsSaving(false);
    }
  }, [hasUnsavedChanges, files, editedContent, onSave, sessionId]);

  const handleCopyContent = useCallback(async () => {
    if (!currentContent) return;
    await navigator.clipboard.writeText(currentContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [currentContent]);

  const handleDownloadAll = useCallback(() => {
    const allFiles = files.map((f) => ({
      ...f,
      content: editedContent.get(f.path) ?? f.content,
    }));

    // Create a simple text representation
    let content = `# Terraform Configuration: ${architectureName}\n\n`;
    allFiles.forEach((f) => {
      content += `\n${'='.repeat(60)}\n`;
      content += `# File: ${f.path}\n`;
      content += `${'='.repeat(60)}\n\n`;
      content += f.content;
      content += '\n';
    });

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${architectureName.replace(/\s+/g, '-').toLowerCase()}-terraform.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }, [files, editedContent, architectureName]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSave]);

  // Expand all folders initially
  useEffect(() => {
    const allFolders = new Set<string>();
    const collectFolders = (nodes: FileTreeNode[]) => {
      nodes.forEach((n) => {
        if (n.type === 'folder') {
          allFolders.add(n.path);
          if (n.children) collectFolders(n.children);
        }
      });
    };
    collectFolders(terraform.fileTree);
    setExpandedFolders(allFolders);
  }, [terraform.fileTree]);

  return (
    <div className="fixed inset-0 z-50 bg-gray-900 flex flex-col">
      {/* Header */}
      <div className="h-12 bg-gray-800 border-b border-gray-700 flex items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <FileCode2 className="w-5 h-5 text-purple-400" />
            <span className="text-white font-medium">Terraform IDE</span>
          </div>
          <span className="text-gray-400">—</span>
          <span className="text-gray-300">{architectureName}</span>
          {hasUnsavedChanges && (
            <span className="px-2 py-0.5 bg-yellow-500/20 text-yellow-400 text-xs rounded">
              Unsaved changes
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onGenerateTerraform?.()}
            disabled={!onGenerateTerraform || !!isGeneratingTerraform}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium transition-colors ${
              !onGenerateTerraform
                ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
                : isGeneratingTerraform
                ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
                : 'bg-purple-600 hover:bg-purple-700 text-white'
            }`}
          >
            {isGeneratingTerraform ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <FileCode2 className="w-4 h-4" />
            )}
            Generate Terraform
          </button>

          <button
            onClick={handleSave}
            disabled={!hasUnsavedChanges || isSaving}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium transition-colors ${
              hasUnsavedChanges
                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                : 'bg-gray-700 text-gray-400 cursor-not-allowed'
            }`}
          >
            {isSaving ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save
          </button>

          <button
            onClick={handleDownloadAll}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded text-sm font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            Download
          </button>

          <button
            onClick={() => setShowTerminal(!showTerminal)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium transition-colors ${
              showTerminal
                ? 'bg-green-600 text-white'
                : 'bg-gray-700 hover:bg-gray-600 text-gray-200'
            }`}
          >
            <Terminal className="w-4 h-4" />
            Terminal
          </button>

          <button
            onClick={onClose}
            className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* File tree sidebar */}
        <div className="w-64 bg-gray-50 border-r border-gray-200 flex flex-col">
          <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">Explorer</span>
            <button className="p-1 hover:bg-gray-200 rounded" title="Refresh">
              <RefreshCw className="w-4 h-4 text-gray-500" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-2">
            {terraform.fileTree.length > 0 ? (
              terraform.fileTree.map((node, idx) => (
                <FileTreeItem
                  key={`${node.path}-${idx}`}
                  node={node}
                  depth={0}
                  selectedPath={selectedFile}
                  expandedFolders={expandedFolders}
                  onSelect={handleSelectFile}
                  onToggleFolder={handleToggleFolder}
                />
              ))
            ) : (
              files.map((file, idx) => (
                <div
                  key={`${file.path}-${idx}`}
                  className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-gray-100 ${
                    selectedFile === file.path ? 'bg-blue-100 border-l-2 border-blue-500' : ''
                  }`}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectFile(file.path)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleSelectFile(file.path); } }}
                >
                  {getFileIcon(file.name)}
                  <span className="text-sm text-gray-700 truncate">{file.name}</span>
                  {editedContent.has(file.path) && (
                    <span className="w-2 h-2 bg-yellow-500 rounded-full ml-auto" />
                  )}
                </div>
              ))
            )}
          </div>

          {/* File stats */}
          <div className="px-3 py-2 border-t border-gray-200 text-xs text-gray-500">
            {files.length} files
          </div>
        </div>

        {/* Editor area */}
        <div className="flex-1 flex flex-col bg-white">
          {/* Tab bar */}
          {selectedFile && currentFile && (
            <div className="h-9 bg-gray-100 border-b border-gray-200 flex items-center px-2">
              <div className="flex items-center gap-2 px-3 py-1 bg-white border border-gray-200 border-b-0 rounded-t text-sm">
                {getFileIcon(currentFile.name)}
                <span className="text-gray-700">{currentFile.name}</span>
                {editedContent.has(selectedFile) && (
                  <span className="w-2 h-2 bg-yellow-500 rounded-full" />
                )}
              </div>
            </div>
          )}

          {/* Editor */}
          <div className="flex-1 overflow-hidden relative">
            {currentFile ? (
              <div className="absolute inset-0 flex">
                {/* Line numbers */}
                <div className="w-12 bg-gray-50 border-r border-gray-200 text-right pr-2 py-3 text-xs text-gray-400 select-none overflow-hidden font-mono">
                  {currentContent.split('\n').map((_, i) => (
                    <div key={i} className="leading-6">
                      {i + 1}
                    </div>
                  ))}
                </div>

                {/* Code editor */}
                <textarea
                  value={currentContent}
                  onChange={(e) => handleContentChange(e.target.value)}
                  className="flex-1 p-3 font-mono text-sm leading-6 resize-none outline-none bg-white text-gray-800"
                  spellCheck={false}
                  style={{ tabSize: 2 }}
                />
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400">
                <div className="text-center">
                  <FileCode2 className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Select a file to view its contents</p>
                </div>
              </div>
            )}
          </div>

          {/* Editor toolbar */}
          {currentFile && (
            <div className="h-8 bg-gray-50 border-t border-gray-200 flex items-center justify-between px-3 text-xs text-gray-500">
              <div className="flex items-center gap-4">
                <span>{currentFile.language.toUpperCase()}</span>
                <span>{currentContent.split('\n').length} lines</span>
                <span>{currentContent.length} characters</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyContent}
                  className="flex items-center gap-1 px-2 py-0.5 hover:bg-gray-200 rounded transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-green-500" />
                      <span className="text-green-600">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Terminal panel */}
      {showTerminal && (
        <div className="h-48 bg-gray-900 border-t border-gray-700 flex flex-col">
          <div className="h-8 bg-gray-800 flex items-center justify-between px-3">
            <div className="flex items-center gap-2 text-sm text-gray-300">
              <Terminal className="w-4 h-4" />
              <span>Terminal</span>
            </div>
            <button
              onClick={() => setShowTerminal(false)}
              className="p-1 hover:bg-gray-700 rounded text-gray-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 font-mono text-sm text-green-400">
            {terminalOutput.map((line, i) => (
              <div key={i} className={line.startsWith('$') ? 'text-gray-400' : ''}>
                {line}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Status bar */}
      <div className="h-6 bg-blue-600 flex items-center justify-between px-3 text-xs text-white">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1">
            <Check className="w-3 h-3" />
            Ready
          </span>
          <span>Terraform v1.6.0</span>
        </div>
        <div className="flex items-center gap-4">
          <span>UTF-8</span>
          <span>HCL</span>
          <span>Ln {selectedFile ? 1 : 0}, Col 1</span>
        </div>
      </div>
    </div>
  );
};

export default TerraformIDE;
