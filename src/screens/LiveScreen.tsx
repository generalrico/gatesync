import {useCallback, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {QRCodeSVG} from 'qrcode.react';
import QRScanPanel from '../components/QRScanPanel';

type Ticket = {ticketId:string; name:string; email?:string; registeredAt:string; checkedInAt:string|null; gateName:string|null};
type Credential = {ticketId:string; accessToken:string};
class ApiError extends Error {constructor(message:string, public status:number) {super(message);}}
async function api<T>(path:string, body?:object):Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('/api/' + path, {method:body ? 'POST' : 'GET', headers:body ? {'Content-Type':'application/json'} : {}, body:body ? JSON.stringify(body) : undefined, cache:'no-store', signal:controller.signal});
    const data = await response.json().catch(() => {throw new Error('Live server is unavailable. Start the GateSync server and reconnect.');});
    if (!response.ok) throw new ApiError(data.error || 'Request failed.', response.status);
    return data;
  } catch (error) {if (error instanceof ApiError) throw error;throw new Error('Live server is unavailable. Reconnect to update your ticket.');}
  finally {window.clearTimeout(timeout);}
}
function readCredential():Credential|null {
  try {const value = JSON.parse(localStorage.getItem('gatesync-ticket') || 'null');return value && typeof value.ticketId === 'string' && typeof value.accessToken === 'string' ? value : null;} catch {return null;}
}
function useRefresh(refresh:() => Promise<void>) {
  useEffect(() => {let disposed=false;let timer:number;async function tick() {await refresh();if (!disposed) timer=window.setTimeout(() => void tick(), 1000);}void tick();return () => {disposed=true;window.clearTimeout(timer);};}, [refresh]);
}
function Status({ticket}:{ticket:Ticket}) {
  return <div className={`live-ticket-status ${ticket.checkedInAt ? 'admitted' : ''}`}><strong>{ticket.checkedInAt ? 'Checked in ✓' : 'Ready for entry'}</strong><p>{ticket.checkedInAt ? `${ticket.gateName} · ${new Date(ticket.checkedInAt).toLocaleString()}` : 'Show this QR code or ticket ID at the event desk.'}</p></div>;
}

