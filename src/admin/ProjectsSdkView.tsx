import { FormEvent, useState } from 'react';
import { Check, Copy, Plus } from 'lucide-react';
import { upsertProject, type ProjectRecord } from '../analytics';

interface ProjectsSdkViewProps {
  projects: ProjectRecord[];
  activeProjectId: string;
  onSelectProject: (projectId: string) => void;
  onProjectsChanged: () => void;
}

const EXAMPLE_PROJECTS = [
  'my-food-plug',
  'hotel-pulse',
  'my-atelier',
  'drb-shop-os',
  'global-hustle',
] as const;

export function ProjectsSdkView({
  projects,
  activeProjectId,
  onSelectProject,
  onProjectsChanged,
}: ProjectsSdkViewProps) {
  const [projectId, setProjectId] = useState('');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [retentionDays, setRetentionDays] = useState(90);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    if (!projectId.trim() || !name.trim()) {
      setError('Enter both a project ID slug and a display name.');
      return;
    }

    setSaving(true);
    try {
      const saved = await upsertProject({
        projectId,
        name,
        domain,
        retentionDays,
      });
      setProjectId('');
      setName('');
      setDomain('');
      setSavedNotice(`Registered project "${saved.projectId}".`);
      onProjectsChanged();
      onSelectProject(saved.projectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  const sdkSnippet = `import { Analytics, trackEvent } from './analytics';

// 1. Initialize once at app startup
Analytics.init({
  projectId: '${activeProjectId}',
  debug: import.meta.env.DEV,
});

// 2. Track custom or commerce events
trackEvent('product_view', {
  productId: 'prod_123',
  productName: 'Jollof Rice',
  value: 5000,
  currency: 'NGN',
});`;

  const domSnippet = `<!-- Declarative tracking without repetitive JS handlers -->
<button
  data-analytics-event="add_to_cart"
  data-analytics-label="Jollof Rice"
  data-analytics-product-id="prod_123"
  data-analytics-value="5000"
>
  Add to Cart
</button>`;

  const pixelSnippet = `import { registerAnalyticsProvider, createMetaPixelEventMap } from './analytics';

// Optional future adapter: add Meta Pixel without changing app calls
const eventMap = createMetaPixelEventMap();
registerAnalyticsProvider({
  name: 'meta-pixel',
  track(event) {
    const metaEvent = eventMap[event.eventType];
    if (metaEvent && typeof window.fbq === 'function') {
      window.fbq('track', metaEvent, { value: event.conversionValue, currency: event.currency });
    }
  },
});`;

  const copyCode = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Registered projects list */}
        <div className="lg:col-span-7 rounded-xl border border-white/8 bg-[#131416]">
          <div className="border-b border-white/8 px-5 py-4">
            <h3 className="text-sm font-semibold text-[#FFF8E9]">Registered Projects</h3>
            <p className="mt-0.5 text-xs text-[#FFF8E9]/55">
              Each application reports under an isolated <code className="text-[#D5AA58]">projectId</code>.
            </p>
          </div>
          <div className="divide-y divide-white/6">
            {projects.length === 0 && (
              <p className="p-5 text-xs text-[#FFF8E9]/50">No projects registered yet.</p>
            )}
            {projects.map((p) => {
              const active = p.projectId === activeProjectId;
              return (
                <div
                  key={p.projectId}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#FFF8E9]">{p.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-[#FFF8E9]/55">
                      {p.projectId}
                      {p.domain ? ` · ${p.domain}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="hidden text-xs tabular-nums text-[#FFF8E9]/45 sm:inline">
                      {p.retentionDays || 90}d retention
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectProject(p.projectId)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#12633E] text-[#FFF8E9]'
                          : 'border border-white/12 text-[#FFF8E9]/80 hover:bg-white/5'
                      }`}
                    >
                      {active ? 'Active' : 'View'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Register new project form */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 rounded-xl border border-white/8 bg-[#131416] p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-[#FFF8E9]">Register Project</h3>
            <p className="mt-0.5 text-xs text-[#FFF8E9]/55">
              Add another app to share the same Firestore analytics engine.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {EXAMPLE_PROJECTS.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => {
                  setProjectId(slug);
                  setName(
                    slug
                      .split('-')
                      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
                      .join(' ')
                  );
                }}
                className="rounded-md border border-white/10 bg-[#0d0e10] px-2 py-1 font-mono text-[11px] text-[#FFF8E9]/70 transition-colors hover:border-[#D5AA58]/50 hover:text-[#FFF8E9] cursor-pointer"
              >
                {slug}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="newProjectId" className="mb-1 block text-xs font-medium text-[#FFF8E9]/80">
              Project ID
            </label>
            <input
              id="newProjectId"
              type="text"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
              placeholder="my-food-plug"
              className="w-full rounded-lg border border-white/10 bg-[#0d0e10] px-3 py-2 font-mono text-xs text-[#FFF8E9] focus:border-[#D5AA58] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="newProjectName" className="mb-1 block text-xs font-medium text-[#FFF8E9]/80">
              Display Name
            </label>
            <input
              id="newProjectName"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Food Plug"
              className="w-full rounded-lg border border-white/10 bg-[#0d0e10] px-3 py-2 text-xs text-[#FFF8E9] focus:border-[#D5AA58] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label htmlFor="newProjectDomain" className="mb-1 block text-xs font-medium text-[#FFF8E9]/80">
                Domain (optional)
              </label>
              <input
                id="newProjectDomain"
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="https://example.com"
                className="w-full rounded-lg border border-white/10 bg-[#0d0e10] px-3 py-2 text-xs text-[#FFF8E9] focus:border-[#D5AA58] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="newRetention" className="mb-1 block text-xs font-medium text-[#FFF8E9]/80">
                Retention (d)
              </label>
              <input
                id="newRetention"
                type="number"
                min={7}
                max={3650}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value) || 90)}
                className="w-full rounded-lg border border-white/10 bg-[#0d0e10] px-3 py-2 text-xs tabular-nums text-[#FFF8E9] focus:border-[#D5AA58] focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="text-xs text-[#ff9ea5]">{error}</p>}
          {savedNotice && <p className="text-xs text-[#43b87d]">{savedNotice}</p>}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#8F171F] px-4 text-xs font-semibold text-[#FFF8E9] transition-colors hover:bg-[#a61d26] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Project'}
          </button>
        </form>
      </div>

      {/* Integration snippets */}
      <div className="grid gap-6 lg:grid-cols-3">
        {[
          { key: 'sdk', title: '1. Initialize SDK & Track Events', code: sdkSnippet },
          { key: 'dom', title: '2. Declarative HTML Attributes', code: domSnippet },
          { key: 'pixel', title: '3. Future Meta Pixel Adapter', code: pixelSnippet },
        ].map((block) => (
          <div
            key={block.key}
            className="flex flex-col rounded-xl border border-white/8 bg-[#131416] overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/8 px-4 py-3">
              <h4 className="text-xs font-semibold text-[#FFF8E9]">{block.title}</h4>
              <button
                type="button"
                onClick={() => copyCode(block.key, block.code)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#D5AA58] hover:bg-white/5 cursor-pointer"
              >
                {copiedKey === block.key ? (
                  <>
                    <Check className="h-3 w-3 text-[#43b87d]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="flex-1 overflow-x-auto bg-[#0d0e10] p-4 font-mono text-[11px] leading-relaxed text-[#FFF8E9]/80">
              {block.code}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}
