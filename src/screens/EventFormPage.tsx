import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { events } from '../api';
import { useAuth } from '../context/AuthContext';
import type { ApiError } from '../api';

export default function EventFormPage({ editMode = false }: { editMode?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { eventId } = useParams<{ eventId: string }>();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [capacity, setCapacity] = useState(100);
  const [regOpen, setRegOpen] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(editMode);

  useEffect(() => {
    if (!editMode || !eventId) return;
    events.get(eventId)
      .then(data => {
        const ev = data.event;
        setTitle(ev.title);
        setDescription(ev.description);
        setDate(ev.date);
        setTime(ev.time);
        setVenue(ev.venue);
        setCapacity(ev.capacity);
        setRegOpen(ev.regOpen);
      })
      .catch(err => setError((err as ApiError).message))
      .finally(() => setLoading(false));
  }, [editMode, eventId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editMode && eventId) {
        await events.update(eventId, { title, description, date, time, venue, capacity, regOpen });
        navigate(`/events/${eventId}/manage`);
      } else {
        const data = await events.create({ title, description, date, time, venue, capacity });
        navigate(`/events/${data.event.eventId}/manage`);
      }
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="page-loading"><span className="spinner" /></div>;

  return (
    <div className="page-layout">
      <header className="app-header">
        <Link to="/dashboard" className="brand">Gate<span>Sync</span></Link>
        <div className="header-right">
          <span className="header-user">{user?.name}</span>
        </div>
      </header>

      <main className="page-content page-content--narrow">
        <div className="page-header">
          <div>
            <Link to="/dashboard" className="breadcrumb-link">← Dashboard</Link>
            <h1>{editMode ? 'Edit event' : 'Create event'}</h1>
          </div>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <form onSubmit={handleSubmit} className="card form-card" noValidate>
          <label className="field-label">
            Event title *
            <input
              className="input"
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              required
              maxLength={200}
              placeholder="e.g. Annual Tech Conference 2025"
            />
          </label>

          <label className="field-label">
            Description
            <textarea
              className="input textarea"
              value={description}
              onChange={e => setDescription(e.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="Tell attendees what to expect…"
            />
          </label>

          <div className="form-row">
            <label className="field-label">
              Date *
              <input
                className="input"
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                required
              />
            </label>

            <label className="field-label">
              Time
              <input
                className="input"
                type="time"
                value={time}
                onChange={e => setTime(e.target.value)}
              />
            </label>
          </div>

          <label className="field-label">
            Venue
            <input
              className="input"
              type="text"
              value={venue}
              onChange={e => setVenue(e.target.value)}
              maxLength={300}
              placeholder="e.g. City Convention Centre, Main Hall"
            />
          </label>

          <label className="field-label">
            Registration capacity *
            <input
              className="input"
              type="number"
              value={capacity}
              onChange={e => setCapacity(Number(e.target.value))}
              required
              min={1}
              max={1000000}
            />
          </label>

          {editMode && (
            <div className="toggle-field">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={regOpen}
                  onChange={e => setRegOpen(e.target.checked)}
                />
                <span>Registration open</span>
              </label>
              <p className="field-hint">Uncheck to prevent new registrations.</p>
            </div>
          )}

          <div className="form-actions">
            <Link to="/dashboard" className="btn btn-secondary">Cancel</Link>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? 'Saving…' : (editMode ? 'Save changes' : 'Create event')}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
