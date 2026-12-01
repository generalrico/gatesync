import {QRCodeSVG} from 'qrcode.react';
import {useAppContext} from '../context/AppContext';
export default function TicketsScreen() {
  const {state} = useAppContext();
  return <main className="screen"><h1>Demo guest tickets</h1><p className="text-muted">Open this on a second screen to test ticket scanning. These are fictional guests.</p><button className="btn btn-secondary" onClick={() => window.print()}>Print tickets</button><div className="ticket-grid">{state.event?.guests.map(g => <article className="card ticket" key={g.ticketId}><QRCodeSVG value={g.ticketId} size={144} marginSize={4}/><strong>{g.name}</strong><code>{g.ticketId}</code></article>)}</div></main>;
}
