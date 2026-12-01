import QRScanPanel from '../components/QRScanPanel';
import { getAllRecords } from '../repositories/checkInRepo';
import React, { useState, useCallback, useRef } from 'react';
import type { Guest, CheckInRecord } from '../types';
import { searchGuests } from '../repositories/guestSearchRepo';
import AttendanceWidget from '../components/AttendanceWidget';
import ConfirmationModal from '../components/ConfirmationModal';
import { useAppContext } from '../context/AppContext';

// ── GuestSearchPanel ──────────────────────────────────────────────────────────

interface GuestSearchPanelProps {
  onGuestSelected: (guest: Guest) => void;
}

function GuestSearchPanel({ onGuestSelected }: GuestSearchPanelProps): React.JSX.Element {
  const latestQuery = useRef('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Guest[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const handleQueryChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      latestQuery.current = value;
      setQuery(value);

      if (value.length < 1) {
        setResults([]);
        setHasSearched(false);
        setSearchError(null);
        return;
      }

      try {
        const matches = await searchGuests(value);
        if (latestQuery.current !== value) return;
        setResults(matches);
        setHasSearched(true);
        setSearchError(null);
      } catch {
        // Requirement 4.5: show error when guest list data is unavailable
        setSearchError('Search could not be completed. Guest list data is unavailable.');
        setResults([]);
        setHasSearched(false);
      }
    },
    [],
  );

  return (
    <section aria-label="Guest search">
      <label htmlFor="guest-search-input" className="search-label">
        Search guests by name
      </label>
      <input
        id="guest-search-input"
        type="search"
        value={query}
        onChange={handleQueryChange}
        placeholder="Start typing a guest name…"
        className="search-input"
        autoComplete="off"
      />

      {searchError !== null && (
        <p role="alert" className="search-error">
          {searchError}
        </p>
      )}

      {/* Requirement 4.3: "no matching guest" message when results are empty and query is non-empty */}
      {hasSearched && results.length === 0 && searchError === null && (
        <p className="search-empty">No matching guest found.</p>
      )}

      {/* Requirement 4.2: display matching guests */}
      {results.length > 0 && (
        <ul className="search-results" role="listbox" aria-label="Matching guests">
          {results.map((guest) => (
            <li key={guest.ticketId} role="option">
              <button
                type="button"
                className="search-result-item"
                onClick={() => onGuestSelected(guest)}
              >
                <span className="guest-name">{guest.name}</span>
                <span className="guest-ticket">{guest.ticketId}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ── CheckInScreen ─────────────────────────────────────────────────────────────

export default function CheckInScreen(): React.JSX.Element {
  const { state } = useAppContext();
  const [selectedGuest, setSelectedGuest] = useState<Guest | null>(null);
  const [existing, setExisting] = useState<CheckInRecord | null>(null);
  const [error, setError] = useState('');
  const [scan, setScan] = useState(false);
  const selecting = useRef(false);
  const choose = async (guest: Guest) => {
    if (selecting.current) return;
    selecting.current = true;
    try {
      const records = await getAllRecords();
      setExisting(records.find(r => r.ticketId === guest.ticketId) ?? null);
      setSelectedGuest(guest); setScan(false); setError('');
    } catch { setError('Unable to read check-in records. Try again.'); selecting.current = false; }
  };
  const ticketFound = (ticket: string) => {
    const guest = state.event?.guests.find(g => g.ticketId === ticket.trim().toUpperCase());
    if (guest) void choose(guest); else setError('Ticket not found in this event.');
  };
  const close = () => {setSelectedGuest(null); selecting.current = false;};
  return <div className="screen checkin-screen">
    <AttendanceWidget />
    <h1 className="screen-title">Welcome them in.</h1>
    <p className="text-muted">Find a guest, check their ticket, keep the queue moving.</p>
    <div className="card"><GuestSearchPanel onGuestSelected={guest => void choose(guest)} /></div>
    <button className="btn btn-secondary" onClick={() => setScan(!scan)}>{scan ? 'Close ticket scanner' : 'Scan / enter ticket ID'}</button>
    {scan && <QRScanPanel onTicketFound={ticketFound}/>}
    {error && <p role="alert" className="error-message">{error}</p>}
    {selectedGuest && state.deviceConfig && state.event && <ConfirmationModal guest={selectedGuest} existingRecord={existing} onConfirm={close} onCancel={close} deviceConfig={state.deviceConfig} eventId={state.event.eventId}/>}
  </div>;
}
