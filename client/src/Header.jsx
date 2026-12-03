import { useState } from 'react';

// Cabecera verde con el logo. El logo se lee de /logo.jpg (archivo client/public/logo.jpg).
// Si no existe, se muestra el texto "Futuro Rural".
export function Header({ children }) {
  const [sinLogo, setSinLogo] = useState(false);
  return (
    <header className="top">
      <div className="arc" aria-hidden="true"></div>
      <div className="badge">
        {sinLogo ? 'Futuro Rural' : <img src="/logo.jpg" alt="Logo de Futuro Rural" onError={() => setSinLogo(true)} />}
      </div>
      <div className="dot" aria-hidden="true"></div>
      <div className="wrap">
        <h1>Constructor Express de Micro-Innovación</h1>
        <p className="sub">(Arma tu prueba de innovación en pequeña escala paso a paso)</p>
        {children}
      </div>
    </header>
  );
}
