import { Header } from './Header.jsx';

// Traducción directa de la plantilla <x-dc> original a JSX.
// V = lo que devuelve renderVals().
const Ico = {
  ejemplo: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"></path></svg>,
  reporte: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h9l4 4v14H6z"></path><path d="M9 12h7M9 16h7M9 8h3"></path></svg>,
  borrar: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"></path></svg>,
  x: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg>,
  mas: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14"></path></svg>,
  bajar: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"></path></svg>,
  copiar: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"></path></svg>
};

function Campo({ f, conHint }) {
  return (
    <div className="f">
      <label className="q" htmlFor={f.id}>{f.label}</label>
      {f.hasSmall && <small>{f.small}</small>}
      {conHint && f.hasHint && <div className="ag"><b>Según tus tipos de innovación, puedes cambiar:</b>{f.hint}</div>}
      <textarea id={f.id} rows={3} placeholder={f.ph} value={f.v} onChange={f.on}></textarea>
      <div className="mej"><button className="btn b-ye b-sm" type="button" onClick={f.mej}>Mejorar</button></div>
      {f.hasNota && <div className="nota">{f.nota}</div>}
    </div>
  );
}

function FilaPlan({ r }) {
  return (
    <div>
      <div className="tr">
        <div className="a">{r.act}</div><div className="b">{r.resp}</div><div className="c">{r.plazo}</div><div className="e">{r.ent}</div><div className="o">{r.org}</div>
        <div className="x acc">
          {r.mine && <button className="mini" type="button" onClick={r.editar}>Editar</button>}
          {r.fija && <span className="fijo">Recomendación fija</span>}
        </div>
      </div>
    </div>
  );
}

