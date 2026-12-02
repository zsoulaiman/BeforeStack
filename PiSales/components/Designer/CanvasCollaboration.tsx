"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import {
  MessageCircle,
  X,
  Send,
  CheckCircle,
  Trash2,
  Users,
  ChevronDown,
  ChevronUp,
  Circle,
} from 'lucide-react';

// ============================================
// TYPES
// ============================================

interface CanvasComment {
  id: number;
  architecture_id: string;
  user_email: string;
  user_name: string;
  content: string;
  x: number;
  y: number;
  node_id: string | null;
  resolved: boolean;
  resolved_by: string | null;
  parent_id: number | null;
  created_at: string;
  updated_at: string;
}

interface PresenceUser {
  user_email: string;
  user_name: string;
  cursor_x: number;
  cursor_y: number;
  color: string;
  last_seen: string;
}

interface CanvasCollaborationProps {
  architectureId: string | null;
}

// Assign consistent colors to users
const PRESENCE_COLORS = [
  '#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6',
  '#EC4899', '#06B6D4', '#F97316', '#6366F1', '#14B8A6',
];

function getPresenceColor(email: string | undefined): string {
  if (!email) return '#3B82F6';
  let hash = 0;
  for (let i = 0; i < email.length; i++) {
    hash = ((hash << 5) - hash) + email.charCodeAt(i);
    hash |= 0;
  }
  return PRESENCE_COLORS[Math.abs(hash) % PRESENCE_COLORS.length] ?? '#3B82F6';
}

