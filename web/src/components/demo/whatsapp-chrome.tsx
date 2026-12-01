// The WhatsApp screen around the messages: header with the agent's name, and the message composer.
import type { JSX } from 'react';
import { DEMO_AGENT } from './demo-script';

export function ChatHeader({ typing }: { typing: boolean }): JSX.Element {
  return (
    <div className="bg-[#008069] px-3 pt-4 pb-2.5 text-white">
      <div className="flex items-center justify-between px-4 pb-2 text-[12px] font-semibold">
        <span>9:41</span>
        <span className="h-[10px] w-[20px] rounded-[3px] border border-white/80 p-[1.5px]">
          <span className="block h-full w-3/4 rounded-[1px] bg-white" />
        </span>
      </div>
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 fill-none stroke-white stroke-2">
          <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#dfe5e7] text-[13px] font-semibold text-[#54656f]">
          {DEMO_AGENT.initials}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[15.5px] font-medium">{DEMO_AGENT.name}</span>
          <span className="block text-[12.5px] text-white/80">{typing ? 'typing…' : 'online'}</span>
        </span>
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 fill-white">
          <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z" />
        </svg>
      </div>
    </div>
  );
}

export function Composer({ draft }: { draft: string }): JSX.Element {
  const writing = draft !== '';
  return (
    <div className="flex items-center gap-1.5 bg-[#efeae2] px-2 pt-1.5 pb-5">
      <div className="flex h-10 min-w-0 flex-1 items-center rounded-full bg-white px-4 text-[15px] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
        {writing ? (
          <span className="truncate text-[#111b21]">
            {draft}
            <span className="caret ml-px inline-block h-[17px] w-px translate-y-[3px] bg-[#00a884]" />
          </span>
        ) : (
          <span className="text-[#8696a0]">Message</span>
        )}
      </div>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#00a884]">
        {writing ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white">
            <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white">
            <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5.3-3a5.3 5.3 0 0 1-10.6 0H5a7 7 0 0 0 6 6.9V21h2v-2.1a7 7 0 0 0 6-6.9h-1.7z" />
          </svg>
        )}
      </span>
    </div>
  );
}
