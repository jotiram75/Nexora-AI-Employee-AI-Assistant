import React, { useEffect, useState } from 'react';
import { integrationsAPI } from '../../services/api';
import { Plug, CheckCircle2, XCircle, Lock, Plus, Trash2, Key, ExternalLink } from 'lucide-react';

const MCP_PRESETS = {
  whatsapp: {
    label: 'WhatsApp MCP Bridge',
    defaultName: 'whatsapp',
    placeholderUrl: 'http://localhost:8090/mcp',
    needsToken: false,
    tokenHint: 'Optional bridge secret (usually none for local QR bridge)',
    steps: [
      'Start a local WhatsApp MCP bridge (it runs an HTTP JSON-RPC server on port 8090, unlike web.whatsapp.com).',
      'Scan the WhatsApp QR code once in your WhatsApp mobile app -> Linked Devices.',
      'Enter the bridge MCP URL below and click Register MCP.',
    ],
  },
  linear: {
    label: 'Linear MCP',
    defaultName: 'linear',
    placeholderUrl: 'https://mcp.linear.app/mcp',
    needsToken: true,
    tokenHint: 'Linear Personal API Key (starts with lin_api_...)',
    steps: [
      'Open Linear -> Settings -> Security & Access -> Personal API keys.',
      'Click "Create key", name it Nexora, and copy the key (starts with lin_api_...).',
      'Paste the API key in the Token box below and click Register MCP.',
    ],
  },
  filesystem: {
    label: 'Local Files / Docs MCP',
    defaultName: 'files',
    placeholderUrl: 'http://localhost:8091/mcp',
    needsToken: false,
    tokenHint: 'Optional Bearer token if your local MCP server requires one',
    steps: [
      'Start your local Filesystem MCP server exposing HTTP JSON-RPC.',
      'Enter its URL (e.g. http://localhost:8091/mcp) and click Register MCP.',
    ],
  },
  custom: {
    label: 'Custom HTTP MCP Server',
    defaultName: '',
    placeholderUrl: 'https://mcp.example.com/rpc',
    needsToken: true,
    tokenHint: 'Bearer token (if required by your MCP server)',
    steps: [
      'Copy the HTTP JSON-RPC endpoint URL from your MCP provider.',
      'If the server requires authentication, paste its Bearer token below.',
      'Click Register MCP to automatically discover and import its tools.',
    ],
  },
};

const GOOGLE_PLAYGROUND_URL = 'https://developers.google.com/oauthplayground/';

