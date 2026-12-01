import CameraScanner from './CameraScanner';
import ManualEntryFallback from './ManualEntryFallback';
export default function QRScanPanel({onTicketFound}: {onTicketFound: (ticketId: string) => void}) {
  return <section className="card"><h2>Scan or enter a ticket</h2><CameraScanner onResult={onTicketFound}/><ManualEntryFallback onSubmit={onTicketFound}/></section>;
}
