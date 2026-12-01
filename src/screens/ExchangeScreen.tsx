import React, { useEffect, useState, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAppContext } from '../context/AppContext';
import { getAllRecords } from '../repositories/checkInRepo';
import { splitIntoFrames } from '../frameSplit';
import ImportPanel from '../components/ImportPanel';
import type { MergeSummary } from '../types';

// ── Tab type ─────────────────────────────────────────────────────────────────

type ActiveTab = 'export' | 'import';

// ── ExportPanel ───────────────────────────────────────────────────────────────

interface ExportPanelProps {
  frames: string[];
  currentIndex: number;
  onNext: () => void;
  onPrev: () => void;
}

function ExportPanel({ frames, currentIndex, onNext, onPrev }: ExportPanelProps): React.JSX.Element {
  if (frames.length === 0) {
    return (
      <div className="export-panel export-panel--empty">
        <p>No records to export</p>
      </div>
    );
  }

  const totalFrames = frames.length;
  const currentFrame = frames[currentIndex];

  return (
    <div className="export-panel">
      <div className="export-panel__qr">
        <QRCodeSVG
          value={currentFrame}
          level="L"
          size={360}
          marginSize={4}
        />
      </div>

      <p className="export-panel__counter">
        Frame {currentIndex + 1} / {totalFrames}
      </p>

      {totalFrames > 1 && (
        <div className="export-panel__nav">
          <button
            type="button"
            className="export-panel__btn"
            onClick={onPrev}
            aria-label="Previous frame"
          >
            Previous
          </button>
          <button
            type="button"
            className="export-panel__btn"
            onClick={onNext}
            aria-label="Next frame"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

// ── ExchangeScreen ────────────────────────────────────────────────────────────

export default function ExchangeScreen(): React.JSX.Element {
  const { state } = useAppContext();
  const eventId = state.event?.eventId ?? '';

  const [revision, setRevision] = useState(0);
  const [frames, setFrames] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('export');
  const [mergeMessage, setMergeMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Load records and split into frames on mount (and whenever eventId is ready)
  useEffect(() => {
    async function load(): Promise<void> {
      setLoading(true);
      try {
        const records = await getAllRecords();
        const frameStrings = splitIntoFrames(records, eventId);
        setFrames(frameStrings);
        setCurrentIndex(0);
      } catch (e) { setImportError(e instanceof Error ? e.message : 'Unable to export records.'); } finally {
        setLoading(false);
      }
    }

    if (eventId) {
      load();
    }
  }, [eventId, revision]);

  const totalFrames = frames.length;

  const handleNext = useCallback(() => {
    setCurrentIndex((i) => (i + 1) % totalFrames);
  }, [totalFrames]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((i) => (i - 1 + totalFrames) % totalFrames);
  }, [totalFrames]);

  const handleMergeComplete = useCallback((summary: MergeSummary) => {
    setRevision(r => r + 1);
    setImportError(null);
    setMergeMessage(
      `Merge complete — ${summary.inserted} record${summary.inserted !== 1 ? 's' : ''} inserted, ` +
      `${summary.skipped} skipped.`
    );
  }, []);

  const handleImportError = useCallback((message: string) => {
    setMergeMessage(null);
    setImportError(message);
  }, []);

  return (
    <div className="screen exchange-screen">
      <h1 className="exchange-screen__title">Exchange Records</h1>

      <p className="text-muted">On the other gate device, open Import and scan every numbered frame.</p>
      {importError && <p role="alert">{importError}</p>}
      {/* Tab bar */}
      <div className="exchange-screen__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'export'}
          className={`exchange-screen__tab${activeTab === 'export' ? ' exchange-screen__tab--active' : ''}`}
          onClick={() => setActiveTab('export')}
        >
          Export (QR)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'import'}
          className={`exchange-screen__tab${activeTab === 'import' ? ' exchange-screen__tab--active' : ''}`}
          onClick={() => setActiveTab('import')}
        >
          Import (Scan)
        </button>
      </div>

      {/* Export panel */}
      {activeTab === 'export' && (
        <section className="exchange-screen__panel" aria-label="Export panel">
          {loading ? (
            <p>Loading records…</p>
          ) : (
            <ExportPanel
              frames={frames}
              currentIndex={currentIndex}
              onNext={handleNext}
              onPrev={handlePrev}
            />
          )}
        </section>
      )}

      {/* Import panel */}
      {activeTab === 'import' && (
        <section className="exchange-screen__panel" aria-label="Import panel">
          {mergeMessage && (
            <p className="exchange-screen__success" role="status">
              {mergeMessage}
            </p>
          )}
          {importError && (
            <p className="exchange-screen__error" role="alert">
              {importError}
            </p>
          )}
          <ImportPanel
            eventId={eventId}
            onMergeComplete={handleMergeComplete}
            onError={handleImportError}
          />
        </section>
      )}
    </div>
  );
}
