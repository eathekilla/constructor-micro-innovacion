import { useEffect, useState } from 'react';
import Constructor from './Constructor.jsx';

// Acceso abierto: no hay inicio de sesión. La ficha se asocia a este navegador
// con una cookie, y se guarda en el servidor desde el primer cambio.
export default function App() {
  const [yo, setYo] = useState(undefined);

  useEffect(() => {
    fetch('/api/yo', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : { drive: false }))
      .then(setYo, () => setYo({ drive: false }));
  }, []);

  if (yo === undefined) return <div className="cargando">Cargando…</div>;
  return <Constructor yo={yo} />;
}