const TOKEN_GUIDES = {
  gmail: {
    url: GOOGLE_PLAYGROUND_URL,
    urlLabel: 'Open Google OAuth 2.0 Playground',
    steps: [
      'Click "Connect" (OAuth) for 1-click sign-in, OR open Google OAuth 2.0 Playground.',
      'In Playground: select Gmail API v1 scopes -> Authorize APIs -> Exchange authorization code for tokens.',
      'Copy the Access token.',
    ],
    pasteHint: 'Starts with ya29.... (Google OAuth Access Token)',
  },
  calendar: {
    url: GOOGLE_PLAYGROUND_URL,
    urlLabel: 'Open Google OAuth 2.0 Playground',
    steps: [
      'Click "Connect" (OAuth) for 1-click sign-in, OR open Google OAuth 2.0 Playground.',
      'In Playground: select Google Calendar API v3 -> Authorize APIs -> Exchange authorization code for tokens.',
      'Copy the Access token.',
    ],
    pasteHint: 'Starts with ya29.... (Google OAuth Access Token)',
  },
  drive: {
    url: GOOGLE_PLAYGROUND_URL,
    urlLabel: 'Open Google OAuth 2.0 Playground',
    steps: [
      'Click "Connect" (OAuth) for 1-click sign-in, OR open Google OAuth 2.0 Playground.',
      'In Playground: select Drive API v3 (drive.file / drive.readonly) -> Authorize APIs -> Exchange code for tokens.',
      'Copy the Access token.',
    ],
    pasteHint: 'Starts with ya29.... (Google OAuth Access Token)',
  },
  docs: {
    url: GOOGLE_PLAYGROUND_URL,
    urlLabel: 'Open Google OAuth 2.0 Playground',
    steps: [
      'Click "Connect" (OAuth) for 1-click sign-in, OR open Google OAuth 2.0 Playground.',
      'In Playground: select Google Docs API v1 (documents) -> Authorize APIs -> Exchange code for tokens.',
      'Copy the Access token.',
    ],
    pasteHint: 'Starts with ya29.... (Google OAuth Access Token)',
  },
  sheets: {
    url: GOOGLE_PLAYGROUND_URL,
    urlLabel: 'Open Google OAuth 2.0 Playground',
    steps: [
      'Click "Connect" (OAuth) for 1-click sign-in, OR open Google OAuth 2.0 Playground.',
      'In Playground: select Google Sheets API v4 (spreadsheets) -> Authorize APIs -> Exchange code for tokens.',
      'Copy the Access token.',
    ],
    pasteHint: 'Starts with ya29.... (Google OAuth Access Token)',
  },
  tasks: {
    url: GOOGLE_PLAYGROUND_URL,
    urlLabel: 'Open Google OAuth 2.0 Playground',
    steps: [
      'Click "Connect" (OAuth) for 1-click sign-in, OR open Google OAuth 2.0 Playground.',
      'In Playground: select Google Tasks API v1 (tasks) -> Authorize APIs -> Exchange code for tokens.',
      'Copy the Access token.',
    ],
    pasteHint: 'Starts with ya29.... (Google OAuth Access Token)',
  },
  contacts: {
    url: GOOGLE_PLAYGROUND_URL,
    urlLabel: 'Open Google OAuth 2.0 Playground',
    steps: [
      'Click "Connect" (OAuth) for 1-click sign-in, OR open Google OAuth 2.0 Playground.',
      'In Playground: select People API v1 (contacts.readonly) -> Authorize APIs -> Exchange code for tokens.',
      'Copy the Access token.',
    ],
    pasteHint: 'Starts with ya29.... (Google OAuth Access Token)',
  },
  github: {
    url: 'https://github.com/settings/tokens',
    urlLabel: 'Open GitHub Tokens page',
    steps: [
      'Click Profile photo (top right) -> Settings -> Developer settings -> Personal access tokens -> Tokens (classic).',
      'Click "Generate new token (classic)", name it Nexora, and check "repo" and "read:user".',
      'Click Generate token and copy the code shown.',
    ],
    pasteHint: 'Starts with ghp_... or github_pat_...',
  },
  notion: {
    url: 'https://www.notion.so/my-integrations',
    urlLabel: 'Open Notion My Integrations',
    steps: [
      'Click "+ New integration", name it Nexora, select your workspace, and click Submit.',
      'Click "Show" next to Internal Integration Secret and copy it.',
      'In Notion, open any page you want to use -> "..." (top right) -> Connections -> add Nexora.',
    ],
    pasteHint: 'Starts with ntn_... or secret_...',
  },
  slack: {
    url: 'https://api.slack.com/apps',
    urlLabel: 'Open Slack Apps',
    steps: [
      'Click "Create New App" -> "From scratch" -> name it Nexora and pick your workspace.',
      'Open "OAuth & Permissions" -> under Bot Token Scopes add: channels:read, search:read, chat:write, im:write.',
      'Click "Install to Workspace" -> Allow -> copy the Bot User OAuth Token.',
    ],
    pasteHint: 'Starts with xoxb-...',
  },
  jira: {
    url: 'https://id.atlassian.com/manage-profile/security/api-tokens',
    urlLabel: 'Open Atlassian API Tokens',
    steps: [
      'Click "Create API token" and give it a label like Nexora.',
      'Click Create, then click Copy.',
    ],
    pasteHint: 'Usually starts with ATATT3x...',
  },
  trello: {
    url: 'https://trello.com/power-ups/admin',
    urlLabel: 'Open Trello Power-Ups Admin',
    steps: [
      'Click "New", enter a name, then open "API Key" on the left and click "Generate a new API Key".',
      'Click the "Token" link next to your API Key and scroll down to click Allow.',
      'Copy the long token shown on the confirmation page.',
    ],
    pasteHint: 'Long alphanumeric token string',
  },
  teams: {
    url: 'https://portal.azure.com/',
    urlLabel: 'Open Azure Portal',
    steps: [
      'Microsoft Teams uses OAuth rather than a personal copy-paste token.',
      'Ask your admin to set TEAMS_CLIENT_ID and TEAMS_CLIENT_SECRET in .env, then click Connect.',
    ],
    pasteHint: 'OAuth Bearer token (if testing manually)',
  },
  zoom: {
    url: 'https://marketplace.zoom.us/',
    urlLabel: 'Open Zoom App Marketplace',
    steps: [
      'Zoom uses OAuth rather than a personal copy-paste token.',
      'Ask your admin to set ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET in .env, then click Connect.',
    ],
    pasteHint: 'OAuth Bearer token (if testing manually)',
  },
};

