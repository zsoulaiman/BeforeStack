'use client';

import { useEffect } from 'react';

export default function DesignerError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
      <div className="min-h-screen bg-[#0a0a0a] text-white flex items-center justify-center p-6">
      <div className="max-w-3xl w-full">
        <h1 className="text-xl font-semibold mb-2 text-white">Designer crashed</h1>
        <p className="text-sm text-gray-400 mb-4">
          A client-side exception occurred while loading the Diana designer. The details below are shown to help debug the
          issue.
        </p>
        <div className="rounded-lg border border-white/10 bg-white/5 p-4">
          <div className="text-sm font-medium text-gray-200">Message</div>
          <pre className="text-xs whitespace-pre-wrap break-words mt-1 text-gray-400 font-mono">{String(error?.message || '')}</pre>
          {error?.digest && (
            <>
              <div className="text-sm font-medium mt-4 text-gray-200">Digest</div>
              <pre className="text-xs whitespace-pre-wrap break-words mt-1 text-gray-400 font-mono">{String(error.digest)}</pre>
            </>
          )}
          {error?.stack && (
            <>
              <div className="text-sm font-medium mt-4 text-gray-200">Stack</div>
              <pre className="text-xs whitespace-pre-wrap break-words mt-1 text-gray-400 font-mono">{String(error.stack)}</pre>
            </>
          )}
        </div>

        <div className="mt-4 flex gap-2">
          <button
            className="px-4 py-2 rounded-md bg-orange-600 text-white text-sm hover:bg-orange-700 transition-colors"
            onClick={() => reset()}
            type="button"
          >
            Retry
          </button>
          <a className="px-4 py-2 rounded-md bg-white/10 text-white text-sm hover:bg-white/20 transition-colors" href="/diana">
            Back to Diana
          </a>
        </div>
      </div>
    </div>
  );
}