function timeAgo(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ============================================
// MAIN COMPONENT
// ============================================

export default function CanvasCollaboration({ architectureId }: CanvasCollaborationProps) {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [comments, setComments] = useState<CanvasComment[]>([]);
  const [presenceUsers, setPresenceUsers] = useState<PresenceUser[]>([]);
  const [newComment, setNewComment] = useState('');
  const [showResolved, setShowResolved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const commentsEndRef = useRef<HTMLDivElement>(null);
  const presenceIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const commentsIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch comments
  const fetchComments = useCallback(async () => {
    if (!architectureId) return;
    try {
      const res = await fetch(`/api/canvas/comments?architecture_id=${encodeURIComponent(architectureId)}`);
      if (res.ok) {
        const data = await res.json();
        setComments(data.comments || []);
      }
    } catch (e) {
      console.warn('Failed to fetch canvas comments:', e);
    }
  }, [architectureId]);

  // Fetch presence
  const fetchPresence = useCallback(async () => {
    if (!architectureId) return;
    try {
      const res = await fetch(`/api/canvas/presence?architecture_id=${encodeURIComponent(architectureId)}`);
      if (res.ok) {
        const data = await res.json();
        setPresenceUsers((data.users || []).filter((u: PresenceUser) => u.user_email !== user?.email));
      }
    } catch (e) {
      // Silently fail - presence is non-critical
    }
  }, [architectureId, user?.email]);

  // Send presence heartbeat
  const sendPresenceHeartbeat = useCallback(async () => {
    if (!architectureId || !user?.email) return;
    try {
      await fetch('/api/canvas/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          architecture_id: architectureId,
          user_email: user.email,
          user_name: user.name || user.email.split('@')[0],
          color: getPresenceColor(user.email),
        }),
      });
    } catch {
      // Silently fail
    }
  }, [architectureId, user?.email, user?.name]);

  // Remove presence on unmount
  const removePresence = useCallback(async () => {
    if (!architectureId || !user?.email) return;
    try {
      await fetch(`/api/canvas/presence?architecture_id=${encodeURIComponent(architectureId)}&user_email=${encodeURIComponent(user.email)}`, {
        method: 'DELETE',
      });
    } catch {
      // Silently fail
    }
  }, [architectureId, user?.email]);

  // Setup polling intervals
  useEffect(() => {
    if (!architectureId) return;

    // Initial fetch
    fetchComments();
    fetchPresence();
    sendPresenceHeartbeat();

    // Poll comments every 10s
    commentsIntervalRef.current = setInterval(fetchComments, 10000);
    // Poll presence every 8s and send heartbeat every 15s
    presenceIntervalRef.current = setInterval(() => {
      fetchPresence();
      sendPresenceHeartbeat();
    }, 8000);

    return () => {
      if (commentsIntervalRef.current) clearInterval(commentsIntervalRef.current);
      if (presenceIntervalRef.current) clearInterval(presenceIntervalRef.current);
      removePresence();
    };
  }, [architectureId, fetchComments, fetchPresence, sendPresenceHeartbeat, removePresence]);

  // Scroll to bottom when new comments arrive
  useEffect(() => {
    if (isOpen && commentsEndRef.current) {
      commentsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [comments.length, isOpen]);

  // Submit comment
  const handleSubmitComment = async () => {
    if (!newComment.trim() || !architectureId || !user?.email || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/canvas/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          architecture_id: architectureId,
          user_email: user.email,
          user_name: user.name || user.email.split('@')[0],
          content: newComment.trim(),
          x: 0,
          y: 0,
        }),
      });
      if (res.ok) {
        setNewComment('');
        await fetchComments();
      }
    } catch (e) {
      console.warn('Failed to submit comment:', e);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resolve comment
  const handleResolveComment = async (commentId: number) => {
    if (!user?.email) return;
    try {
      await fetch('/api/canvas/comments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: commentId, resolved: true, resolved_by: user.email }),
      });
      await fetchComments();
    } catch (e) {
      console.warn('Failed to resolve comment:', e);
    }
  };

  // Delete comment
  const handleDeleteComment = async (commentId: number) => {
    try {
      await fetch(`/api/canvas/comments?id=${commentId}`, { method: 'DELETE' });
      await fetchComments();
    } catch (e) {
      console.warn('Failed to delete comment:', e);
    }
  };

  const activeComments = comments.filter(c => !c.resolved);
  const resolvedComments = comments.filter(c => c.resolved);
  const displayComments = showResolved ? comments : activeComments;

  if (!architectureId) return null;

  return (
    <>
      {/* ── Top-right compact collaboration bar ── */}
      <div className="fixed top-4 right-4 z-50 flex items-center gap-2">
        {/* Presence avatars */}
        {presenceUsers.length > 0 && (
          <div className="flex items-center gap-1.5 bg-white/90 backdrop-blur-sm border border-slate-200 rounded-xl px-3 py-1.5 shadow-lg">
            <div className="flex -space-x-1.5">
              {presenceUsers.slice(0, 4).map((pu) => (
                <div
                  key={pu.user_email}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[9px] font-bold border-2 border-white shadow-sm"
                  style={{ backgroundColor: pu.color }}
                  title={`${pu.user_name || pu.user_email} is viewing`}
                >
                  {(pu.user_name || pu.user_email || '?')[0]?.toUpperCase()}
                </div>
              ))}
            </div>
            {presenceUsers.length > 4 && (
              <span className="text-[10px] text-slate-500 font-medium">+{presenceUsers.length - 4}</span>
            )}
            <div className="flex items-center gap-1 text-[11px] text-green-600 font-medium">
              <Circle className="w-1.5 h-1.5 fill-green-500 text-green-500" />
              {presenceUsers.length + 1}
            </div>
          </div>
        )}

        {/* Comments toggle button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold shadow-lg transition-all duration-200 ${
            isOpen
              ? 'bg-gradient-to-r from-slate-600 to-slate-500 text-white'
              : 'border border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <MessageCircle className="w-4 h-4" />
          <span className="text-xs">Comments</span>
          {activeComments.length > 0 && (
            <span className={`min-w-[18px] h-[18px] flex items-center justify-center rounded-full text-[10px] font-bold ${
              isOpen ? 'bg-white/20 text-white' : 'bg-red-500 text-white'
            }`}>
              {activeComments.length}
            </span>
          )}
        </button>
      </div>

      {/* ── Right-side comments panel (sidebar style) ── */}
      {isOpen && (
        <div className="fixed top-16 bottom-4 right-4 z-40 w-80 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl">
          {/* Header - slate theme matching other sidebars */}
          <div className="border-b border-slate-200 bg-gradient-to-r from-slate-600 to-slate-500 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-white" />
                <h3 className="text-sm font-bold text-white">Comments</h3>
                <span className="text-[11px] bg-white/20 text-white px-1.5 py-0.5 rounded-full font-medium">
                  {activeComments.length}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {presenceUsers.length > 0 && (
                  <div className="flex items-center gap-1 text-[11px] text-green-300 mr-1">
                    <Users className="w-3 h-3" />
                    <span>{presenceUsers.length + 1} online</span>
                  </div>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="rounded-xl p-2 text-white transition-colors hover:bg-white/20"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Resolved toggle */}
          {resolvedComments.length > 0 && (
            <button
              onClick={() => setShowResolved(!showResolved)}
              className="px-4 py-2 text-xs text-slate-500 hover:bg-slate-50 flex items-center gap-1 border-b border-slate-100"
            >
              {showResolved ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              {showResolved ? 'Hide' : 'Show'} {resolvedComments.length} resolved
            </button>
          )}

          {/* Comments list */}
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-3">
            {displayComments.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <MessageCircle className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm font-medium">No comments yet</p>
                <p className="text-xs mt-1 text-slate-300">Start a conversation about this design</p>
              </div>
            ) : (
              displayComments.map((comment) => (
                <div
                  key={comment.id}
                  className={`group relative rounded-xl p-3 transition-colors ${
                    comment.resolved
                      ? 'bg-slate-50 opacity-60'
                      : 'bg-white border border-slate-100 hover:border-slate-200 shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0 mt-0.5"
                      style={{ backgroundColor: getPresenceColor(comment.user_email) }}
                    >
                      {(comment.user_name || comment.user_email || '?')[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700 truncate">
                          {comment.user_name || comment.user_email.split('@')[0]}
                        </span>
                        <span className="text-[10px] text-slate-400">{timeAgo(comment.created_at)}</span>
                      </div>
                      <p className={`text-sm mt-1 leading-relaxed ${comment.resolved ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                        {comment.content}
                      </p>
                      {comment.resolved && comment.resolved_by && (
                        <p className="text-[10px] text-green-600 mt-1 flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" />
                          Resolved by {comment.resolved_by.split('@')[0]}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  {!comment.resolved && (
                    <div className="absolute top-2 right-2 hidden group-hover:flex items-center gap-1">
                      <button
                        onClick={() => handleResolveComment(comment.id)}
                        className="p-1 hover:bg-green-50 rounded text-green-600 transition-colors"
                        title="Resolve"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                      </button>
                      {comment.user_email === user?.email && (
                        <button
                          onClick={() => handleDeleteComment(comment.id)}
                          className="p-1 hover:bg-red-50 rounded text-red-500 transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={commentsEndRef} />
          </div>

          {/* Input */}
          <div className="px-3 py-3 border-t border-slate-100 bg-slate-50/80">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSubmitComment()}
                placeholder="Add a comment..."
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400 focus:border-transparent bg-white"
                disabled={isSubmitting}
              />
              <button
                onClick={handleSubmitComment}
                disabled={!newComment.trim() || isSubmitting}
                className={`p-2 rounded-lg transition-colors ${
                  newComment.trim() && !isSubmitting
                    ? 'bg-slate-600 text-white hover:bg-slate-700'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
