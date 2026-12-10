import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  text: () => string;
  label: string;
  className?: string;
}

/** Copies text to the clipboard and confirms for two seconds; falls back to a prompt where the clipboard is blocked. */
export const CopyButton: React.FC<CopyButtonProps> = ({ text, label, className = '' }) => {
  const [state, setState] = useState<'idle' | 'copied'>('idle');
  const copy = async () => {
    const value = text();
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      window.prompt('Copy this text:', value);
    }
    setState('copied');
    window.setTimeout(() => setState('idle'), 2000);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`whitespace-nowrap inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-brand-700 px-2 py-1 rounded-md hover:bg-slate-100 transition-colors ${className}`}
    >
      {state === 'copied' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
      <span aria-live="polite">{state === 'copied' ? 'Copied' : label}</span>
    </button>
  );
};
