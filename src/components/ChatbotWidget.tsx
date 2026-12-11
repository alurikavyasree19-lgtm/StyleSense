import { useRef, useState } from 'react';
import { MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../types/store.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  products?: Product[];
}

const QUICK_PROMPTS = [
  'Suggest an office outfit',
  'What should I wear for a birthday party?',
  'Suggest a casual outfit under ₹2,000',
  'Which shoes match black trousers?',
];

export function ChatbotWidget() {
  const { navigate } = useStore();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to StyleSense. Ask me for outfit combinations by occasion, budget in ₹, color pairings, or sizing advice.',
    },
  ]);
  const listRef = useRef<HTMLDivElement | null>(null);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.chatWithStylist(trimmed, nextHistory);
      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        products: res.products,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach AI Stylist right now.',
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => {
        if (listRef.current) {
          listRef.current.scrollTop = listRef.current.scrollHeight;
        }
      }, 60);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-[#171717] text-white hover:bg-[#333333] rounded-full shadow-xl border border-[#9C765A]/45 transition-transform hover:scale-[1.02] cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#E9DDCD]" />
          <span className="text-xs font-semibold tracking-wide whitespace-nowrap">
            AI Stylist
          </span>
          <MessageCircle className="w-3.5 h-3.5 text-[#E9DDCD]" />
        </button>
      ) : (
        <div className="w-[340px] sm:w-[390px] h-[520px] max-h-[82vh] bg-white border border-[#E9DDCD] rounded-xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 bg-[#171717] text-white flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles className="w-4 h-4 text-[#E9DDCD]" />
                <span>StyleSense AI Stylist</span>
              </div>
              <p className="text-[11px] text-[#E9DDCD]/85">Live Store Catalog Styling Assistant</p>
            </div>
            <button
              type="button"
              aria-label="Close AI Stylist chat"
              onClick={() => setOpen(false)}
              className="p-1.5 text-[#E9DDCD] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div ref={listRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF7F2]/60">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] px-3.5 py-2.5 rounded-lg text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#171717] text-white'
                      : 'bg-white border border-[#E9DDCD] text-[#333333]'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.products && msg.products.length > 0 && (
                  <div className="mt-2 w-full space-y-1.5">
                    {msg.products.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(`/product/${prod.slug}`);
                        }}
                        className="w-full flex items-center gap-2.5 p-2 bg-white border border-[#E9DDCD] hover:border-[#9C765A] rounded-lg text-left transition-colors cursor-pointer"
                      >
                        <div className="w-11 h-12 shrink-0 rounded overflow-hidden bg-[#FAF7F2]">
                          <ProductVisual
                            src={prod.images[0]}
                            alt={prod.name}
                            silhouette={prod.silhouette}
                            colorHex={prod.colorHex}
                            colorName={prod.color}
                            compact
                            className="w-full h-full"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-[#171717] truncate">
                            {prod.name}
                          </div>
                          <div className="text-[11px] text-[#777777]">
                            {prod.department} · {prod.color}
                          </div>
                        </div>
                        <div className="text-xs font-mono font-semibold text-[#171717] shrink-0">
                          {formatInr(prod.effectivePrice)}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="text-xs text-[#9C765A] italic px-1">
                Curating from live store pieces...
              </div>
            )}
          </div>

          <div className="px-3 py-2 border-t border-[#E9DDCD] bg-white flex gap-1.5 overflow-x-auto">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                className="px-2.5 py-1 text-[11px] bg-[#FAF7F2] border border-[#E9DDCD] hover:border-[#9C765A] rounded-full text-[#333333] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-3 border-t border-[#E9DDCD] bg-white flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about outfits, budget, sizing..."
              className="flex-1 px-3 py-2 text-xs border border-[#E9DDCD] rounded-md focus:outline-none focus:border-[#171717]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="p-2 bg-[#171717] text-white hover:bg-[#333333] rounded-md disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
