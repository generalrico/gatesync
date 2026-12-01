import React, { useState } from 'react';
import type { Guest, CheckInRecord, DeviceConfig } from '../types';
import { countDistinctTickets, saveRecord } from '../repositories/checkInRepo';
import { useAppContext } from '../context/AppContext';

// ── Props ─────────────────────────────────────────────────────────────────────

interface ConfirmationModalProps {
  guest: Guest;
  existingRecord: CheckInRecord | null; // non-null = already checked in
  onConfirm: () => void;
  onCancel: () => void;
  deviceConfig: DeviceConfig;
  eventId: string;
}

// ── Types ─────────────────────────────────────────────────────────────────────

type ModalState = 'idle' | 'saving' | 'success' | 'error';

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * ConfirmationModal — displays guest info and prompts the volunteer to confirm
 * or cancel a check-in.
 *
 * Requirements 6.1–6.7:
 * - 6.1  Show guest name and ticket ID; prompt confirm / cancel
 * - 6.2  On confirm, create a CheckInRecord with generated recordId, deviceId,
 *        gateName, eventId, and current UTC timestamp
 * - 6.3  Persist the record before showing any confirmation
 * - 6.4  If existingRecord is non-null, show duplicate warning with gate name
 *        and UTC timestamp
 * - 6.5  Show success confirmation after a successful write
 * - 6.6  On storage failure, show error; do NOT advance to success
 * - 6.7  Cancel discards state; no record is created
 */
export default function ConfirmationModal({
  guest,
  existingRecord,
  onConfirm,
  onCancel,
  deviceConfig,
  eventId,
}: ConfirmationModalProps): React.JSX.Element {
  const { dispatch } = useAppContext();
  const [modalState, setModalState] = useState<ModalState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // ── Handlers ───────────────────────────────────────────────��──────────────

  async function handleConfirm(): Promise<void> {
    if (existingRecord || modalState === 'saving') return;
    setModalState('saving');
    setErrorMessage(null);

    const record: CheckInRecord = {
      recordId: crypto.randomUUID(),
      ticketId: guest.ticketId,
      deviceId: deviceConfig.deviceId,
      gateName: deviceConfig.gateName,
      eventId,
      timestamp: new Date().toISOString(),
      duplicateFlag: false,
    };

    try {
      // Requirement 6.3: persist before showing confirmation
      await saveRecord(record);

      // Requirement 7.3: update attendance count in context
      dispatch({ type: 'SET_ATTENDANCE_COUNT', payload: await countDistinctTickets() });

      // Requirement 6.5: show success message
      setModalState('success');
    } catch (error) {
      // Requirement 6.6: show error; do not advance to success
      setErrorMessage(error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Check-in was not recorded. Please try again.');
      setModalState('error');
    }
  }

  function handleCancel(): void {
    // Requirement 6.7: discard state, call onCancel
    onCancel();
  }

  function handleSuccessDismiss(): void {
    onConfirm();
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Check-in confirmation"
      className="modal-overlay"
    >
      <div className="modal-content">
        {/* ── Success state ── */}
        {modalState === 'success' && (
          <div className="modal-success">
            <p role="status" className="success-message">
              ✅ Successfully checked in <strong>{guest.name}</strong> ({guest.ticketId}).
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSuccessDismiss}
            >
              Done
            </button>
          </div>
        )}

        {/* ── Idle / saving / error states ── */}
        {modalState !== 'success' && (
          <>
            <h2 className="modal-title">Confirm Check-In</h2>

            {/* Requirement 6.1: display guest name and ticket ID */}
            <dl className="guest-details">
              <dt>Name</dt>
              <dd className="guest-name">{guest.name}</dd>
              <dt>Ticket ID</dt>
              <dd className="guest-ticket">{guest.ticketId}</dd>
            </dl>

            {/* Requirement 6.4: duplicate warning when existingRecord is non-null */}
            {existingRecord !== null && (
              <p role="alert" className="duplicate-warning">
                ⚠️ Already checked in at{' '}
                <strong>{existingRecord.gateName}</strong> on{' '}
                <time dateTime={existingRecord.timestamp}>
                  {existingRecord.timestamp}
                </time>
              </p>
            )}

            {/* Requirement 6.6: storage error message */}
            {modalState === 'error' && errorMessage !== null && (
              <p role="alert" className="error-message">
                {errorMessage}
              </p>
            )}

            <div className="modal-actions">
              {/* Requirement 6.7: cancel discards state */}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleCancel}
                disabled={modalState === 'saving'}
              >
                Cancel
              </button>

              {/* Requirement 6.2, 6.3: confirm triggers record creation */}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleConfirm()}
                disabled={modalState === 'saving' || existingRecord !== null}
              >
                {existingRecord ? 'Already checked in' : modalState === 'saving' ? 'Saving…' : 'Confirm Check-In'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
