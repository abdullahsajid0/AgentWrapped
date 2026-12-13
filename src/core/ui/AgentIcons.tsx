import type { AgentId } from '../models/domain';

interface AgentIconProps {
  agent: AgentId;
  className?: string;
}

export const AGENT_BRAND_COLOR: Record<AgentId, string> = {
  'claude-code': '#D97757',
  codex: '#10A37F',
  antigravity: '#2563EB',
  cursor: '#171614',
  'gemini-cli': '#4285F4',
  windsurf: '#0D9488',
  opencode: '#D97706',
  aider: '#16A34A',
  custom: '#64748B',
};

/**
 * Crisp geometric brand marks for every supported AI coding agent and IDE.
 */
export function AgentIcon({ agent, className = 'h-4 w-4' }: AgentIconProps) {
  switch (agent) {
    case 'claude-code':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" />
        </svg>
      );

    case 'codex':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.5L20.2 7.25v9.5L12 21.5l-8.2-4.75v-9.5L12 2.5z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 9.5l3 2.5-3 2.5M13 14.5h3"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'antigravity':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L4.5 19.5l7.5-3.4 7.5 3.4L12 3z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="11.5" r="1.8" fill="currentColor" />
        </svg>
      );

    case 'cursor':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.5L20 7.2v9.6L12 21.5 4 16.8V7.2L12 2.5z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M12 12l8-4.8M12 12L4 7.2M12 12v9.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'gemini-cli':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.5c.6 5.2 4.3 8.9 9.5 9.5-5.2.6-8.9 4.3-9.5 9.5-.6-5.2-4.3-8.9-9.5-9.5 5.2-.6 8.9-4.3 9.5-9.5z"
            fill="currentColor"
          />
        </svg>
      );

    case 'windsurf':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3.5 10.5c2.8-3.8 5.6-3.8 8.5 0s5.7 3.8 8.5 0M3.5 16c2.8-3.8 5.6-3.8 8.5 0s5.7 3.8 8.5 0"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'aider':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 17l5-10 5 10M6.2 13h5.6M16 9l4 4-4 4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'opencode':
    case 'custom':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.5 6.5L3.5 12l5 5.5M15.5 6.5l5 5.5-5 5.5M13.5 5.5l-3 13"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
