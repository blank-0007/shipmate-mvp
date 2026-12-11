import React, { useState } from 'react';
import { ShieldAlert, Copy, Check, ArrowRight } from 'lucide-react';
import { copyToClipboard } from '../utils/clipboard';

export default function InactivityBanner({ inactiveMembers, room, onOpenTriage }) {
  const [copiedId, setCopiedId] = useState(null);

  if (!inactiveMembers || inactiveMembers.length === 0) {
    return null;
  }

  const handleCopyWhatsAppPing = async (member) => {
    const handle = member.github_handle;
    const hours = member.silenceFormatted;
    const hackathon = room?.hackathon_name || 'Hackathon';
    const repo = room?.github_repo_url || 'the repo';

    const message = `Hey @${handle}, checking in for *${hackathon}*. No activity registered in the last *${hours}* on ${repo}. Are you blocked or do we need to triage/cut scope before deadline?`;

    const success = await copyToClipboard(message);
    if (success) {
      setCopiedId(member.id);
      setTimeout(() => setCopiedId(null), 3000);
    }
  };

  return (
    <section
      aria-label="Private inactivity alerts"
      className="mb-8 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 p-4 sm:p-5 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-amber-200 dark:border-amber-500/20">
        <div className="flex items-center space-x-3">
          <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                Private to Team Lead
              </span>
              <span className="text-[11px] text-amber-800 dark:text-amber-300/80 bg-amber-100 dark:bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-500/20">
                No public alerts sent
              </span>
            </div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {inactiveMembers.length} teammate{inactiveMembers.length > 1 ? 's' : ''} exceeded {room?.inactivity_threshold_hours || 6}h silence threshold
            </h2>
          </div>
        </div>

        <button
          onClick={() => onOpenTriage(inactiveMembers[0])}
          className="self-stretch sm:self-auto flex items-center justify-center space-x-2 px-3.5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors shadow-sm min-h-[44px]"
        >
          <span>Open Triage Advisor</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-2 divide-y divide-amber-200/70 dark:divide-amber-500/20">
        {inactiveMembers.map((member) => (
          <div
            key={member.id}
            className="flex flex-col sm:flex-row sm:items-center justify-between py-3 first:pt-2 last:pb-0 text-xs gap-3"
          >
            <div className="flex items-center space-x-2.5 min-w-0">
              <img
                src={`https://github.com/${member.github_handle}.png`}
                alt={member.github_handle}
                className="w-8 h-8 rounded-full border border-amber-300 dark:border-amber-500/40 bg-slate-100 dark:bg-slate-800 flex-shrink-0"
                onError={(e) => {
                  e.target.src = 'https://github.com/ghost.png';
                }}
              />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-slate-200 truncate">@{member.github_handle}</div>
                <div className="text-amber-700 dark:text-amber-400 font-mono tabular-nums text-[11px]">
                  {member.silenceFormatted} silent
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2 flex-shrink-0">
              <button
                onClick={() => handleCopyWhatsAppPing(member)}
                className={`flex items-center space-x-1 px-3 py-2 rounded-md font-medium text-xs transition-colors min-h-[44px] ${
                  copiedId === member.id
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30'
                    : 'bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                }`}
                title="Copy WhatsApp alert message to clipboard"
              >
                {copiedId === member.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>WhatsApp Ping</span>
                  </>
                )}
              </button>

              <button
                onClick={() => onOpenTriage(member)}
                className="px-3 py-2 rounded-md bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 font-medium text-xs transition-colors min-h-[44px]"
              >
                Triage
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
