import React, { useState } from 'react';

// ── Props ─────────────────────────────────────────────────────────────────────

interface ManualEntryFallbackProps {
  onSubmit: (ticketId: string) => void;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const TICKET_ID_REGEX = /^[A-Za-z0-9-]{1,64}$/;

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * ManualEntryFallback — text input for manually entering a Ticket_ID when
 * camera scanning is unavailable.
 *
 * Requirements 5.6, 5.7, 5.8:
 * - 5.6  Shown when camera permission is denied — offers manual entry as fallback
 * - 5.7  Shown automatically when no camera is available
 * - 5.8  Accepts only 1–64 alphanumeric characters; treats a valid submission
 *         identically to a successful QR scan result
 */
export default function ManualEntryFallback({ onSubmit }: ManualEntryFallbackProps): React.JSX.Element {
  const [ticketId, setTicketId] = useState('');
  const [error, setError] = useState<string | null>(null);

  // ── Handlers ──────────────────────────────────────────────────────────────

  function handleChange(e: React.ChangeEvent<HTMLInputElement>): void {
    setTicketId(e.target.value);
    // Clear the inline error as the user types so it doesn't linger
    if (error !== null) {
      setError(null);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();

    // Requirement 5.8: validate 1–64 alphanumeric characters
    if (!TICKET_ID_REGEX.test(ticketId.trim())) {
      setError('Ticket ID must be 1–64 alphanumeric characters (letters, digits and hyphens).');
      return;
    }

    // Requirement 5.8: treat valid submission identically to a successful QR scan
    const submittedId = ticketId.trim().toUpperCase();
    setTicketId('');
    setError(null);
    onSubmit(submittedId);
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="manual-entry-fallback">
      <p className="manual-entry-label">
        Enter ticket ID manually:
      </p>

      <form onSubmit={handleSubmit} noValidate className="manual-entry-form">
        <input
          id="manual-ticket-id"
          type="text"
          className={`input${error !== null ? ' input-error' : ''}`}
          value={ticketId}
          onChange={handleChange}
          placeholder="e.g. TKT-001"
          aria-label="Ticket ID"
          aria-describedby={error !== null ? 'manual-entry-error' : undefined}
          aria-invalid={error !== null}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={64}
        />

        {/* Inline validation error — Requirement 5.8 */}
        {error !== null && (
          <p
            id="manual-entry-error"
            role="alert"
            className="manual-entry-error"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          className="btn btn-primary btn-block mt-3"
        >
          Submit
        </button>
      </form>
    </div>
  );
}
