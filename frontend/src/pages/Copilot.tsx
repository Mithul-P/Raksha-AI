import React, { useState, useRef, useEffect } from 'react';
import { ShieldAlert, Send, Bot, User, Loader2 } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useCase } from '../contexts/CaseContext';
import { askCopilot } from '../lib/api';

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  engine?: string;
}

export default function Copilot() {
  const { selectedCaseId, selectedCase } = useCase();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'I am the Investigation Copilot. Ask me about this case\'s people, review queue, or cross-case connections — I answer only from this case\'s real graph data.'
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || !selectedCaseId) return;

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const data = await askCopilot(selectedCaseId, userMsg.content);
      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.answer,
        engine: data.engine,
      };
      setMessages(prev => [...prev, assistantMsg]);
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { id: Date.now().toString(), role: 'assistant', content: 'An error occurred while connecting to the Copilot.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto bg-base-bg border border-base-border rounded-lg overflow-hidden relative">
      <div className="px-6 py-4 border-b border-base-border flex items-center space-x-3 bg-base-card">
        <div className="p-2 bg-base-critical/20 text-base-critical rounded-sm border border-base-critical/50">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-base-muted">Investigation Copilot</h2>
          <p className="text-sm text-base-muted">{selectedCase ? `Scoped to ${selectedCase.case_id}` : 'Select a case to begin'}</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-base-sidebar" ref={scrollRef}>
        {messages.map((msg) => (
          <div key={msg.id} className={cn("flex space-x-4 max-w-[85%]", msg.role === 'user' ? "ml-auto" : "")}>
            {msg.role === 'assistant' && (
              <div className="w-8 h-8 rounded-sm bg-base-card border border-base-border flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-base-muted" />
              </div>
            )}
            <div className={cn("flex flex-col space-y-2", msg.role === 'user' ? "items-end" : "items-start")}>
              <div className={cn("px-4 py-3 text-xs leading-relaxed ", 
                msg.role === 'user' 
                  ? "bg-base-elevated text-base-text rounded-sm rounded-tr-none border border-base-border" 
                  : "bg-base-card text-base-text border border-base-border rounded-sm rounded-tl-none"
              )}>
                {msg.content}
              </div>
              
              {/* Metadata for assistant messages */}
              {msg.role === 'assistant' && msg.engine && (
                <div className="flex flex-wrap gap-2 mt-1">
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-sm bg-base-card border border-base-border text-base-muted">
                    engine: {msg.engine}
                  </span>
                </div>
              )}
            </div>
            {msg.role === 'user' && (
              <div className="w-8 h-8 rounded-sm bg-base-card border border-base-border flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-base-muted" />
              </div>
            )}
          </div>
        ))}
        {isLoading && (
          <div className="flex space-x-4 max-w-[85%]">
            <div className="w-8 h-8 rounded-sm bg-base-card border border-base-border flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-base-muted" />
            </div>
            <div className="px-4 py-3 bg-base-card border border-base-border rounded-sm rounded-tl-none flex items-center space-x-2">
              <Loader2 className="w-4 h-4 text-base-muted animate-spin" />
              <span className="text-sm font-semibold text-base-muted">Analyzing evidence...</span>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 bg-base-card border-t border-base-border">
        <div className="relative flex items-center">
          <input 
            type="text" 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            disabled={!selectedCaseId}
            placeholder={selectedCaseId ? "QUERY THIS CASE'S GRAPH..." : "SELECT A CASE FIRST..."}
            className="w-full bg-base-card border border-base-border text-sm font-semibold text-base-text rounded-sm pl-4 pr-12 py-3 focus:outline-none focus:border-base-critical transition-all placeholder:text-base-muted disabled:opacity-50"
          />
          <button 
            onClick={handleSend}
            disabled={!input.trim() || isLoading || !selectedCaseId}
            className="absolute right-2 p-2 bg-base-elevated hover:bg-base-elevated disabled:bg-base-sidebar disabled:text-base-text/20 text-base-text rounded-sm transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-2 text-center">
          <span className="text-xs text-base-muted text-base-muted">AI-generated analytical assistance — requires investigator validation.</span>
        </div>
      </div>
    </div>
  );
}