export default function ConstructorView({ V, cargado }) {
  return (
    <div>
      <Header>
        <div className="acts">
          <button className="btn b-ye" type="button" onClick={V.cargarEjemplo}>{Ico.ejemplo}Cargar ejemplo</button>
          <button className="btn b-wh" type="button" onClick={V.verReporte}>{Ico.reporte}Generar reporte</button>
          <button className="btn b-gh" type="button" onClick={V.pedirLimpiar}>{Ico.borrar}Limpiar todo</button>
        </div>
        {V.confirmar && (
          <div className="cbox" role="alertdialog" aria-label="Confirmar borrado">
            <div className="hd"><h2>¿Borrar todo?</h2></div>
            <div className="bd">
              <p>Se empezará una ficha nueva en blanco. La ficha actual queda guardada para el programa, pero ya no podrás editarla desde aquí.</p>
              <div className="acts">
                <button className="btn b-or" type="button" onClick={V.limpiar}>Sí, empezar de nuevo</button>
                <button className="btn b-ol" type="button" onClick={V.cancelarLimpiar}>Cancelar</button>
              </div>
            </div>
          </div>
        )}
      </Header>

      {!cargado ? <div className="cargando">Cargando tu ficha…</div> : <>
      <section className="prog">
        <div className="wrap">
          <div className="pline">
            <b>{V.pct} % · {V.hechos} de 4 pasos completos</b>
            <span className="saved"><i className={V.syncCls}></i><span>{V.guardado}</span></span>
          </div>
          <div className="track" role="progressbar" aria-label="Avance de los 4 pasos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={V.pct}><div className="fill" style={{ width: V.pct + '%' }}></div></div>
          <nav className="tabs" aria-label="Pasos">
            {V.pasos.map((p) => (
              <button key={p.txt} className={p.cls} type="button" onClick={p.ir}><span className="n">{p.n}</span>{p.txt}</button>
            ))}
          </nav>
        </div>
      </section>

      <div className="wrap main">

        {V.s1 && (
          <section className="step s1">
            <div className="sh"><div className="k">Paso 1 de 4</div><h2>Reto y objetivo de innovación</h2><div className="p">(¿qué quieres transformar?)</div></div>
            <div className="sb">
              <p className="intro">Piensa en una sola cosa que hoy te frena. Entre más concreta, más fácil será probar una solución.</p>
              <div className="two">
                <div className="f">
                  <label className="q" htmlFor="f-empresa">Nombre de tu empresa</label>
                  <input id="f-empresa" className="in" type="text" autoComplete="organization" placeholder="Ej.: Mermeladas La Vereda" value={V.empresa} onChange={V.onEmpresa} />
                </div>
                <div className="f">
                  <label className="q" htmlFor="f-codigo">Código del programa</label>
                  <input id="f-codigo" className="in" type="text" autoComplete="off" placeholder="El código que te asignó el programa" value={V.codigo} onChange={V.onCodigo} />
                </div>
              </div>
              <div className="f">
                <label className="q" htmlFor="f-correo">Correo electrónico de contacto</label>
                <small>Para que el programa pueda escribirte sobre tu prueba de innovación.</small>
                <input id="f-correo" className="in" type="email" autoComplete="email" inputMode="email" placeholder="tucorreo@ejemplo.com" value={V.correo} onChange={V.onCorreo} aria-invalid={V.correoMal} aria-describedby="f-correo-err" style={{ maxWidth: 560 }} />
                {V.correoMal && <div id="f-correo-err" className="nota">Revisa el correo: parece incompleto (ejemplo: nombre@dominio.com).</div>}
              </div>
              {V.f1.map((f) => <Campo key={f.id} f={f} />)}
              <div className="f">
                <span className="q">¿Qué tipo de innovación es?</span>
                <small>Los 10 tipos de Doblin/Keeley. Elige hasta 3 y cámbialos cuando quieras.</small>
                <div className="types" role="group" aria-label="Tipos de innovación">
                  {V.tipos.map((t) => <button key={t.txt} className={t.cls} type="button" aria-pressed={t.pr} onClick={t.pick}>{t.txt}</button>)}
                </div>
                <p className="tinfo">{V.tiposInfo}</p>
                {V.tiposSel.map((s) => <div key={s.n} className="ag"><b>{s.n}</b>{s.x}</div>)}
              </div>
            </div>
          </section>
        )}

        {V.s2 && (
          <section className="step s2">
            <div className="sh"><div className="k">Paso 2 de 4</div><h2>Solución frugal y adaptación local</h2><div className="p">(hacer más con lo que hay cerca)</div></div>
            <div className="sb">
              <p className="intro">Una solución frugal es un cambio pequeño, barato y fácil de probar, que aprovecha recursos de tu zona.</p>
              {V.f2.map((f) => <Campo key={f.id} f={f} conHint />)}
              <div className="agent">
                <h3>Agente Asesor</h3>
                <p className="hora">{V.agenteHora}</p>
                {V.agente.map((a) => <div key={a.t} className="ag"><b>{a.t}</b>{a.x}</div>)}
                <div className="acts"><button className="btn b-gr" type="button" onClick={V.actualizarAgente}>Actualizar análisis del agente</button></div>
              </div>
            </div>
          </section>
        )}

        {V.s3 && (
          <section className="step s3 t">
            <div className="sh"><div className="k">Paso 3 de 4</div><h2>Micro-plan de prueba piloto</h2><div className="p">(quién hace qué y en cuánto tiempo)</div></div>
            <div className="sb">
              <p className="intro">Escribe de 3 a 6 tareas concretas. Cada una con una persona responsable y los días que tomará.</p>
              <div className="rh" aria-hidden="true"><span></span><span>Tarea a realizar</span><span>Responsable</span><span>Días</span><span></span></div>
              {V.tareas.map((t) => (
                <div className="row" key={t.key}>
                  <span className="num">{t.n}</span>
                  <label><span className="ml">Tarea a realizar</span><input className="in" type="text" aria-label="Tarea" placeholder="Ej.: Conseguir 50 frascos" value={t.t} onChange={t.onT} /></label>
                  <label><span className="ml">Responsable</span><input className="in" type="text" aria-label="Responsable" placeholder="Nombre" value={t.r} onChange={t.onR} /></label>
                  <label><span className="ml">Días</span><input className="in r" type="number" min="0" aria-label="Días" placeholder="0" value={t.d} onChange={t.onD} /></label>
                  <button className="del" type="button" aria-label="Quitar tarea" onClick={t.del}>{Ico.x}<span>Quitar</span></button>
                </div>
              ))}
              <div className="addl"><button className="btn b-or" type="button" disabled={V.noAddT} onClick={V.addT}>{Ico.mas}Agregar tarea</button><span className="hint">Máximo 6 tareas.</span></div>
              <div className="tot y"><span>Total de días estimados de la prueba</span><strong>{V.totalDias} días</strong></div>
            </div>
          </section>
        )}

        {V.s4 && (
          <section className="step s4 c">
            <div className="sh"><div className="k">Paso 4 de 4</div><h2>Presupuesto mínimo y viabilidad</h2><div className="p">(cuánto cuesta y si está lista)</div></div>
            <div className="sb">
              <p className="intro">Anota solo lo indispensable para la prueba. Escribe el valor en pesos, sin puntos ni comas.</p>
              <div className="rh" aria-hidden="true"><span></span><span>Concepto</span><span style={{ textAlign: 'right' }}>Costo estimado (COP)</span><span></span></div>
              {V.rubros.map((r) => (
                <div className="row" key={r.key}>
                  <span className="num">{r.n}</span>
                  <label><span className="ml">Concepto</span><input className="in" type="text" aria-label="Concepto" placeholder="Ej.: Cajas de cartón" value={r.c} onChange={r.onC} /></label>
                  <label><span className="ml">Costo estimado (COP)</span><input className="in r" type="number" min="0" aria-label="Costo en pesos" placeholder="0" value={r.v} onChange={r.onV} /></label>
                  <button className="del" type="button" aria-label="Quitar concepto" onClick={r.del}>{Ico.x}<span>Quitar</span></button>
                </div>
              ))}
              <div className="addl"><button className="btn b-or" type="button" onClick={V.addR}>{Ico.mas}Agregar costo</button></div>
              <div className="tot g"><span>Costo total estimado</span><strong>{V.totalCosto}</strong></div>

              <div className="f" style={{ marginTop: 30 }}>
                <label className="q" htmlFor="f-fuente">¿De dónde saldrán los recursos para esta prueba?</label>
                <div className="chips">
                  {V.chips.map((ch) => <button key={ch.txt} className="chip" type="button" onClick={ch.add}>{ch.txt}</button>)}
                </div>
                <textarea id="f-fuente" rows={2} placeholder="Ej.: Recursos propios y reinversión de ventas." value={V.fuente} onChange={V.onFuente}></textarea>
              </div>

              <div className="sem" aria-live="polite">
                <div className="light" aria-hidden="true"><div className={V.lR}></div><div className={V.lY}></div><div className={V.lG}></div></div>
                <div>
                  <h3>Semáforo de viabilidad: {V.semTxt}</h3>
                  <div className={V.msgCls}>{V.semMsg}</div>
                  <div className="checks">
                    {V.checks.map((c) => <div key={c.txt} className="chk"><span className={c.ic} aria-hidden="true">{c.sym}</span><span><b>{c.est}:</b> {c.txt}</span></div>)}
                  </div>
                  <p className="rules"><b>Cómo se calcula:</b> verde = 4 de 4 revisiones listas · amarillo = 2 o 3 · rojo = 0 o 1.</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {V.enPasos && (
          <div className="nav">
            <button className="btn b-ol" type="button" disabled={V.noPrev} onClick={V.prev}>← Anterior</button>
            <button className="btn b-or" type="button" onClick={V.next}>{V.nextTxt}</button>
          </div>
        )}

        {V.s5 && (
          <section className="step solo s2 rep">
            <div className="sh"><div className="k">Reporte final</div><h2>Ficha de micro-innovación</h2><div className="p">(resumen, plan de trabajo y primeras acciones)</div></div>
            <div className="sb">
              <div className="acts">
                <button className="btn b-ol" type="button" onClick={V.volver}>Volver a editar</button>
              </div>
              <p className="intro" style={{ margin: '18px 0 0' }}>Antes de exportar puedes editar lo que escribiste. Las recomendaciones del plan y las acciones finales son fijas.</p>

              <div className="sech"><h3>1. Resumen ejecutivo</h3></div>
              {V.resumen.map((r) => (
                <div className="kv" key={r.key}>
                  <div className="kvr">
                    <div className="kvt"><b>{r.k}</b><span>{r.v}</span></div>
                    <div className="acc"><button className="mini" type="button" onClick={r.editar}>Editar</button></div>
                  </div>
                </div>
              ))}
              <div className={V.msgCls} style={{ marginTop: 16 }}>Semáforo de viabilidad: {V.semTxt}. {V.semMsg}</div>

              <div className="sech"><h3>2. Plan de trabajo recomendado (30 a 60 días)</h3></div>
              {V.pasaDe60 && <div className="warn">Tus tareas suman más de 60 días. Piensa en reducir el alcance de la prueba.</div>}
              <div className="scroll">
                <div className="tb">
                  <div className="tr th"><div className="a">Actividad</div><div className="b">Responsable</div><div className="c">Plazo</div><div className="e">Entregable o indicador</div><div className="o">Origen</div><div className="x">Editar tus tareas</div></div>
                  <div className="hz">Días 1 a 30: Validación y prototipo inicial</div>
                  {V.h1.map((r) => <FilaPlan key={r.key} r={r} />)}
                  <div className="hz two">Días 31 a 60: Ajuste, prueba piloto y escalamiento inicial</div>
                  {V.h2.map((r) => <FilaPlan key={r.key} r={r} />)}
                </div>
              </div>

              <div className="manana">
                <h3>¿Qué puedes hacer desde mañana?</h3>
                {V.mananaCargando && <p className="ia-nota" role="status">Preparando recomendaciones a la medida de tu ficha…</p>}
                {V.mananaIA && <p className="ia-nota">Recomendaciones generadas con IA a partir de tu ficha. Revísalas antes de actuar.</p>}
                <ol>
                  {V.manana.map((m) => <li key={m.key}>{m.x}</li>)}
                </ol>
              </div>
              <div className="fin">
                <h3>Para terminar, descarga tu ficha</h3>
                <p>Guarda el reporte en tu equipo o copia el resumen para compartirlo. Al descargar el PDF, se guarda una copia para el programa.</p>
                <div className="acts">
                  <button className="btn b-or" type="button" onClick={V.descargarPdf}>{Ico.bajar}Descargar reporte en PDF</button>
                  <button className="btn b-or" type="button" onClick={V.descargar}>{Ico.bajar}Descargar ficha (.TXT)</button>
                  <button className="btn b-gr" type="button" onClick={V.copiar}>{Ico.copiar}{V.copiarTxt}</button>
                </div>
                {V.hayNota && <div className="nota" role="status">{V.dlNota}</div>}
                {V.driveNota && <div className="nota" role="status">{V.driveNota}</div>}
              </div>
              <div className="acts" style={{ marginTop: 22 }}>
                <button className="btn b-ol" type="button" onClick={V.volver4}>← Volver al Paso 4</button>
              </div>
            </div>
          </section>
        )}
      </div>
      </>}
    </div>
  );
}
