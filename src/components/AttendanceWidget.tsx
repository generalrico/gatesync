import React from 'react';
import { useAppContext } from '../context/AppContext';

// AttendanceWidget — no props; reads attendance count from context.
//
// Requirements 7.1, 7.3, 7.4, 7.5:
//   7.1 — displayed on the check-in screen
//   7.3 — updates within 1 s of a new record (context dispatch triggers re-render)
//   7.4 — shows a notice that the count is device-local only
//   7.5 — displays 0 when no records exist

export default function AttendanceWidget(): React.JSX.Element {
  const { state } = useAppContext();
  const { attendanceCount } = state;

  return (
    <div className="attendance-widget" aria-label="Attendance count">
      <span className="attendance-count">
        Checked in: <strong>{attendanceCount}</strong>
      </span>
      <p className="attendance-notice">
        Unique guests known to this device, including imported records. Exchange with other gates to combine attendance.
      </p>
    </div>
  );
}