const IntegrationsModalContent = ({ user }) => {
  const [providers, setProviders] = useState([]);
  const [mcpServers, setMcpServers] = useState([]);
  const [mcpType, setMcpType] = useState('');
  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpToken, setMcpToken] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [tokenModalProvider, setTokenModalProvider] = useState(null);
  const [tokenInput, setTokenInput] = useState('');

  const load = async () => {
    try {
      const [p, m] = await Promise.all([
        integrationsAPI.list(user.id),
        integrationsAPI.listMcp(user.id),
      ]);
      setProviders(p || []);
      setMcpServers(m || []);
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  useEffect(() => {
    load();
  }, [user.id]);

  const handleConnect = async (p) => {
    setStatusMsg('');
    if (!p.configured) {
      setTokenModalProvider(p);
      setTokenInput('');
      return;
    }
    try {
      const res = await integrationsAPI.getAuthUrl(p.key, user.id);
      if (res?.url) window.location.href = res.url;
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleTokenSubmit = async (e) => {
    e.preventDefault();
    if (!tokenModalProvider || !tokenInput.trim()) return;
    try {
      await integrationsAPI.connectWithToken(tokenModalProvider.key, user.id, tokenInput.trim());
      setStatusMsg(`Connected ${tokenModalProvider.displayName} via API token.`);
      setTokenModalProvider(null);
      setTokenInput('');
      await load();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleDisconnect = async (providerKey) => {
    try {
      await integrationsAPI.disconnect(providerKey, user.id);
      await load();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleSelectMcpType = (typeKey) => {
    setMcpType(typeKey);
    const preset = MCP_PRESETS[typeKey];
    if (preset) {
      setMcpName(preset.defaultName);
      setMcpUrl(preset.placeholderUrl);
      setMcpToken('');
    }
  };

  const handleRegisterMcp = async (e) => {
    e.preventDefault();
    if (!mcpName.trim() || !mcpUrl.trim()) return;
    try {
      const payload = {
        userId: user.id,
        name: mcpName,
        url: mcpUrl,
        ...(mcpToken.trim() ? { auth: { token: mcpToken.trim() } } : {}),
      };
      const res = await integrationsAPI.registerMcp(payload);
      if (res?.discovery?.status === 'error') {
        setStatusMsg(
          `MCP '${mcpName}' saved, but tool discovery failed (${res.discovery.error}). Note: MCP requires a JSON-RPC MCP server URL, not a regular website like web.whatsapp.com.`
        );
      } else if (res?.warning) {
        setStatusMsg(res.warning);
      } else {
        setStatusMsg(`Registered MCP server '${mcpName}' (${res?.discovery?.tools_imported || 0} tools imported).`);
      }
      setMcpName('');
      setMcpUrl('');
      setMcpToken('');
      await load();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleDeleteMcp = async (id) => {
    try {
      await integrationsAPI.deleteMcp(id);
      await load();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="p-3 bg-info-fg/15 border border-info-fg/30 rounded-xl text-xs text-info-fg">
          {statusMsg}
        </div>
      )}

      {/* Inline Token Entry Drawer with Step-by-Step Guide */}
      {tokenModalProvider && (() => {
        const guide = TOKEN_GUIDES[tokenModalProvider.key];
        return (
          <form onSubmit={handleTokenSubmit} className="p-4 bg-surface border border-link/40 rounded-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-link" />
                How to Connect {tokenModalProvider.displayName}
              </span>
              <button type="button" onClick={() => setTokenModalProvider(null)} className="text-xs text-fg-muted hover:text-fg">
                Cancel
              </button>
            </div>

            {guide ? (
              <div className="bg-raised border border-line rounded-xl p-3 space-y-2 text-xs">
                <a
                  href={guide.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-link hover:underline font-medium"
                >
                  {guide.urlLabel} <ExternalLink className="w-3 h-3" />
                </a>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-fg-muted">
                  {guide.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
                <p className="text-[11px] text-fg">
                  <span className="font-semibold">What to paste:</span>{' '}
                  <span className="text-fg-muted">{guide.pasteHint}</span>
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-fg-muted">
                Paste your personal API token for {tokenModalProvider.displayName} below (encrypted in Token Vault).
              </p>
            )}

            <div className="flex gap-2">
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder={guide ? guide.pasteHint : `Paste ${tokenModalProvider.displayName} token...`}
                className="flex-1 min-h-[40px] bg-input border border-line rounded-xl px-3 text-xs text-fg placeholder:text-fg-placeholder"
                required
              />
              <button type="submit" className="min-h-[40px] px-4 bg-primary-gradient text-white rounded-xl text-xs font-semibold">
                Save Token
              </button>
            </div>
          </form>
        );
      })()}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {providers.map((p) => {
          const connected = p.status === 'CONNECTED';
          const blocked = p.blockedByAdmin || p.status === 'BLOCKED_BY_ADMIN';
          const expired = p.status === 'EXPIRED';
          return (
            <div key={p.key} className="border border-line rounded-2xl p-4 bg-surface flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Plug className="w-4 h-4 text-link flex-shrink-0" />
                    <span className="font-semibold text-sm text-fg leading-snug">{p.displayName}</span>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 flex-shrink-0 ${
                      blocked
                        ? 'bg-danger-solid/15 text-danger-fg'
                        : connected
                        ? 'bg-success-solid/15 text-success-fg'
                        : expired
                        ? 'bg-warning-line/15 text-warning-fg'
                        : 'bg-raised text-fg-muted'
                    }`}
                  >
                    {blocked ? <Lock className="w-3 h-3" /> : connected ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                    {p.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {(p.scopes || p.scopesDefault || 'Default')
                    .split(/[\s,]+/)
                    .filter(Boolean)
                    .map((s, idx) => {
                      const short = s.replace('https://www.googleapis.com/auth/', '');
                      return (
                        <span key={idx} className="text-[10px] px-1.5 py-0.5 rounded bg-raised border border-line text-fg-muted">
                          {short}
                        </span>
                      );
                    })}
                </div>
                {p.lastUsedAt && (
                  <p className="text-[10px] text-fg-muted">
                    Last used: {new Date(p.lastUsedAt).toLocaleString()}
                  </p>
                )}
              </div>

              {blocked ? (
                <div className="py-1.5 text-center text-xs text-fg-muted border border-line rounded-xl">
                  Disabled by Admin
                </div>
              ) : connected ? (
                <button
                  type="button"
                  onClick={() => handleDisconnect(p.key)}
                  className="w-full min-h-[38px] text-xs font-medium text-danger-fg border border-danger-fg/40 rounded-xl hover:bg-danger-solid/10"
                >
                  Disconnect
                </button>
              ) : (
                <div className="flex gap-2">
                  {p.configured && (
                    <button
                      type="button"
                      onClick={() => handleConnect(p)}
                      className="flex-1 min-h-[38px] text-xs font-semibold text-white bg-primary-gradient rounded-xl"
                    >
                      {expired ? 'Reconnect' : 'Connect'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setTokenModalProvider(p); setTokenInput(''); }}
                    className={`${p.configured ? 'px-3 bg-raised border border-line text-fg hover:border-line-strong' : 'w-full bg-primary-gradient text-white font-semibold'} min-h-[38px] text-xs rounded-xl`}
                  >
                    {p.configured ? 'Paste Token' : 'Connect (Paste Token)'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="border-t border-line pt-4 space-y-3">
        <div>
          <h4 className="font-semibold text-sm text-fg">MCP Servers (Model Context Protocol)</h4>
          <p className="text-[11px] text-fg-muted mt-0.5">
            First choose which type of MCP server you want to add to see setup &amp; token steps.
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-fg-muted">
            Which type of MCP do you want to add?
          </label>
          <select
            value={mcpType}
            onChange={(e) => handleSelectMcpType(e.target.value)}
            className="w-full min-h-[40px] bg-input border border-line rounded-xl px-3 text-xs text-fg"
          >
            <option value="">Select MCP type...</option>
            {Object.entries(MCP_PRESETS).map(([key, p]) => (
              <option key={key} value={key}>{p.label}</option>
            ))}
          </select>
        </div>

        {mcpType && MCP_PRESETS[mcpType] && (
          <div className="bg-raised border border-line rounded-xl p-3 space-y-1.5 text-xs">
            <p className="font-semibold text-fg">{MCP_PRESETS[mcpType].label} Setup Steps:</p>
            <ol className="list-decimal list-inside space-y-1 text-[11px] text-fg-muted">
              {MCP_PRESETS[mcpType].steps.map((st, idx) => (
                <li key={idx}>{st}</li>
              ))}
            </ol>
          </div>
        )}

        <form onSubmit={handleRegisterMcp} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={mcpName}
            onChange={(e) => setMcpName(e.target.value)}
            placeholder="Server name (e.g. whatsapp)"
            className="min-h-[40px] bg-input border border-line rounded-xl px-3 text-xs text-fg placeholder:text-fg-placeholder"
          />
          <input
            type="url"
            value={mcpUrl}
            onChange={(e) => setMcpUrl(e.target.value)}
            placeholder={MCP_PRESETS[mcpType]?.placeholderUrl || 'http://localhost:8090/mcp'}
            className="min-h-[40px] bg-input border border-line rounded-xl px-3 text-xs text-fg placeholder:text-fg-placeholder"
          />
          <input
            type="password"
            value={mcpToken}
            onChange={(e) => setMcpToken(e.target.value)}
            placeholder={MCP_PRESETS[mcpType]?.tokenHint || 'Optional Bearer / API token'}
            className="min-h-[40px] bg-input border border-line rounded-xl px-3 text-xs text-fg placeholder:text-fg-placeholder"
          />
          <button
            type="submit"
            className="min-h-[40px] px-4 bg-primary-gradient text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Register MCP
          </button>
        </form>
        <div className="space-y-1.5">
          {mcpServers.map((s) => (
            <div key={s.id} className="flex items-center justify-between text-xs bg-surface border border-line rounded-xl px-3 py-2">
              <div className="min-w-0 flex-1">
                <span className="font-medium text-fg mr-3">{s.name}</span>
                <span className="text-fg-muted truncate">{s.url}</span>
              </div>
              <button
                type="button"
                aria-label={`Remove ${s.name}`}
                onClick={() => handleDeleteMcp(s.id)}
                className="p-1.5 text-fg-muted hover:text-danger-fg"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default IntegrationsModalContent;
