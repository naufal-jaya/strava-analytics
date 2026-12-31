import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileArchive,
  Smartphone,
  UploadCloud,
} from 'lucide-react';

interface Props {
  endpointUrl: string;
}

interface ImportResult {
  ok: boolean;
  received?: number;
  imported?: number;
  updated?: number;
  skipped?: number;
  splitsInserted?: number;
  errors?: string[];
  error?: string;
}

const SAMPLE_JSON = `{
  "workouts": [
    {
      "type": "Running",
      "start": "2026-12-31T06:00:00Z",
      "end": "2026-12-31T06:30:00Z",
      "distance": 5.2,
      "unit": "km",
      "duration_seconds": 1800,
      "elevation_gain_meters": 32,
      "average_heartrate": 154
    }
  ]
}`;

export default function ImportSyncView({ endpointUrl }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setResult(null);

    try {
      const formData = new FormData();
      for (const file of Array.from(fileList)) {
        formData.append('files', file);
      }

      const res = await fetch('/api/import', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as ImportResult;
      setResult(json);
    } catch (err) {
      setResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Upload failed',
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    });
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Drag & Drop Archive / GPX / TCX / CSV Importer */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <FileArchive className="h-5 w-5 text-[#fc4c02]" />
              Backfill History (Strava Archive / GPX / TCX / CSV)
            </h2>
            <p className="mt-1 text-xs text-gray-400">
              One-time free import for all your past Strava runs, splits, heart rate, and route polylines. Duplicate runs are automatically merged.
            </p>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer ${
            dragging
              ? 'border-[#fc4c02] bg-[#fc4c02]/10'
              : 'border-gray-700 bg-gray-900/50 hover:border-gray-500'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".zip,.csv,.gpx,.tcx,.fit,.gz"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <UploadCloud className="mb-3 h-10 w-10 text-[#fc4c02]" />
          <div className="text-sm font-semibold text-white">
            {uploading ? 'Parsing & syncing your runs…' : 'Drop Strava export .zip, .csv, .fit, .gpx, or .tcx files here'}
          </div>
          <div className="mt-1 text-xs text-gray-400">
            Supports Strava archives with .fit/.fit.gz/.gpx/.tcx track files — or click to browse
          </div>
        </div>

        {result && (
          <div
            className={`rounded-xl border p-4 text-xs ${
              result.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            {result.ok ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Import complete
                </div>
                <div className="tabular-nums">
                  Imported: <strong>{result.imported ?? 0}</strong> · Updated/Enriched:{' '}
                  <strong>{result.updated ?? 0}</strong> · Splits saved:{' '}
                  <strong>{result.splitsInserted ?? 0}</strong> · Skipped:{' '}
                  <strong>{result.skipped ?? 0}</strong>
                </div>
                {result.errors && result.errors.length > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-amber-300">
                    {result.errors.slice(0, 5).map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{result.error ?? 'Import failed.'}</span>
              </div>
            )}
          </div>
        )}

        <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-4 text-xs text-gray-300 space-y-1.5">
          <div className="font-semibold text-white">How to get your free Strava Archive ZIP:</div>
          <ol className="list-decimal space-y-1 pl-5 text-gray-400">
            <li>Open <span className="text-gray-200">strava.com</span> in your normal browser → <span className="text-gray-200">Settings → My Account</span>.</li>
            <li>Under <span className="text-gray-200">Download or Delete Your Account</span>, click <span className="text-gray-200">Get Started → Request Your Archive</span>.</li>
            <li>When Strava emails the `.zip`, drop it directly into the box above.</li>
          </ol>
        </div>
      </section>

      {/* Section 2: Zero-Tap Automated iPhone Sync */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] p-6 space-y-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Smartphone className="h-5 w-5 text-[#fc4c02]" />
            Automated iPhone Sync (Zero Subscription · iOS Shortcuts)
          </h2>
          <p className="mt-1 text-xs text-gray-400">
            Every time you finish a run and close Strava on iPhone, Apple Health automatically triggers your Shortcut to push the new run straight into this dashboard.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-gray-800 bg-gray-950 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                POST Endpoint
              </span>
              <button
                type="button"
                onClick={() => copyText('url', endpointUrl)}
                className="inline-flex items-center gap-1 rounded-md border border-gray-700 px-2 py-1 text-[11px] text-gray-300 hover:bg-gray-800 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                {copiedKey === 'url' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="break-all rounded-lg bg-gray-900 px-3 py-2 font-mono text-xs text-[#ff7034]">
              {endpointUrl}
            </div>

            <div className="pt-1 space-y-1 text-[11px] text-gray-400">
              <div className="font-semibold uppercase tracking-wider">Required Headers</div>
              <div className="rounded-lg bg-gray-900 px-3 py-2 font-mono text-xs text-gray-200 space-y-1">
                <div>Content-Type: application/json</div>
                <div>Authorization: Bearer &lt;YOUR_INGEST_API_TOKEN&gt;</div>
              </div>
              <p className="pt-1 text-gray-500">
                Find your token in <code className="text-gray-300">.env</code> as <code className="text-gray-300">INGEST_API_TOKEN</code> (and add the same value in Vercel Environment Variables).
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-800 bg-gray-950 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Sample JSON Payload
              </span>
              <button
                type="button"
                onClick={() => copyText('json', SAMPLE_JSON)}
                className="inline-flex items-center gap-1 rounded-md border border-gray-700 px-2 py-1 text-[11px] text-gray-300 hover:bg-gray-800 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                {copiedKey === 'json' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-gray-900 p-3 font-mono text-[11px] leading-relaxed text-gray-300">
              {SAMPLE_JSON}
            </pre>
          </div>
        </div>

        <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-4 text-xs text-gray-300 space-y-2">
          <div className="font-semibold text-white">3-Step iPhone Setup (5 minutes once, then automatic forever):</div>
          <ol className="list-decimal space-y-1.5 pl-5 text-gray-400">
            <li>
              In the <strong className="text-gray-200">Strava iOS app</strong>, go to{' '}
              <span className="text-gray-200">You → Settings → Manage Apps and Devices → Health</span>{' '}
              and enable <strong className="text-gray-200">Send to Health</strong>.
            </li>
            <li>
              Open Apple <strong className="text-gray-200">Shortcuts</strong> → create a Shortcut with:{' '}
              <span className="text-gray-200">Find Health Samples</span> (Workouts, Start Date in last 7 days) →{' '}
              <span className="text-gray-200">Repeat with Each</span> → build JSON text with type, start, end, distance, duration →{' '}
              <span className="text-gray-200">Get Contents of URL</span> (POST to endpoint above with Bearer token).
            </li>
            <li>
              Go to the <strong className="text-gray-200">Automation</strong> tab → tap <strong className="text-gray-200">+</strong> →{' '}
              choose <span className="text-gray-200">App → Strava → Is Closed</span> (and optionally a daily <span className="text-gray-200">Time of Day</span>) →{' '}
              select <strong className="text-gray-200">Run Immediately</strong> → link your Shortcut.
            </li>
          </ol>
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-amber-200">
            <strong>Want automatic GPS map, elevation &amp; 1 km splits?</strong> Apple&apos;s built-in Shortcuts{' '}
            <em>Find Health Samples</em> only sends summary distance/duration. To auto-send full GPS routes &amp; elevation from Apple Health to the same endpoint above, use a webhook exporter app like{' '}
            <strong>HealthPipe</strong> or <strong>Health Data Export</strong> (GPX/JSON POST with Bearer token) — or drop your <code className="text-amber-100">.gpx</code> / <code className="text-amber-100">.fit</code> / Strava archive <code className="text-amber-100">.zip</code> above to enrich existing runs automatically.
          </div>
        </div>
      </section>
    </div>
  );
}
