import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { saveDeviceConfig } from '../repositories/deviceConfigRepo'
import { useAppContext } from '../context/AppContext'
import type { DeviceConfig } from '../types'

/**
 * SetupScreen — shown on first launch when no DeviceConfig exists.
 *
 * Responsibility:
 * 1. Prompt the volunteer for a Gate Name (Requirements 1.2).
 * 2. Reject empty / whitespace-only values with an inline error (Requirement 1.3).
 * 3. On valid submission: generate a UUID v4 Device_ID, persist the config,
 *    update AppContext, and navigate to /checkin (Requirements 1.1, 1.2).
 */
export default function SetupScreen() {
  const navigate = useNavigate()
  const { dispatch } = useAppContext()

  const [gateName, setGateName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    // Requirement 1.3 — reject empty or whitespace-only names
    if (gateName.trim().length === 0 || gateName.trim().length > 50) {
      setError('A valid gate name is required. Please enter at least one non-whitespace character.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const deviceId = crypto.randomUUID()
      const config: DeviceConfig = { deviceId, gateName: gateName.trim() }

      // Requirement 1.1 — persist DeviceConfig to Local_Store
      await saveDeviceConfig(config)

      // Sync the new config into AppContext
      dispatch({ type: 'SET_DEVICE_CONFIG', payload: config })

      // Navigate to the main check-in screen
      navigate('/checkin', { replace: true })
    } catch {
      setError('Failed to save device configuration. Please try again.')
      setSaving(false)
    }
  }

  return (
    <main className="screen">
      <div style={{ paddingTop: '48px' }}>
        <h1 style={{ marginBottom: '8px' }}>Your gate. Always open.</h1>
        <p className="text-muted" style={{ marginBottom: '32px' }}>
          GateSync keeps event check-in moving without internet. Enter a name for this gate device. This is saved locally and cannot be changed
          without resetting the app.
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <div style={{ marginBottom: '24px' }}>
            <label
              htmlFor="gate-name"
              style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}
            >
              Gate Name
            </label>
            <input
              id="gate-name"
              type="text"
              className={`input${error ? ' input-error' : ''}`}
              value={gateName}
              onChange={(e) => {
                setGateName(e.target.value)
                // Clear error as the volunteer edits the field
                if (error) setError(null)
              }}
              placeholder="e.g. Gate A"
              maxLength={50}
              autoFocus
              autoComplete="off"
              aria-describedby={error ? 'gate-name-error' : undefined}
              aria-invalid={error ? true : undefined}
              disabled={saving}
            />
            {error && (
              <p
                id="gate-name-error"
                role="alert"
                style={{
                  marginTop: '6px',
                  fontSize: '0.875rem',
                  color: 'var(--danger)',
                }}
              >
                {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={saving}
          >
            {saving ? (
              <>
                <span className="spinner spinner-sm" aria-hidden="true" />
                Saving…
              </>
            ) : (
              'Save & Continue'
            )}
          </button>
        </form>
      </div>
    </main>
  )
}
