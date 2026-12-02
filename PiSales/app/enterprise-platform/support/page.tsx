"use client";
// Enterprise Priority Support
import { useState } from "react";
import { motion } from "framer-motion";
import { 
  Headphones, MessageSquare, Phone, Video, Clock, CheckCircle, 
  Send, Crown, Calendar, User, Sparkles
} from "lucide-react";

interface SupportTicket {
  id: string;
  subject: string;
  status: 'open' | 'in-progress' | 'resolved';
  priority: 'high' | 'medium' | 'low';
  createdAt: string;
}

const SAMPLE_TICKETS: SupportTicket[] = [
  { id: '1', subject: 'Help with cloud architecture design', status: 'resolved', priority: 'medium', createdAt: '2024-01-15' },
  { id: '2', subject: 'Integration with existing infrastructure', status: 'in-progress', priority: 'high', createdAt: '2024-01-18' },
];

export default function EnterpriseSupportPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>(SAMPLE_TICKETS);
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketMessage, setNewTicketMessage] = useState('');

  const handleSubmitTicket = () => {
    if (!newTicketSubject) return;
    const newTicket: SupportTicket = {
      id: Date.now().toString(),
      subject: newTicketSubject,
      status: 'open',
      priority: 'medium',
      createdAt: new Date().toISOString().split('T')[0]
    };
    setTickets([newTicket, ...tickets]);
    setNewTicketSubject('');
    setNewTicketMessage('');
    setShowNewTicket(false);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-blue-100 text-blue-700';
      case 'in-progress': return 'bg-amber-100 text-amber-700';
      case 'resolved': return 'bg-green-100 text-green-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Headphones className="w-7 h-7 text-purple-600" />
          Priority Support
          <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full flex items-center gap-1">
            <Crown className="w-3 h-3" /> 24/7 Available
          </span>
        </h1>
        <p className="text-slate-600 mt-1">Get dedicated support from our solution architects</p>
      </div>

      {/* Quick Actions */}
      <div className="grid md:grid-cols-3 gap-4 mb-8">
        <motion.button
          whileHover={{ scale: 1.02 }}
          className="bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl p-6 text-white text-left"
        >
          <Video className="w-8 h-8 mb-3" />
          <h3 className="font-semibold text-lg">Schedule Video Call</h3>
          <p className="text-purple-200 text-sm mt-1">Meet with a solution architect</p>
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.02 }}
          className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl p-6 text-white text-left"
        >
          <Phone className="w-8 h-8 mb-3" />
          <h3 className="font-semibold text-lg">Call Support</h3>
          <p className="text-green-200 text-sm mt-1">+1 (800) 123-4567</p>
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.02 }}
          onClick={() => setShowNewTicket(true)}
          className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl p-6 text-white text-left"
        >
          <MessageSquare className="w-8 h-8 mb-3" />
          <h3 className="font-semibold text-lg">Open Ticket</h3>
          <p className="text-amber-200 text-sm mt-1">Get help via messaging</p>
        </motion.button>
      </div>

      {/* Your Dedicated Team */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 mb-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-purple-600" /> Your Dedicated Team
        </h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="flex items-center gap-4 p-4 bg-purple-50 rounded-xl">
            <div className="w-14 h-14 bg-gradient-to-br from-purple-400 to-indigo-500 rounded-full flex items-center justify-center text-white text-xl font-bold">
              SA
            </div>
            <div>
              <p className="font-semibold text-slate-900">Sarah Anderson</p>
              <p className="text-sm text-slate-600">Lead Solution Architect</p>
              <p className="text-xs text-purple-600 mt-1">Available for meetings</p>
            </div>
          </div>
          <div className="flex items-center gap-4 p-4 bg-purple-50 rounded-xl">
            <div className="w-14 h-14 bg-gradient-to-br from-purple-400 to-indigo-500 rounded-full flex items-center justify-center text-white text-xl font-bold">
              MJ
            </div>
            <div>
              <p className="font-semibold text-slate-900">Michael Johnson</p>
              <p className="text-sm text-slate-600">Technical Account Manager</p>
              <p className="text-xs text-purple-600 mt-1">Your primary contact</p>
            </div>
          </div>
        </div>
      </div>

      {/* Support Tickets */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Support Tickets</h2>
          <button
            onClick={() => setShowNewTicket(true)}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700"
          >
            New Ticket
          </button>
        </div>

        {tickets.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {tickets.map((ticket) => (
              <div key={ticket.id} className="p-4 hover:bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className={`w-2 h-2 rounded-full ${ticket.priority === 'high' ? 'bg-red-500' : ticket.priority === 'medium' ? 'bg-amber-500' : 'bg-green-500'}`} />
                  <div>
                    <p className="font-medium text-slate-900">{ticket.subject}</p>
                    <p className="text-sm text-slate-500 flex items-center gap-2">
                      <Clock className="w-3 h-3" /> {ticket.createdAt}
                    </p>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(ticket.status)}`}>
                  {ticket.status === 'in-progress' ? 'In Progress' : ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-slate-500">
            <CheckCircle className="w-12 h-12 mx-auto mb-3 text-green-500" />
            <p>No open tickets. Need help? Create a new ticket.</p>
          </div>
        )}
      </div>

      {/* New Ticket Modal */}
      {showNewTicket && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-xl p-6 w-full max-w-lg mx-4"
          >
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-purple-600" /> New Support Ticket
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  value={newTicketSubject}
                  onChange={(e) => setNewTicketSubject(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="Brief description of your issue"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Message</label>
                <textarea
                  value={newTicketMessage}
                  onChange={(e) => setNewTicketMessage(e.target.value)}
                  rows={4}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                  placeholder="Describe your issue in detail..."
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={() => setShowNewTicket(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">
                  Cancel
                </button>
                <button onClick={handleSubmitTicket} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 flex items-center gap-2">
                  <Send className="w-4 h-4" /> Submit Ticket
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