export default function LiveScreen({admin=false}:{admin?:boolean}) {
  const [event, setEvent] = useState('GateSync');
  useEffect(() => {void api<{name:string}>('event').then(data => setEvent(data.name)).catch(() => {});}, []);
  return <main className={`screen live-screen ${admin ? 'live-admin' : ''}`}>
    <header className="live-header"><Link className="brand" to="/">Gate<span>Sync</span></Link><nav aria-label="Portal navigation"><Link to="/">Attendee</Link><Link to="/admin">Admin</Link><Link to="/checkin">Offline gates</Link></nav></header>
    <p className="live-eyebrow">{event}</p>
    {admin ? <AdminPortal/> : <AttendeePortal/>}
  </main>;
}
function AttendeePortal() {
  const [credential, setCredential] = useState<Credential|null>(readCredential);
  const [ticket, setTicket] = useState<Ticket|null>(null);
  const [name, setName] = useState(''), [email,setEmail] = useState('');
  const [ticketId,setTicketId] = useState(''), [accessToken,setAccessToken] = useState('');
  const [error,setError] = useState(''), [busy,setBusy] = useState(false), [connected,setConnected] = useState(false);
  const [storageWarning,setStorageWarning] = useState('');
  const currentCredential = useRef(credential);currentCredential.current = credential;
  const refresh = useCallback(async () => {
    if (!credential) return;
    try {const data = await api<{ticket:Ticket}>('ticket', credential);if (currentCredential.current !== credential) return;setTicket(data.ticket);setConnected(true);setError('');}
    catch (err) {if (currentCredential.current !== credential) return;setConnected(false);setError((err as Error).message);}
  }, [credential]);
  useRefresh(refresh);
  function remember(value:Credential) {
    try {localStorage.setItem('gatesync-ticket', JSON.stringify(value));} catch {setStorageWarning('Browser storage is unavailable. Save your ticket ID and recovery key before leaving.');}
    setCredential(value);
  }
  async function register(e:React.FormEvent) {
    e.preventDefault();setBusy(true);setError('');
    try {const data = await api<{ticket:Ticket;accessToken:string}>('register', {name,email});setTicket(data.ticket);remember({ticketId:data.ticket.ticketId, accessToken:data.accessToken});setConnected(true);}
    catch(err) {setError((err as Error).message);}finally {setBusy(false);}
  }
  async function restore(e:React.FormEvent) {
    e.preventDefault();setBusy(true);setError('');
    try {const value = {ticketId:ticketId.trim().toUpperCase(),accessToken:accessToken.trim()};const data=await api<{ticket:Ticket}>('ticket',value);setTicket(data.ticket);remember(value);setConnected(true);}
    catch(err) {setError((err as Error).message);}finally {setBusy(false);}
  }
  function download() {
    if (!ticket || !credential) return;
    const blob=new Blob([`GateSync ticket\nName: ${ticket.name}\nTicket ID: ${ticket.ticketId}\nRecovery key: ${credential.accessToken}\nOpen ${location.origin}${location.pathname}#/attendee and choose Open a saved ticket.\nKeep the recovery key private.\n`], {type:'text/plain'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='GateSync-ticket.txt';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <>
    <h1>{credential ? 'Your ticket. Ready to go.' : 'Your next great entrance.'}</h1>
    <p className="text-muted">Register, present your ticket, and see your entry status update automatically.</p>
    {error && <p role="alert" className="error-message">{error}</p>}
    {storageWarning && <p role="alert">{storageWarning}</p>}
    {credential ? <>
      <p role="status" className="live-connection">{connected ? 'Connected · Updates automatically' : 'Disconnected · Last known status only'}</p>
      {ticket && <article className="card live-ticket"><p className="live-eyebrow">ADMIT ONE</p><h2>{ticket.name}</h2><QRCodeSVG value={ticket.ticketId} size={220} marginSize={4}/><code>{ticket.ticketId}</code><Status ticket={ticket}/><div className="live-actions"><button className="btn btn-primary" onClick={download}>Save ticket details</button><button className="btn btn-secondary" onClick={() => window.print()}>Print ticket</button></div><details><summary>Recovery key</summary><p>Keep this private. Use it with your ticket ID to open your ticket on another device.</p><code>{credential.accessToken}</code></details></article>}
      <button className="btn btn-secondary" onClick={() => {try {localStorage.removeItem('gatesync-ticket');} catch {/* Already shown storage guidance. */}setCredential(null);setTicket(null);setError('');setConnected(false);}}>Use another ticket</button>
    </> : <>
      <form className="card live-form" onSubmit={register}><h2>Register for the event</h2><label>Full name<input className="input" value={name} onChange={e=>setName(e.target.value)} required maxLength={100} autoComplete="name"/></label><label>Email address<input className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254} autoComplete="email"/></label><button className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : 'Register & get my ticket'}</button></form>
      <details className="card"><summary>Open a saved ticket</summary><form className="live-form" onSubmit={restore}><label>Ticket ID<input className="input" value={ticketId} onChange={e=>setTicketId(e.target.value)} required maxLength={64}/></label><label>Recovery key<input className="input" type="password" value={accessToken} onChange={e=>setAccessToken(e.target.value)} required maxLength={100}/></label><button className="btn btn-secondary" disabled={busy}>Open my ticket</button></form></details>
    </>}
  </>;
}
function AdminPortal() {
  const [signedIn,setSignedIn]=useState(false), [password,setPassword]=useState('');
  const [tickets,setTickets]=useState<Ticket[]>([]), [error,setError]=useState(''), [connected,setConnected]=useState(false);
  const [query,setQuery]=useState(''), [gateName,setGateName]=useState('Main gate'), [scan,setScan]=useState(false);
  const [busy,setBusy]=useState(false), [result,setResult]=useState<{ticket:Ticket;alreadyCheckedIn:boolean}|null>(null);
  const checking=useRef(false);
  const active=useRef(true);
  const refresh=useCallback(async () => {
    try {const data=await api<{tickets:Ticket[]}>('admin/tickets');if(!active.current)return;setTickets(data.tickets);setSignedIn(true);setConnected(true);}
    catch(err) {if(!active.current)return;setConnected(false);if(err instanceof ApiError && err.status===401) setSignedIn(false);}
  }, []);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  useRefresh(refresh);
  async function login(e:React.FormEvent) {
    e.preventDefault();setBusy(true);setError('');
    try {await api('admin/login',{password});active.current=true;setPassword('');await refresh();}catch(err) {setError((err as Error).message);}finally {setBusy(false);}
  }
  async function checkIn(ticketId:string) {
    if(checking.current)return;checking.current=true;setBusy(true);setError('');setResult(null);
    try {const data=await api<{ticket:Ticket;alreadyCheckedIn:boolean}>('admin/checkin',{ticketId,gateName});if(!active.current)return;setResult(data);setScan(false);await refresh();}
    catch(err) {if(active.current)setError((err as Error).message);}finally {checking.current=false;if(active.current)setBusy(false);}
  }
  function exportRoster() {
    const fields=['ticketId','name','email','registeredAt','checkedInAt','gateName'] as const;
    const quote=(value:unknown)=>{let text=String(value??'');if(/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
    const csv=[fields.join(','),...tickets.map(t=>fields.map(k=>quote(t[k])).join(','))].join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='GateSync-attendance.csv';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  if(!signedIn)return <><h1>Run the door.</h1><p className="text-muted">Sign in to manage registration, scan tickets and track attendance.</p><form className="card live-form" onSubmit={login}><label>Admin password<input className="input" type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label><button className="btn btn-primary" disabled={busy}>Sign in</button></form>{error&&<p role="alert" className="error-message">{error}</p>}</>;
  const filtered=tickets.filter(t=>`${t.name} ${t.email} ${t.ticketId}`.toLowerCase().includes(query.toLowerCase()));
  return <><div className="live-heading"><h1>The whole event. In sync.</h1><button className="btn btn-secondary" onClick={async()=>{try{active.current=false;await api('admin/logout',{});setSignedIn(false);setTickets([]);setResult(null);setScan(false);}catch(err){active.current=true;setError((err as Error).message);}}}>Sign out</button></div><p role="status" className="live-connection">{connected?'Connected · Updates automatically':'Disconnected · Reconnecting; counts may be out of date'}</p>
    <div className="live-stats"><article className="card"><strong>{tickets.length}</strong><span>Registered</span></article><article className="card"><strong>{tickets.filter(t=>t.checkedInAt).length}</strong><span>Checked in</span></article><article className="card"><strong>{tickets.filter(t=>!t.checkedInAt).length}</strong><span>Expected</span></article></div>
    <section className="card live-form"><label>Gate name<input className="input" value={gateName} onChange={e=>setGateName(e.target.value)} maxLength={50}/></label><button className="btn btn-primary" disabled={busy||!gateName.trim()} onClick={()=>{setResult(null);setScan(!scan);}}>{scan?'Close scanner':'Scan / enter ticket ID'}</button><p className="text-muted">A valid scan checks the guest in immediately. You can also search the list and check them in manually.</p></section>
    {scan&&<QRScanPanel onTicketFound={id=>void checkIn(id)}/>}
    {error&&<p role="alert" className="error-message">{error}</p>}
    {result&&<div role="status" className="card"><h2>{result.alreadyCheckedIn?'Already checked in':'Check-in successful'}</h2><p>{result.ticket.name}</p><Status ticket={result.ticket}/></div>}
    <section className="card live-roster"><div className="live-heading"><h2>Guest list</h2><button className="btn btn-secondary" onClick={exportRoster}>Export CSV</button></div><label>Search name, email or ticket<input className="input" type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="live-table"><table><thead><tr><th>Guest</th><th>Ticket</th><th>Entry</th><th>Action</th></tr></thead><tbody>{filtered.map(t=><tr key={t.ticketId}><td><strong>{t.name}</strong><small>{t.email}</small></td><td><code>{t.ticketId}</code></td><td>{t.checkedInAt?<><strong>Checked in</strong><small>{t.gateName} · {new Date(t.checkedInAt).toLocaleTimeString()}</small></>:'Awaiting entry'}</td><td><button className="btn btn-secondary" disabled={busy||!!t.checkedInAt||!gateName.trim()} onClick={()=>void checkIn(t.ticketId)}>{t.checkedInAt?'Admitted':'Check in'}</button></td></tr>)}</tbody></table></div>{!filtered.length&&<p className="text-muted">{tickets.length?'No matching guests.':'No registrations yet. Share the attendee page to get started.'}</p>}</section>
  </>;
}
