import React, { useRef, useState, useCallback } from 'react';
import { useAppContext } from '../context/AppContext';
import { countDistinctTickets, getAllRecords } from '../repositories/checkInRepo';
import { validatePayload } from '../importValidation';
import { merge } from '../merge';
import type { ExchangePayload } from '../types';

// ── FileExportButton ──────────────────────────────────────────────────────────

function FileExportButton(): React.JSX.Element {
  const { state } = useAppContext();
  const eventId = state.event?.eventId ?? '';
  const [exporting, setExporting] = useState(false);

  const handleExport = useCallback(async () => {
    if (!eventId) return;

    setExporting(true);
    try {
      const allRecords = await getAllRecords();

      const payload: ExchangePayload = {
        eventId,
        totalFrames: 1,
        frameIndex: 0,
        records: allRecords,
      };

      const json = JSON.stringify(payload, null, 2);

      // Requirement 12.1: filename includes eventId and UTC timestamp
      const utcTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `gatesync-${eventId}-${utcTimestamp}.json`;

      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }, [eventId]);

  return (
    <div className="file-exchange__section">
      <h2 className="file-exchange__section-title">Export to File</h2>
      <p className="file-exchange__description">
        Download all check-in records as a JSON file that can be imported on another device.
      </p>
      <button
        type="button"
        className="file-exchange__btn file-exchange__btn--export"
        onClick={handleExport}
        disabled={exporting || !eventId}
        aria-busy={exporting}
      >
        {exporting ? 'Exporting…' : 'Download Records'}
      </button>
    </div>
  );
}

// ── FileImportButton ──────────────────────────────────────────────────────────

type ImportState =
  | { status: 'idle' }
  | { status: 'error'; message: string }
  | { status: 'success'; inserted: number; skipped: number };

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function FileImportButton(): React.JSX.Element {
  const { state, dispatch } = useAppContext();
  const eventId = state.event?.eventId ?? '';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importState, setImportState] = useState<ImportState>({ status: 'idle' });
  const [importing, setImporting] = useState(false);

  const handleButtonClick = useCallback(() => {
    // Reset state before each new import attempt
    setImportState({ status: 'idle' });
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      // Reset the input value so the same file can be re-selected if needed
      e.target.value = '';

      if (!file) return;

      // Requirement 12.2: cap at 10 MB before reading
      if (file.size > MAX_FILE_SIZE) {
        setImportState({ status: 'error', message: 'File too large (max 10 MB)' });
        return;
      }

      setImporting(true);
      setImportState({ status: 'idle' });

      const reader = new FileReader();

      reader.onload = async () => {
        try {
          const text = reader.result as string;

          // Parse JSON
          let parsed: unknown;
          try {
            parsed = JSON.parse(text);
          } catch {
            setImportState({
              status: 'error',
              message: 'File contains malformed JSON.',
            });
            return;
          }

          // Requirement 12.3, 12.4: validate payload structure and eventId
          const validationResult = validatePayload(parsed, eventId);
          if (!validationResult.ok) {
            setImportState({
              status: 'error',
              message: `Validation error (${validationResult.error.field}): ${validationResult.error.message}`,
            });
            return;
          }

          const payload: ExchangePayload = validationResult.value;

          if (payload.totalFrames !== 1 || payload.frameIndex !== 0) throw new Error('Select a complete file export, not one QR frame.');
          // Merge records into the local store
          const summary = await merge(payload.records);
          dispatch({type: 'SET_ATTENDANCE_COUNT', payload: await countDistinctTickets()});

          // Requirement 12.5: display merge summary
          setImportState({
            status: 'success',
            inserted: summary.inserted,
            skipped: summary.skipped,
          });
        } catch (err) {
          setImportState({
            status: 'error',
            message: err instanceof Error ? err.message : 'An unexpected error occurred during import.',
          });
        } finally {
          setImporting(false);
        }
      };

      reader.onerror = () => {
        setImportState({ status: 'error', message: 'Failed to read the selected file.' });
        setImporting(false);
      };

      reader.readAsText(file);
    },
    [eventId, dispatch],
  );

  return (
    <div className="file-exchange__section">
      <h2 className="file-exchange__section-title">Import from File</h2>
      <p className="file-exchange__description">
        Select a GateSync JSON export file to merge its records into this device.
      </p>

      {/* Hidden file input — Requirement 12.2: accept .json, triggered by styled button */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        style={{ display: 'none' }}
        onChange={handleFileChange}
        aria-hidden="true"
      />

      <button
        type="button"
        className="file-exchange__btn file-exchange__btn--import"
        onClick={handleButtonClick}
        disabled={importing || !eventId}
        aria-busy={importing}
      >
        {importing ? 'Importing…' : 'Select File to Import'}
      </button>

      {/* Error message */}
      {importState.status === 'error' && (
        <p className="file-exchange__error" role="alert">
          {importState.message}
        </p>
      )}

      {/* Success summary — Requirement 12.5 */}
      {importState.status === 'success' && (
        <p className="file-exchange__success" role="status">
          Imported: {importState.inserted} new, {importState.skipped} skipped
        </p>
      )}
    </div>
  );
}

// ── FileExchangeScreen ────────────────────────────────────────────────────────

export default function FileExchangeScreen(): React.JSX.Element {
  return (
    <div className="screen file-exchange-screen">
      <h1 className="screen-title">File Exchange</h1>
      <p className="file-exchange__notice">
        Use this screen when QR scanning between devices is impractical.
      </p>

      <FileExportButton />
      <FileImportButton />
    </div>
  );
}
