"use client";
// Enterprise Voice Chat - Talk to Diana AI
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/app/context/AuthContext";
import { 
  Mic, MicOff, Phone, PhoneOff, Volume2, VolumeX, Bot, Sparkles, 
  MessageSquare, Clock, Crown, Waveform
} from "lucide-react";

export default function EnterpriseVoiceChatPage() {
  const { user } = useAuth();
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [dianaResponse, setDianaResponse] = useState("");
  const [callDuration, setCallDuration] = useState(0);
  const [conversationHistory, setConversationHistory] = useState<{role: string, content: string}[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Simulated call timer
  useEffect(() => {
    if (isConnected) {
      timerRef.current = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setCallDuration(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isConnected]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleConnect = () => {
    setIsConnected(true);
    setDianaResponse("Hello! I'm Diana, your AI presales assistant. How can I help you today?");
    setConversationHistory([{ role: 'diana', content: "Hello! I'm Diana, your AI presales assistant. How can I help you today?" }]);
  };

  const handleDisconnect = () => {
    setIsConnected(false);
    setIsListening(false);
    setIsSpeaking(false);
    setTranscript("");
    setDianaResponse("");
  };

  const handleMicToggle = () => {
    if (!isConnected) return;
    setIsListening(!isListening);
    
    if (!isListening) {
      // Simulate voice recognition
      setTimeout(() => {
        const sampleQuestions = [
          "What's the best approach for a cloud migration project?",
          "Can you help me prepare for a client meeting tomorrow?",
          "What are the key considerations for hybrid cloud architecture?",
          "How should I price this infrastructure proposal?",
        ];
        const randomQuestion = sampleQuestions[Math.floor(Math.random() * sampleQuestions.length)];
        setTranscript(randomQuestion);
        setConversationHistory(prev => [...prev, { role: 'user', content: randomQuestion }]);
        
        // Simulate Diana's response
        setTimeout(() => {
          setIsListening(false);
          setIsSpeaking(true);
          const responses = [
            "Great question! For cloud migration, I recommend starting with a thorough assessment of your current infrastructure. Would you like me to outline the key phases?",
            "I'd be happy to help you prepare! Let's go through the client's requirements and create talking points. What industry is the client in?",
            "Hybrid cloud architecture requires careful consideration of data residency, latency, and security. Shall I walk you through the decision framework?",
            "For infrastructure pricing, we should consider compute, storage, networking, and managed services. Let me help you build a comprehensive estimate.",
          ];
          const response = responses[Math.floor(Math.random() * responses.length)];
          setDianaResponse(response);
          setConversationHistory(prev => [...prev, { role: 'diana', content: response }]);
          
          setTimeout(() => setIsSpeaking(false), 3000);
        }, 2000);
      }, 3000);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl flex items-center justify-center">
            <Mic className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              Voice Chat with Diana
              <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Crown className="w-3 h-3" /> Enterprise
              </span>
            </h1>
            <p className="text-slate-600">Talk directly to Diana AI for real-time assistance</p>
          </div>
        </div>
      </div>

      {/* Main Voice Interface */}
      <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Call Status Bar */}
        <div className={`px-6 py-4 flex items-center justify-between ${isConnected ? 'bg-gradient-to-r from-green-500 to-emerald-600' : 'bg-gradient-to-r from-purple-600 to-indigo-700'} text-white`}>
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-white animate-pulse' : 'bg-white/50'}`} />
            <span className="font-medium">{isConnected ? 'Connected to Diana' : 'Ready to Connect'}</span>
          </div>
          {isConnected && (
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span className="font-mono">{formatDuration(callDuration)}</span>
            </div>
          )}
        </div>

        {/* Diana Avatar & Status */}
        <div className="p-12 flex flex-col items-center">
          <motion.div
            animate={isSpeaking ? { scale: [1, 1.1, 1] } : isListening ? { scale: [1, 0.95, 1] } : {}}
            transition={{ repeat: Infinity, duration: 1.5 }}
            className={`w-32 h-32 rounded-full flex items-center justify-center mb-6 ${
              isSpeaking ? 'bg-gradient-to-br from-purple-500 to-indigo-600 shadow-lg shadow-purple-300' :
              isListening ? 'bg-gradient-to-br from-green-500 to-emerald-600 shadow-lg shadow-green-300' :
              isConnected ? 'bg-gradient-to-br from-purple-400 to-indigo-500' :
              'bg-gradient-to-br from-slate-300 to-slate-400'
            }`}
          >
            <Bot className="w-16 h-16 text-white" />
          </motion.div>

          {/* Status Text */}
          <div className="text-center mb-8">
            {!isConnected ? (
              <p className="text-slate-500">Click the call button to start talking with Diana</p>
            ) : isSpeaking ? (
              <div className="flex items-center gap-2 text-purple-600">
                <Volume2 className="w-5 h-5 animate-pulse" />
                <span className="font-medium">Diana is speaking...</span>
              </div>
            ) : isListening ? (
              <div className="flex items-center gap-2 text-green-600">
                <Mic className="w-5 h-5 animate-pulse" />
                <span className="font-medium">Listening...</span>
              </div>
            ) : (
              <p className="text-slate-500">Tap the microphone to speak</p>
            )}
          </div>

          {/* Transcript Display */}
          <AnimatePresence>
            {(transcript || dianaResponse) && isConnected && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="w-full max-w-lg space-y-4 mb-8"
              >
                {transcript && (
                  <div className="bg-slate-100 rounded-2xl p-4">
                    <p className="text-xs text-slate-500 mb-1">You said:</p>
                    <p className="text-slate-700">{transcript}</p>
                  </div>
                )}
                {dianaResponse && (
                  <div className="bg-purple-50 rounded-2xl p-4 border border-purple-100">
                    <p className="text-xs text-purple-500 mb-1 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Diana:
                    </p>
                    <p className="text-slate-700">{dianaResponse}</p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Control Buttons */}
          <div className="flex items-center gap-6">
            {/* Mute Button */}
            <button
              onClick={() => setIsMuted(!isMuted)}
              disabled={!isConnected}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                !isConnected ? 'bg-slate-100 text-slate-300 cursor-not-allowed' :
                isMuted ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {isMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
            </button>

            {/* Main Call/Mic Button */}
            {!isConnected ? (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleConnect}
                className="w-20 h-20 bg-gradient-to-br from-green-500 to-emerald-600 rounded-full flex items-center justify-center shadow-lg shadow-green-300 hover:shadow-xl transition-shadow"
              >
                <Phone className="w-8 h-8 text-white" />
              </motion.button>
            ) : (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleMicToggle}
                className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-all ${
                  isListening 
                    ? 'bg-gradient-to-br from-green-500 to-emerald-600 shadow-green-300' 
                    : 'bg-gradient-to-br from-purple-500 to-indigo-600 shadow-purple-300'
                }`}
              >
                {isListening ? <MicOff className="w-8 h-8 text-white" /> : <Mic className="w-8 h-8 text-white" />}
              </motion.button>
            )}

            {/* End Call Button */}
            <button
              onClick={handleDisconnect}
              disabled={!isConnected}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                !isConnected ? 'bg-slate-100 text-slate-300 cursor-not-allowed' :
                'bg-red-500 text-white hover:bg-red-600 shadow-lg shadow-red-200'
              }`}
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Conversation History */}
        {conversationHistory.length > 0 && (
          <div className="border-t border-slate-200 p-6">
            <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
              <MessageSquare className="w-4 h-4" /> Conversation History
            </h3>
            <div className="space-y-3 max-h-48 overflow-y-auto">
              {conversationHistory.map((msg, index) => (
                <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${
                    msg.role === 'user' ? 'bg-slate-100 text-slate-700' : 'bg-purple-100 text-purple-800'
                  }`}>
                    <p className="text-sm">{msg.content}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Features Info */}
      <div className="mt-8 grid md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center mb-3">
            <Mic className="w-5 h-5 text-purple-600" />
          </div>
          <h4 className="font-semibold text-slate-900 mb-1">Natural Conversation</h4>
          <p className="text-sm text-slate-600">Speak naturally and Diana will understand your context</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center mb-3">
            <Sparkles className="w-5 h-5 text-purple-600" />
          </div>
          <h4 className="font-semibold text-slate-900 mb-1">Real-time Insights</h4>
          <p className="text-sm text-slate-600">Get instant answers and recommendations</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center mb-3">
            <MessageSquare className="w-5 h-5 text-purple-600" />
          </div>
          <h4 className="font-semibold text-slate-900 mb-1">Full Transcript</h4>
          <p className="text-sm text-slate-600">All conversations are saved for reference</p>
        </div>
      </div>
    </div>
  );
}
