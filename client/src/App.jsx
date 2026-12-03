import { useEffect, useState } from 'react';
import Constructor from './Constructor.jsx';
import { Header } from './Header.jsx';

export default function App() {
  const [yo, setYo] = useState(undefined); // undefined = cargando, null = sin sesión

  useEffect(() => {
    fetch('/api/yo', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setYo, () => setYo(null));
  }, []);

  const salir = async () => {
    await fetch('/api/auth/salir', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    setYo(null);
  };

  if (yo === undefined) return <div className="cargando">Cargando…</div>;
  if (!yo) return <Login />;
  return <Constructor yo={yo} onSalir={salir} onSesionPerdida={() => setYo(null)} />;
}

function Login() {
  const [email, setEmail] = useState('');
  const [estado, setEstado] = useState({ t: '', ok: false, enviando: false, dev: '' });

  const enviar = async (e) => {
    e.preventDefault();
    setEstado({ t: '', ok: false, enviando: true, dev: '' });
    try {
      const r = await fetch('/api/auth/solicitar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setEstado({ t: j.error || 'No se pudo enviar el enlace.', ok: false, enviando: false, dev: '' });
      setEstado({ t: 'Listo. Te enviamos un enlace de acceso a ' + email.trim() + '. Ábrelo para entrar. Si no llega en 2 minutos, revisa la carpeta de spam.', ok: true, enviando: false, dev: j.enlaceDev || '' });
    } catch {
      setEstado({ t: 'No hay conexión. Revisa tu internet e intenta de nuevo.', ok: false, enviando: false, dev: '' });
    }
  };

  return (
    <div>
      <Header />
      <div className="wrap">
        <form className="login-card" onSubmit={enviar}>
          <div className="hd"><h2>Entra con tu correo</h2></div>
          <div className="bd">
            <p>Te enviaremos un enlace para entrar sin contraseña. Tu avance se guarda en línea y puedes seguir desde cualquier equipo.</p>
            <label className="q" htmlFor="login-email">Correo electrónico</label>
            <input id="login-email" className="in" type="email" autoComplete="email" required placeholder="tucorreo@ejemplo.com"
              value={email} onChange={(e) => setEmail(e.target.value)} />
            <div className="acts">
              <button className="btn b-or" type="submit" disabled={estado.enviando}>{estado.enviando ? 'Enviando…' : 'Enviarme el enlace'}</button>
            </div>
            {estado.t && <div className={estado.ok ? 'ok' : 'bad'} role="status">{estado.t}</div>}
            {estado.dev && <p className="hint">Modo desarrollo (correo sin configurar): <a href={estado.dev}>entrar</a></p>}
          </div>
        </form>
      </div>
    </div>
  );
}
