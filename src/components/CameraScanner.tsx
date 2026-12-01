import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
let nextId = 0;
export default function CameraScanner({onResult}: {onResult: (text: string) => void}) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  const [id] = useState(() => `camera-${++nextId}`);
  const callback = useRef(onResult);
  callback.current = onResult;
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    const scanner = new Html5Qrcode(id);
    const stop = async () => {
      try { if (scanner.isScanning) await scanner.stop(); } catch { /* already stopped */ }
      try { scanner.clear(); } catch { /* reader already removed */ }
    };
    const starting = scanner.start({facingMode: 'environment'}, {fps: 8, qrbox: {width: 240, height: 240}}, text => { if (!disposed) callback.current(text); }, () => {});
    void starting.then(() => { if (disposed) void stop(); }).catch(() => {
      if (!disposed) { setError('Camera unavailable or permission denied. Use manual entry or file exchange.'); setActive(false); }
    });
    return () => { disposed = true; void starting.then(stop).catch(() => {}); };
  }, [active, id]);
  return <div className="camera-panel">
    <div id={id} />
    {error && <p role="alert" className="error-message">{error}</p>}
    <button className="btn btn-secondary" onClick={() => {setError(''); setActive(!active);}}>{active ? 'Stop camera' : 'Start camera'}</button>
  </div>;
}
