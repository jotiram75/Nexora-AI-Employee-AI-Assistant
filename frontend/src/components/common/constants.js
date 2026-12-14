export const APP_NAME = 'Nexora AI';
export const APP_TAGLINE = 'One assistant for your work tools and your learning';
export const POINTS_PER_LEVEL = 100;

export const SLASH_COMMANDS = [
  { cmd: '/mail', desc: 'Search, read, or send Gmail messages' },
  { cmd: '/cal', desc: 'Check schedule, free slots, or create a meeting' },
  { cmd: '/drive', desc: 'Search or share Google Drive files' },
  { cmd: '/jira', desc: 'Search or create Jira tickets' },
  { cmd: '/slack', desc: 'Search or post to Slack channels' },
  { cmd: '/notion', desc: 'Search or create Notion pages' },
  { cmd: '/github', desc: 'List PRs or create GitHub issues' },
];

export const GOOGLE_MEET_HELP_QUESTIONS = [
  'How do I prepare an agenda for my next meeting?',
  'Summarize key action items from my upcoming meetings.',
  'How do I test my microphone and camera before joining Google Meet?',
  'How do I share my screen or record a Google Meet session?',
];

export const GOOGLE_CALENDAR_HELP_QUESTIONS = [
  'What is on my calendar for the rest of this week?',
  'Find a 30-minute free slot tomorrow afternoon.',
  'How do I reschedule a meeting and notify attendees?',
  'How do I add a Google Meet link to an existing event?',
];
