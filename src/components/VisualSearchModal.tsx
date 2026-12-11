import { useState } from 'react';
import { Camera, Search, Sparkles, Upload, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { ProductCard } from './ProductCard.tsx';
import type { Product } from '../types/store.ts';

const QUICK_MOODS = [
  'Tailored charcoal blazer for office meetings',
  'Minimalist ivory cashmere sweater and wide-leg trousers',
  'Deep oxblood evening dress with ankle boots',
  'Relaxed weekend denim and structured overshirt',
];

export function VisualSearchModal({ onClose }: { onClose: () => void }) {
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [matches, setMatches] = useState<Product[] | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Please choose an image smaller than 4 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => setImageDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const runSearch = async (customDesc?: string, customImg?: string | null) => {
    const desc = customDesc !== undefined ? customDesc : description;
    const img = customImg !== undefined ? customImg : imageDataUrl;
    if (!img && !desc.trim()) {
      setError('Upload a reference photo or describe the look you want to match.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.visualSearch({
        imageDataUrl: img || undefined,
        description: desc.trim() || undefined,
      });
      setNote(res.result.detectedStyleNote);
      setMatches(res.result.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze style reference.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[#171717]/55 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white border border-[#E9DDCD] rounded-xl shadow-2xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E9DDCD]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
              <Camera className="w-3.5 h-3.5" />
              <span>Visual Style Search</span>
            </div>
            <h2 className="mt-1 font-serif text-3xl font-semibold text-[#171717]">
              Match Any Look to Live Inventory
            </h2>
            <p className="text-xs text-[#777777] mt-1">
              Upload an inspiration photo or enter a garment description to find matching in-stock items.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close visual search"
            onClick={onClose}
            className="p-2 text-[#777777] hover:text-[#171717] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-5">
            <label className="flex flex-col items-center justify-center border border-dashed border-[#9C765A]/60 rounded-lg bg-[#FAF7F2] hover:bg-[#E9DDCD]/40 p-5 text-center cursor-pointer transition-colors min-h-[180px]">
              {imageDataUrl ? (
                <img
                  src={imageDataUrl}
                  alt="Uploaded inspiration look"
                  className="max-h-44 object-contain border border-[#E9DDCD] bg-white rounded"
                />
              ) : (
                <>
                  <Upload className="w-6 h-6 text-[#9C765A]" />
                  <span className="mt-2 text-xs font-semibold text-[#171717]">
                    Upload Outfit or Garment Photo
                  </span>
                  <span className="mt-1 text-[11px] text-[#777777]">
                    PNG, JPEG, or WebP up to 4 MB
                  </span>
                </>
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFile}
                className="hidden"
              />
            </label>
            {imageDataUrl && (
              <button
                type="button"
                onClick={() => setImageDataUrl(null)}
                className="mt-2 text-xs text-[#777777] hover:text-[#9C765A] underline cursor-pointer"
              >
                Clear uploaded photo
              </button>
            )}
          </div>

          <div className="md:col-span-7 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#171717] mb-1.5">
                Describe Silhouette, Tone, or Occasion
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. structured dark coat with tailored trousers"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runSearch()}
                  className="px-5 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {loading ? 'Matching...' : 'Find Matches'}
                </button>
              </div>
            </div>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#777777] mb-2">
                Quick Look Prompts
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_MOODS.map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => {
                      setDescription(mood);
                      runSearch(mood);
                    }}
                    className="px-3 py-1.5 text-xs border border-[#E9DDCD] rounded-md bg-[#FAF7F2] hover:border-[#9C765A] text-[#333333] text-left cursor-pointer"
                  >
                    {mood}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-5 p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-900">
            {error}
          </div>
        )}

        {matches && (
          <div className="mt-8 pt-6 border-t border-[#E9DDCD]">
            {note && (
              <div className="mb-5 p-4 bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg flex items-start gap-2.5 text-sm text-[#333333]">
                <Sparkles className="w-4 h-4 text-[#9C765A] shrink-0 mt-0.5" />
                <span>{note}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {matches.map((p) => (
                <div key={p.id} onClick={onClose}>
                  <ProductCard product={p} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
