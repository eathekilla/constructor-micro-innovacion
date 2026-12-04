import React from 'react';
import ConstructorView from './View.jsx';

// Lógica original del artifact "Constructor Express de Micro-Innovación", adaptada
// a React. renderVals() se conserva tal cual; render() reemplaza la plantilla DC.
export default class Constructor extends React.Component {
  constructor(props) {
    super(props);
    this.state = { step: 1, d: {}, tareas: [{ id: 1, t: '', r: '', d: '' }], rubros: [{ id: 1, c: '', v: '' }], orig: {}, notas: {}, ocultos: {}, edits: {}, delKey: '', editKey: '', nid: 2, savedAt: '', copied: false, confirm: false, agentTs: '', cargado: false, sync: 'ok' };
  }
  componentDidMount() {
    try {
      fetch('/logo.jpg').then((r) => r.ok ? r.arrayBuffer() : null).then((b) => {
        if (!b) return;
        const u = new Uint8Array(b); let t = '';
        for (let i = 0; i < u.length; i++) t += String.fromCharCode(u[i]);
        if (u[0] === 255 && u[1] === 216) { this.logoJpg = t; this.logoInfo = this.jpgInfo(u); }
      }).catch(() => {});
    } catch (e) {}
    // Copia local por si se pierde la conexión
    let local = null;
    try { const raw = localStorage.getItem('cemi_v1'); if (raw) local = JSON.parse(raw); } catch (e) {}
    fetch('/api/ficha', { credentials: 'same-origin' }).then((r) => {
      return r.ok ? r.json() : Promise.reject(new Error('http ' + r.status));
    }).then((j) => {
      if (!j) return;
      if (j.datos) this.setState({ ...j.datos, cargado: true });
      else if (local) { this.setState({ ...local, cargado: true }); setTimeout(() => this.persist(), 0); } // migra lo que había en el navegador
      else this.setState({ cargado: true });
    }).catch(() => {
      if (local) this.setState(local);
      this.setState({ cargado: true, sync: 'err' });
    });
  }
  componentWillUnmount() { clearTimeout(this.tGuardar); }
  componentDidUpdate() { if (this.state.step === 5 && this.state.cargado) this.pedirIA(); }
  // Recomendaciones "desde mañana" con IA (si el servidor la tiene configurada); si falla quedan las de reglas.
  firmaIA() { const { d, tareas, rubros } = this.state; return JSON.stringify([d, tareas, rubros]); }
  pedirIA() {
    if (!this.props.yo?.ia) return;
    const firma = this.firmaIA(), ia = this.state.ia;
    if (ia && ia.firma === firma) return; // ya pedida para estos datos (lista, en curso o fallida)
    const { d, tareas, rubros } = this.state;
    this.setState({ ia: { firma, estado: 'cargando', acciones: null } });
    fetch('/api/ia/manana', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datos: { d, tareas, rubros } }) })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error('http ' + r.status)))
      .then((j) => { if (this.state.ia?.firma === firma) this.setState({ ia: { firma, estado: 'ok', acciones: Array.isArray(j.acciones) ? j.acciones : null } }); })
      .catch(() => { if (this.state.ia?.firma === firma) this.setState({ ia: { firma, estado: 'err', acciones: null } }); });
  }
  // Dimensiones y canales de un JPG (marcador SOF), para incrustarlo en el PDF.
  jpgInfo(u) {
    let i = 2;
    while (i + 9 < u.length) {
      if (u[i] !== 255) { i++; continue; }
      const m = u[i + 1], len = (u[i + 2] << 8) | u[i + 3];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: (u[i + 5] << 8) | u[i + 6], w: (u[i + 7] << 8) | u[i + 8], c: u[i + 9] };
      i += 2 + len;
    }
    return null;
  }
  upd(p) { this.setState(p); setTimeout(() => this.persist(), 0); }
  persist() {
    const { d, tareas, rubros, orig, notas, step, nid, ocultos, edits } = this.state;
    const datos = { d, tareas, rubros, orig, notas, step, nid, ocultos, edits };
    try { localStorage.setItem('cemi_v1', JSON.stringify(datos)); } catch (e) {}
    if (!this.state.cargado) return; // no pisar la ficha guardada antes de cargarla
    this.setState({ sync: 'pend' });
    clearTimeout(this.tGuardar);
    this.tGuardar = setTimeout(() => this.guardarNube(), 700);
  }
  guardarNube() {
    if (this.guardando) { this.pendiente = true; return; } // uno a la vez (la primera vez crea la ficha)
    this.guardando = true; this.pendiente = false;
    const fin = () => { this.guardando = false; if (this.pendiente) this.guardarNube(); };
    const { d, tareas, rubros, orig, notas, step, nid, ocultos, edits } = this.state;
    const M = this.model();
    const body = { datos: { d, tareas, rubros, orig, notas, step, nid, ocultos, edits }, resumen: { empresa: this.cl(d.empresa), codigo: this.cl(d.codigo), correo: this.cl(d.correo), avance: M.pct, semaforo: M.semCls, totalCosto: M.total, totalDias: M.totalDias } };
    const n = (this.nGuardar = (this.nGuardar || 0) + 1);
    fetch('/api/ficha', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((r) => {
        if (!r.ok) throw new Error('http ' + r.status);
        if (n === this.nGuardar) this.setState({ sync: 'ok', savedAt: this.hora() });
        fin();
      })
      .catch(() => {
        fin();
        if (n !== this.nGuardar) return;
        this.setState({ sync: 'err' });
        clearTimeout(this.tGuardar);
        this.tGuardar = setTimeout(() => this.guardarNube(), 8000); // reintento
      });
  }
  hora() { return new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }); }
  cl(s) { return String(s || '').trim().replace(/[.\s]+$/, ''); }
  lo(s) { return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; }
  nm(x) { const n = parseFloat(String(x).replace(/[^\d.]/g, '')); return isNaN(n) ? 0 : n; }
  sh(s, n) { const t = this.cl(s); return t.length > (n || 90) ? t.slice(0, n || 90) + '…' : t; }
  smartOK(t) { t = this.cl(t); return t.length >= 25 && /\d/.test(t) && /(d[ií]as|semanas?|meses|\bmes\b|trimestre)/i.test(t) && !/\[/.test(t); }
  cuidadoCore(x) { return this.cl(String(x || '').replace(/^\s*antes de probar, revisar:\s*/i, '').replace(/\.?\s*dejar constancia de cada revisión\.?\s*$/i, '')); }
  cuidadoVago(x) { return /^(|no|no\s*s[eé]|no lo s[eé]|no estoy segur[oa]|ningun[oa]?|nada|ni idea|no aplica|n\/?a|no tengo|no hay|no conozco|[-?.]+)$/i.test(this.cuidadoCore(x)); }
  cuidadoSug() {
    const d = this.state.d;
    const ctx = [d.reto, d.objetivo, d.tipo, d.cambio, d.reemplazo, d.local].join(' ');
    const C = [
      [/(aliment|comida|mermelada|bebida|jugo|caf[eé]|queso|l[aá]cte|\bpan\b|dulce|salsa|miel|fruta|carne|cacao|chocolate|restaurante|cocina)/i, 'tu producto es un alimento', 'que los materiales y empaques sean aptos para alimentos, la limpieza y desinfección, y el rótulo con fecha de vencimiento'],
      [/(recicl|reutiliz|recuperad|segunda mano)/i, 'usarás material reciclado o reutilizado', 'que el material reciclado o reutilizado esté limpio, sin residuos ni bordes que corten, y que resista el uso'],
      [/(perr|gat[oa]s?\b|mascota|animal|ganado|gallina|cerdo)/i, 'tu producto es para animales', 'que los materiales no sean tóxicos ni tengan filos o piezas sueltas que puedan lastimar al animal'],
      [/(niñ|beb[eé]s?\b|juguete|infantil)/i, 'tu producto es para niñas y niños', 'que no tenga piezas pequeñas, filos ni materiales tóxicos'],
      [/(cosm[eé]tic|jab[oó]n|crema|champ[uú]|perfume)/i, 'es un producto de cuidado personal', 'los ingredientes permitidos, una prueba de alergia en poca piel y si requiere notificación sanitaria'],
      [/(el[eé]ctric|m[aá]quina|motor|soldad)/i, 'usarás máquinas o equipos', 'las protecciones de la máquina, la instalación eléctrica y que quien la opere sepa usarla'],
      [/(qu[ií]mic|pintura|pegante|barniz|solvente|fertiliz|abono|plaguicid)/i, 'usarás productos químicos', 'la ficha de seguridad del producto, la ventilación y el uso de guantes y tapabocas'],
      [/(proveedor|provedor|insumo)/i, 'cambiarás de proveedor o insumo', 'que el nuevo proveedor entregue ficha técnica o constancia de calidad y cumpla los tiempos de entrega'],
      [/(despach|env[ií]o|entrega|transport|domicilio|canal)/i, 'cambiarás la forma de entrega', 'que el producto llegue completo y en buen estado con la nueva forma de entrega'],
      [/(precio|cobro|suscripci|paquete|combo|modelo de ganancias)/i, 'cambiarás el precio o la forma de cobro', 'que el precio y las condiciones queden claros para el cliente antes de comprar'],
      [/(whatsapp|redes sociales|datos|digital|en l[ií]nea|p[aá]gina web|chatgpt|inteligencia artificial|\bia\b|aplicaci[oó]n)/i, 'usarás herramientas digitales o datos de clientes', 'el permiso de los clientes para usar sus datos y que la información publicada sea correcta'],
      [/(marca|logo|etiqueta)/i, 'cambiarás la marca o la imagen', 'que el nombre o la imagen no estén registrados por otra empresa']
    ];
    const hits = C.filter((c) => c[0].test(ctx)).slice(0, 3);
    const items = hits.map((h) => h[2]);
    if (items.length < 3) items.push('que el cambio no baje la calidad del producto frente a lo que entregas hoy');
    if (!hits.length) items.push('si el cambio necesita algún permiso, registro o etiqueta');
    return { items, senales: hits.map((h) => h[1]) };
  }
  imp(k, raw) {
    const t = this.cl(raw), l = this.lo(t);
    if (k === 'reto') {
      if (/^(hallar|transformar|oportunidad)/i.test(t)) return { text: raw, nota: 'Tu reto ya está planteado como innovación. Revisa que diga qué valor genera.' };
      const core = this.lo(t.replace(/^(necesito|quiero|debo|tengo que)\s+/i, ''));
      const B = [[/(costo|precio|caro|barato|sube|gasto)/i, 'se reduzcan los costos sin perder calidad'], [/(proveedor|depend|importad)/i, 'el negocio dependa menos de un solo proveedor'], [/(m[aá]quina|equipo|repar|arregl|da[ñn]ad)/i, 'la producción siga sin paradas'], [/(cliente|venta|vender|competencia)/i, 'el producto se diferencie y atraiga más clientes'], [/(empaque|envase|despacho|entrega)/i, 'el producto llegue mejor presentado al cliente']];
      const hits = B.filter((b) => b[0].test(t)).map((b) => b[1]).slice(0, 2);
      if (!hits.length) hits.push('el cliente reciba más valor');
      return { text: 'Hallar una alternativa distinta para ' + core + ', de modo que ' + hits.join(' y ') + '.', nota: 'Se conservó tu idea y se enfocó en lo que quieres lograr.' };
    }
    if (k === 'objetivo') {
      const e = t.length >= 25, m = /\d/.test(t), a = /(piloto|prueba|peque[ñn]a escala|\d+\s*(frascos|unidades|clientes|pedidos|kg|cajas))/i.test(t), r = /(costo|ventas|cliente|calidad|tiempo|dependen|ahorro|ingreso|margen|despacho|empaque|proveedor|eficien)/i.test(t), tm = /(d[ií]as|semanas?|meses|\bmes\b|trimestre)/i.test(t);
      let x = (/^[a-zñé]+(ar|er|ir)\b/i.test(t) ? '' : 'Lograr: ') + t;
      if (!m) x += '. Meta medible: [indica cuánto, por ejemplo un porcentaje o una cantidad]';
      if (!a) x += '. Prueba en pequeña escala: [indica con cuántas unidades o clientes]';
      if (!tm) x += '. Plazo: [indica en cuántos días o semanas]';
      const y = (v) => v ? 'Sí' : 'Falta completar';
      return { text: x + '.', nota: 'Revisión SMART de tu objetivo:\nEspecífico: ' + y(e) + '\nMedible: ' + y(m) + '\nAlcanzable (pequeña escala): ' + y(a) + '\nRelevante para el negocio: ' + y(r) + '\nCon tiempo definido: ' + y(tm) + (m && a && tm ? '' : '\nReemplaza lo que está entre [corchetes] con tus datos reales.') };
    }
    if (k === 'cambio') {
      const MK = ', a pequeña escala y con bajo costo';
      const dd = this.state.d, y = (v) => v ? 'Sí' : 'Falta completar';
      const base = t.replace(/^probar, en pequeña escala y con bajo costo:\s*/i, '');
      const nb = base.replace(/\[[^\]]*\]/g, '');
      const PZ = /((\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho)\s+(d[ií]as?|semanas?|mes(es)?)|quincena)/gi;
      const plazo = nb.search(PZ) >= 0, cant = /\d/.test(nb.replace(PZ, ''));
      const fin = /(para|con el fin de)\s+(comprobar|saber|ver|medir|reducir|bajar|mejorar|aumentar|conocer|validar)/i.test(nb);
      const verbo = /^[a-záéíóúñ]{2,}(ar|er|ir)\b/i.test(base);
      const pend = (x) => /\[/.test(x) ? '\nReemplaza lo que está entre [corchetes] con tus datos reales.' : '';
      if (base.indexOf(MK) >= 0) return { text: raw, nota: 'Tu cambio ya está redactado como una prueba concreta.\nCantidad de la prueba: ' + y(cant) + '\nDuración: ' + y(plazo) + '\nQué quieres comprobar: ' + y(fin) + pend(base) };
      const ctx = (dd.reto || '') + ' ' + (dd.objetivo || '');
      const P = [[/(costo|precio|caro|barato|gasto)/i, 'si se reducen los costos sin perder calidad'], [/(proveedor|depend|importad)/i, 'si el negocio depende menos de un solo proveedor'], [/(m[aá]quina|equipo|repar|arregl|da[ñn]ad)/i, 'si la producción sigue sin paradas'], [/(cliente|venta|vender|competencia)/i, 'si el producto atrae más clientes'], [/(empaque|envase|despacho|entrega)/i, 'si el producto llega mejor presentado al cliente']];
      const hit = (P.find((b) => b[0].test(ctx)) || [])[1];
      let x = verbo ? base.charAt(0).toUpperCase() + base.slice(1) : (/^que\s/i.test(base) ? 'Probar ' : 'Probar con ') + this.lo(base);
      x += MK;
      if (!cant) x += ', con [cuántas unidades o clientes]';
      if (!plazo) x += ', durante [cuántos días]';
      if (!fin) x += ', para comprobar ' + (hit || '[qué quieres comprobar: costo, tiempo, calidad u opinión del cliente]');
      x += '.';
      return { text: x, nota: 'Se reescribió tu idea como una prueba concreta. Un buen cambio dice qué harás, con cuánto, por cuánto tiempo y qué quieres comprobar.\nAcción clara al inicio: ' + (verbo ? 'Sí' : 'Se agregó') + '\nCantidad de la prueba: ' + y(cant) + '\nDuración: ' + y(plazo) + '\nQué quieres comprobar: ' + (fin ? 'Sí' : hit ? 'Se tomó de tu reto y objetivo' : 'Falta completar') + pend(x) };
    }
    if (k === 'cuidado' && this.cuidadoVago(raw)) {
      const g = this.cuidadoSug();
      return { text: 'Antes de probar, revisar: ' + g.items.join('; ') + '. Dejar constancia de cada revisión.', nota: (g.senales.length ? 'No indicaste un cuidado, así que se propone uno a partir de tus respuestas: ' + g.senales.join(', ') + '.' : 'No indicaste un cuidado y tus respuestas no dan pistas específicas, así que se propone uno general.') + '\nEs una propuesta. Ajústala a tu caso y confirma qué norma aplica a tu producto.' };
    }
    const R = {
      cambio: [/^probar/i, 'Probar, en pequeña escala y con bajo costo: ', 'Se planteó como una prueba pequeña y barata. Falta que diga cuánto y con quién.'],
      reemplazo: [/^(el aspecto|el insumo|reducir|simplificar|adaptar)/i, 'El aspecto que se va a reemplazar o adaptar es ', 'Se redactó como una frase clara que dice qué aspecto se cambia, según tus tipos de innovación.'],
      local: [/^(usar|utilizar)/i, 'Usar ', 'Se enfocó en un recurso de la zona que cumpla la misma función.'],
      cuidado: [/^antes de probar/i, 'Antes de probar, revisar: ', 'Se convirtió en una revisión concreta con evidencia (foto, ficha o permiso).']
    }[k];
    if (R[0].test(t)) return { text: raw, nota: 'Ya está bien redactado.' };
    const sel = (this.state.d.tipo || '').split('; ').filter(Boolean);
    let x = R[1] + l + (k === 'reemplazo' && sel.length ? ', dentro de la innovación en ' + sel.join(' y ').toLowerCase() : '') + (k === 'local' ? ', conseguido en la zona y de bajo costo, que cumpla la misma función' : '') + (k === 'cuidado' ? '. Dejar constancia de cada revisión' : '') + '.';
    return { text: x, nota: R[2] };
  }
  mejorar(k) {
    const S = this.state, t = S.d[k];
    if (!this.cl(t) && k !== 'cuidado') { this.upd({ notas: { ...S.notas, [k]: 'Escribe primero tu idea con tus palabras y luego pulsa Mejorar.' } }); return; }
    const r = this.imp(k, t);
    this.upd({ d: { ...S.d, [k]: r.text }, orig: { ...S.orig, [k]: S.orig[k] !== undefined ? S.orig[k] : t }, notas: { ...S.notas, [k]: r.nota }, agentTs: this.hora() });
  }
  setD(k, v) { this.upd({ d: { ...this.state.d, [k]: v } }); }
  setRow(list, id, k, v) { this.upd({ [list]: this.state[list].map((x) => x.id === id ? { ...x, [k]: v } : x) }); }
  agent() {
    const S = this.state, d = S.d, cl = this.cl.bind(this), sh = this.sh.bind(this);
    const names = { reto: 'el reto', objetivo: 'el objetivo', cambio: 'el cambio a probar', reemplazo: 'lo que quieres reemplazar', local: 'el recurso local', cuidado: 'el cuidado normativo' };
    const ch = Object.keys(S.orig).filter((k) => cl(S.orig[k]) !== cl(d[k]));
    const out = [];
    out.push({ t: 'Qué cambió', x: ch.length ? 'Reescribiste con ayuda de Mejorar: ' + ch.map((k) => names[k]).join(', ') + '. Tu idea original se mantiene dentro del texto nuevo.' : 'Aún no has aplicado mejoras. Escribe tus ideas y pulsa Mejorar en cada campo.' });
    if (cl(d.reemplazo) && cl(d.local)) out.push({ t: 'Qué mejora aporta', x: 'Pasas de depender de “' + sh(d.reemplazo, 70) + '” a probar “' + sh(d.local, 70) + '”. Eso apunta a bajar costos y ganar autonomía.' });
    else out.push({ t: 'Qué mejora aporta', x: 'Falta completar qué reemplazas y con qué recurso local para ver el beneficio real.' });
    const rs = [];
    if (this.cuidadoVago(d.cuidado)) { const g = this.cuidadoSug(); rs.push('No has definido el cuidado normativo, de calidad o de seguridad. Es el punto ciego más importante. ' + (g.senales.length ? 'Como ' + g.senales.join(', ') + ', conviene revisar: ' : 'Conviene revisar: ') + g.items.join('; ') + '. Pulsa Mejorar en ese campo para dejarlo escrito.'); }
    else rs.push('Ya nombraste un cuidado a revisar. Confirma que tienes evidencia (foto, ficha técnica o permiso) antes de vender.');
    rs.push('Valida con 3 a 5 clientes si aceptan el cambio. Ninguna mejora de costo sirve si no la aceptan.');
    const tc = S.rubros.reduce((s, r) => s + this.nm(r.v), 0);
    rs.push(tc > 0 ? 'Compara el costo de la prueba (' + this.cop(tc) + ') con lo que gastas hoy, para saber si el ahorro es real.' : 'Todavía no hay presupuesto: cuida el costo en el Paso 4.');
    out.push({ t: 'Riesgos o puntos ciegos pendientes', x: rs.join(' ') });
    const aj = [];
    if (/\[/.test(d.objetivo || '')) aj.push('completa lo que está entre [corchetes] en el objetivo');
    else if (cl(d.objetivo) && !this.smartOK(d.objetivo)) aj.push('agrega meta numérica y plazo al objetivo');
    if (!cl(d.objetivo)) aj.push('escribe el objetivo');
    if (/\[/.test(d.cambio || '')) aj.push('completa lo que está entre [corchetes] en el cambio que vas a probar');
    if (!cl(d.tipo)) aj.push('elige al menos un tipo de innovación en el Paso 1');
    if (!S.tareas.some((t) => cl(t.t))) aj.push('define al menos 3 tareas en el Paso 3');
    out.push({ t: 'Qué ajustar antes de ejecutar', x: aj.length ? 'Antes de empezar: ' + aj.join('; ') + '.' : 'Tus textos están listos para pasar al plan. Define quién hace qué y en cuántos días.' });
    return out;
  }
  cop(n) { return '$' + Math.round(n).toLocaleString('es-CO') + ' COP'; }
  model() {
    const S = this.state, d = S.d, cl = this.cl.bind(this), sh = this.sh.bind(this), nm = this.nm.bind(this);
    const oc = {}, ed = {};
    const tOk = S.tareas.filter((t) => cl(t.t) && cl(t.r) && nm(t.d) > 0);
    const totalDias = S.tareas.reduce((s, t) => s + nm(t.d), 0);
    const total = S.rubros.reduce((s, r) => s + nm(r.v), 0);
    const done = [cl(d.reto) && cl(d.objetivo), cl(d.cambio) && cl(d.reemplazo) && cl(d.local) && cl(d.cuidado), tOk.length > 0, total > 0 && cl(d.fuente)].map((x) => !!x);
    const pct = done.filter(Boolean).length * 25;
    const cs = [
      [!!(cl(d.reto) && this.smartOK(d.objetivo)), 'Reto definido y objetivo SMART (con meta numérica y plazo)'],
      [!!(cl(d.cambio) && cl(d.local)), 'Solución frugal y material local indicados'],
      [tOk.length > 0, 'Al menos una tarea con responsable y días'],
      [!!(total > 0 && cl(d.fuente)), 'Presupuesto calculado y fuente de recursos']
    ];
    const score = cs.filter((c) => c[0]).length;
    const semCls = score === 4 ? 'verde' : score >= 2 ? 'amarillo' : 'rojo';
    const faltan = cs.filter((c) => !c[0]).map((c) => c[1].toLowerCase());
    const semMsg = score === 4 ? 'Listo para probar en pequeña escala. Empieza por las acciones de mañana.' : 'Falta: ' + faltan.join('; ') + '.';
    const mk = (act, resp, plazo, ent, org, key) => ({ act: ed[key] || act, resp, plazo, ent, org, key });
    const h1 = [], h2 = [];
    let cur = 0;
    S.tareas.filter((t) => cl(t.t)).forEach((t) => {
      const s = cur, e = cur + Math.max(1, nm(t.d)); cur = e;
      (s < 30 ? h1 : h2).push(mk(cl(t.t), cl(t.r) || 'Por definir', 'Días ' + (s + 1) + ' a ' + e, 'Tarea cumplida y registrada (foto o nota)', 'Tu plan', 't' + t.id));
    });
    const RP = 'Responsable del proyecto', loc = sh(d.local, 60) || 'el material local elegido', obj = sh(d.objetivo, 80) || 'el objetivo definido';
    h1.push(mk('Validar la idea con 3 a 5 clientes en una conversación corta', RP, 'Días 1 a 7', 'Lista de comentarios y objeciones', 'Recomendado', 'rec0'));
    h1.push(mk('Conseguir muestra y precio de: ' + loc, RP, 'Días 1 a 10', 'Muestra y precio por unidad', 'Recomendado', 'rec1'));
    h1.push(mk('Hito día 30: versión de prueba lista y revisada con el cuidado definido', RP, 'Día 30', 'Prototipo y lista de cuidados revisada', 'Recomendado', 'rec2'));
    h2.push(mk('Hacer la prueba piloto en pequeña escala', RP, 'Días 31 a 50', 'Registro de resultados (cantidad, costo, comentarios)', 'Recomendado', 'rec3'));
    h2.push(mk('Comparar el resultado con el objetivo: ' + obj, RP, 'Días 51 a 55', 'Cifra de antes y después', 'Recomendado', 'rec4'));
    h2.push(mk('Decidir: ajustar, repetir o ampliar poco a poco', RP, 'Día 60', 'Decisión escrita y siguiente paso', 'Recomendado', 'rec5'));
    const ia = this.state.ia, iaOk = !!(ia && ia.estado === 'ok' && ia.acciones?.length && ia.firma === this.firmaIA());
    const manana = iaOk ? ia.acciones.map((x, i) => ({ key: 'ia' + i, x: String(x) })).filter((m) => !oc[m.key]) : [
      cl(d.objetivo) ? 'Escribe en una hoja esta meta y pégala donde la veas a diario: “' + sh(d.objetivo, 90) + '”.' : 'Escribe en una hoja la meta de tu prueba, con número y plazo.',
      'Pregunta a 3 clientes o conocidos qué opinan de este cambio: ' + (sh(d.cambio, 90) || 'tu idea de mejora') + '.',
      'Averigua precio y disponibilidad de ' + loc + '. Pide muestra o dos cotizaciones.',
      'Revisa hoy este cuidado y anota qué falta: ' + (sh(d.cuidado, 90) || 'normas, calidad y seguridad de tu producto') + '.'
    ].map((x, i) => ({ key: 'm' + i, x: ed['m' + i] || x })).filter((m) => !oc[m.key]);
    const V = (x) => cl(x) || 'Sin completar';
    const resumen = [
      { k: 'Empresa', v: V(d.empresa), step: 1 }, { k: 'Código del programa', v: V(d.codigo), step: 1 }, { k: 'Correo de contacto', v: V(d.correo), step: 1 },
      { k: 'Reto de innovación', v: V(d.reto), step: 1 }, { k: 'Objetivo SMART', v: V(d.objetivo), step: 1 }, { k: 'Tipos de innovación', v: V(d.tipo), step: 1 },
      { k: 'Solución frugal', v: V(d.cambio), step: 2 }, { k: 'Qué se reemplaza o adapta', v: V(d.reemplazo), step: 2 }, { k: 'Material o recurso local', v: V(d.local), step: 2 },
      { k: 'Cuidado a revisar', v: V(d.cuidado), step: 2 }, { k: 'Plan piloto', v: tOk.length + ' tarea(s) completas, ' + totalDias + ' días en total', step: 3 },
      { k: 'Presupuesto total', v: total > 0 ? this.cop(total) : 'Sin completar', step: 4 }, { k: 'Fuente de recursos', v: V(d.fuente), step: 4 }
    ].map((r, i) => ({ ...r, key: 'r' + i, canDel: (i >= 3 && i <= 9) || i === 12 })).filter((r) => !oc[r.key]);
    const H1 = h1.filter((r) => !oc[r.key]), H2 = h2.filter((r) => !oc[r.key]);
    const sec1 = true, sec2 = true, sec3 = true, nOc = Object.keys(oc).length;
    const rowTxt = (r) => '- ' + r.plazo + ' | ' + r.act + ' | ' + r.resp + ' | ' + r.ent;
    let L = ['FICHA DE MICRO-INNOVACIÓN', ''];
    if (sec1) L = L.concat(['RESUMEN EJECUTIVO'], resumen.map((r) => r.k + ': ' + r.v), ['Semáforo: ' + semCls.toUpperCase() + '. ' + semMsg, '']);
    if (sec2) L = L.concat(['PLAN DE TRABAJO (30 A 60 DÍAS)', 'Días 1 a 30: Validación y prototipo inicial'], H1.map(rowTxt), ['Días 31 a 60: Ajuste, prueba piloto y escalamiento inicial'], H2.map(rowTxt), ['']);
    if (sec3) L = L.concat(['¿QUÉ PUEDES HACER DESDE MAÑANA?'], manana.map((m, i) => (i + 1) + '. ' + m.x));
    const text = L.join('\n');
    return { done, pct, cs, semCls, semMsg, totalDias, total, h1: H1, h2: H2, manana, mananaIA: iaOk, resumen, text, pasa: totalDias > 60, sec1, sec2, sec3, nOc };
  }
  pdf(M) {
    const W = 595, H = 842, ML = 50, UW = 495, pages = [];
    let ops = [], y = H - 50;
    const np = () => { pages.push(ops.join('\n')); ops = []; y = H - 50; };
    const enc = (s) => String(s).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\xa0-\xff]/g, '').replace(/[\\()]/g, '\\$&');
    const wrap = (s, max) => { const out = []; let line = ''; String(s).split(/\s+/).forEach((w) => { if ((line + ' ' + w).trim().length > max) { if (line) out.push(line); while (w.length > max) { out.push(w.slice(0, max)); w = w.slice(max); } line = w; } else line = (line + ' ' + w).trim(); }); if (line) out.push(line); return out; };
    const add = (s, size, bold, ind, gap) => { size = size || 11; ind = ind || 0; const max = Math.floor((UW - ind) / (size * 0.52)); wrap(s, max).forEach((l) => { if (y < 60) np(); ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + (ML + ind) + ' ' + y.toFixed(1) + ' Td (' + enc(l) + ') Tj ET'); y -= size * 1.4; }); y -= gap || 0; };
    const bar = (s, rgb, tc) => { if (y < 80) np(); ops.push(rgb + ' rg ' + ML + ' ' + (y - 6).toFixed(1) + ' ' + UW + ' 22 re f'); ops.push(tc + ' rg BT /F2 12 Tf ' + (ML + 8) + ' ' + y.toFixed(1) + ' Td (' + enc(s) + ') Tj ET'); ops.push('0 g'); y -= 32; };
    const G = '0.04 0.36 0.29', A = '1 0.88 0.54';
    const LI = this.logoInfo;
    const logo = LI && LI.w && LI.h && [1, 3, 4].includes(LI.c) ? this.logoJpg || '' : '';
    if (logo) ops.push('q 44 0 0 44 ' + ML + ' 782 cm /Im1 Do Q');
    ops.push('0.03 0.44 0.25 rg BT /F2 17 Tf ' + (logo ? ML + 54 : ML) + ' 798 Td (Futuro Rural) Tj ET');
    ops.push('0 g');
    y = 760;
    bar('FICHA DE MICRO-INNOVACIÓN', G, '1 1 1');
    const dd = this.state.d, em = this.cl(dd.empresa), co = this.cl(dd.codigo), ce = this.cl(dd.correo);
    add('Constructor Express de Micro-Innovación' + (em ? ' · ' + em : '') + (co ? ' · Código ' + co : '') + (ce ? ' · ' + ce : ''), 10, false, 0, 6);
    if (M.sec1) {
    bar('1. RESUMEN EJECUTIVO', G, '1 1 1');
    M.resumen.forEach((r) => { add(r.k, 10, true, 0, 0); add(r.v, 11, false, 0, 5); });
    add('Semáforo de viabilidad: ' + M.semCls.toUpperCase() + '. ' + M.semMsg, 11, true, 0, 8);
    }
    if (M.sec2) {
    bar('2. PLAN DE TRABAJO (30 A 60 DÍAS)', G, '1 1 1');
    const rows = (hs, list) => { bar(hs, A, '0 0 0'); list.forEach((r) => { add(r.plazo + ' - ' + r.act, 10.5, true, 0, 0); add('Responsable: ' + r.resp + '. Entregable: ' + r.ent + ' (' + r.org + ')', 10, false, 12, 5); }); };
    rows('Días 1 a 30: Validación y prototipo inicial', M.h1);
    rows('Días 31 a 60: Ajuste, prueba piloto y escalamiento inicial', M.h2);
    }
    if (M.sec3) {
    bar('3. ¿QUÉ PUEDES HACER DESDE MAÑANA?', A, '0 0 0');
    M.manana.forEach((m, i) => add((i + 1) + '. ' + m.x, 11, false, 0, 4));
    }
    np();
    const N = pages.length;
    const objs = [null, '<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[' + pages.map((p, i) => (5 + 2 * i) + ' 0 R').join(' ') + ']/Count ' + N + '>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'];
    pages.forEach((p, i) => {
      const c = p + '\nBT /F1 9 Tf ' + (W / 2 - 40) + ' 30 Td (' + enc('Página ' + (i + 1) + ' de ' + N) + ') Tj ET';
      objs.push('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + W + ' ' + H + ']/Resources<</Font<</F1 3 0 R/F2 4 0 R>>' + (logo ? '/XObject<</Im1 ' + (5 + 2 * N) + ' 0 R>>' : '') + '>>/Contents ' + (6 + 2 * i) + ' 0 R>>');
      objs.push('<</Length ' + c.length + '>>\nstream\n' + c + '\nendstream');
    });
    if (logo) objs.push('<</Type/XObject/Subtype/Image/Width ' + LI.w + '/Height ' + LI.h + '/ColorSpace/' + { 1: 'DeviceGray', 3: 'DeviceRGB', 4: 'DeviceCMYK' }[LI.c] + (LI.c === 4 ? '/Decode[1 0 1 0 1 0 1 0]' : '') + '/BitsPerComponent 8/Filter/DCTDecode/Length ' + logo.length + '>>\nstream\n' + logo + '\nendstream');
    let out = '%PDF-1.4\n'; const off = [];
    for (let i = 1; i < objs.length; i++) { off[i] = out.length; out += i + ' 0 obj\n' + objs[i] + '\nendobj\n'; }
    const xr = out.length;
    out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n' + off.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<</Size ' + objs.length + '/Root 1 0 R>>\nstartxref\n' + xr + '\n%%EOF';
    const u = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255;
    const blob = new Blob([u], { type: 'application/pdf' });
    this.bajar('reporte-micro-innovacion.pdf', blob);
    this.subirDrive(blob);
  }
  subirDrive(blob) {
    if (!this.props.yo || !this.props.yo.drive) return;
    this.setState({ driveNota: 'Guardando una copia del reporte en Drive…' });
    // Asegura que la ficha (empresa, código) esté guardada antes, para nombrar la carpeta.
    clearTimeout(this.tGuardar);
    const { d, tareas, rubros, orig, notas, step, nid, ocultos, edits } = this.state;
    const M = this.model();
    fetch('/api/ficha', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datos: { d, tareas, rubros, orig, notas, step, nid, ocultos, edits }, resumen: { empresa: this.cl(d.empresa), codigo: this.cl(d.codigo), correo: this.cl(d.correo), avance: M.pct, semaforo: M.semCls, totalCosto: M.total, totalDias: M.totalDias } }) })
      .catch(() => {})
      .then(() => fetch('/api/reportes', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/pdf' }, body: blob }))
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => this.setState({ driveNota: ok ? 'Se guardó una copia del reporte en la carpeta de Drive del programa.' : (j.error || 'No se pudo guardar la copia en Drive.') }))
      .catch(() => this.setState({ driveNota: 'No se pudo guardar la copia en Drive. Revisa tu conexión y vuelve a descargar el PDF.' }));
  }
  bajar(nombre, blob) {
    const nota = (t) => this.setState({ dlNota: t });
    const directo = () => {
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = nombre;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        nota('Se descargó ' + nombre + '. Búscalo en la carpeta de descargas de tu equipo.');
      } catch (e) { nota('No se pudo descargar aquí. Usa «Copiar resumen para WhatsApp».'); }
    };
    try {
      if (window.claude && typeof window.claude.use === 'function') {
        nota('Preparando la descarga…');
        window.claude.use('downloads').then((dl) => {
          if (!dl) { directo(); return; }
          dl.save({ filename: nombre, data: blob }).then(() => nota('Descarga lista: ' + nombre), (e) => {
            if (e && e.code === 'declined') nota('Descarga cancelada.');
            else if (e && e.code === 'rate_limited') nota('Ya hay una descarga esperando confirmación. Intenta de nuevo en un momento.');
            else directo();
          });
        }, directo);
        return;
      }
    } catch (e) {}
    directo();
  }
  copy(txt) {
    const ok = () => { this.setState({ copied: true }); setTimeout(() => this.setState({ copied: false }), 2500); };
    try { navigator.clipboard.writeText(txt).then(ok, () => this.fb(txt, ok)); } catch (e) { this.fb(txt, ok); }
  }
  fb(txt, ok) { try { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); document.execCommand('copy'); document.body.removeChild(t); ok(); } catch (e) {} }
  renderVals() {
    const S = this.state, d = S.d, M = this.model();
    const mk = (k, label, ph, small) => ({ id: 'f-' + k, small: small || '', hasSmall: !!small, label, ph, v: d[k] || '', on: (e) => this.setD(k, e.target.value), mej: () => this.mejorar(k), nota: S.notas[k] || '', hasNota: !!S.notas[k], hint: k === 'reemplazo' ? hintTxt : '', hasHint: k === 'reemplazo' });
    const ex = { empresa: 'Mermeladas La Vereda (ejemplo)', codigo: 'EJEMPLO-001', correo: 'contacto@ejemplo.com', reto: 'Comprar otro envase más barato para mi mermelada porque el proveedor sube precios', objetivo: 'Reducir 20% el costo de envase y despacho de la mermelada artesanal en 60 días, probando con 50 frascos', tipo: 'Procesos; Canal', cambio: 'Frascos de vidrio reutilizados de clientes y cajas de cartón local para despachar', reemplazo: 'El frasco y la caja que compro a un solo proveedor de otra ciudad', local: 'Frascos recuperados y lavados, y cartón de una cooperativa de reciclaje del barrio', cuidado: 'Lavado y esterilizado de frascos, rótulo con fecha de vencimiento y tapas que sellen bien', fuente: 'Recursos propios y reinversión de las ventas de la semana' };
    const pasoTxt = ['Reto y objetivo', 'Solución frugal', 'Plan de prueba piloto', 'Presupuesto y viabilidad'];
    const FU = ['Recursos propios', 'Reinversión de ventas', 'Apoyo del programa', 'Alianza'];
    const sk = { verde: 'g', amarillo: 'y', rojo: 'r' }[M.semCls];
    const st = S.step;
    const oc = S.ocultos || {}, ed = S.edits || {};
    const del = (key) => ({ ask: () => this.setState({ delKey: key }), conf: S.delKey === key, no: () => this.setState({ delKey: '' }), yes: () => this.upd({ ocultos: { ...oc, [key]: true }, delKey: '' }) });
    const fila = (r) => { const mine = r.org === 'Tu plan'; return { ...r, ...del(r.key), mine, fija: !mine, editar: () => this.upd({ step: 3 }) }; };
    const nOc = M.nOc;
    const TP = [['Modelo de ganancias', 'Cómo ganas dinero: precios, paquetes, suscripciones o formas de cobro.'], ['Red', 'Alianzas y trabajo con otros (proveedores, vecinos, clientes) para crear valor juntos.'], ['Estructura', 'Cómo organizas a las personas, los roles y los recursos del negocio.'], ['Procesos', 'Una forma distinta y más eficiente de producir o de trabajar.'], ['Desempeño del producto', 'Qué tan bien funciona tu producto o qué características nuevas tiene.'], ['Sistema de producto', 'Productos o servicios que se complementan o se venden juntos (combos, kits).'], ['Servicio', 'La atención, garantía o apoyo que acompaña tu producto.'], ['Canal', 'Cómo llega tu oferta al cliente: puntos de venta, entrega, venta en línea.'], ['Marca', 'Cómo te reconocen y te perciben tus clientes.'], ['Compromiso con el cliente', 'Cómo conectas con el cliente y construyes una relación duradera.']];
    const selT = (d.tipo || '').split('; ').filter(Boolean);
    const togT = (n) => { const nx = selT.includes(n) ? selT.filter((x) => x !== n) : selT.length < 3 ? selT.concat([n]) : selT; this.setD('tipo', nx.join('; ')); };
    const ASP = { 'Modelo de ganancias': 'el precio, la forma de cobro, los paquetes o una suscripción', 'Red': 'el proveedor, aliado o socio con quien trabajas', 'Estructura': 'los roles, horarios, equipo o activos del negocio', 'Procesos': 'un paso de producción o trabajo, una herramienta o un insumo', 'Desempeño del producto': 'una característica, material o nivel de calidad', 'Sistema de producto': 'productos complementarios, kits o combos', 'Servicio': 'la atención, garantía o apoyo después de la venta', 'Canal': 'el punto de venta o la forma de entrega y despacho', 'Marca': 'el nombre, la imagen, el empaque o el mensaje', 'Compromiso con el cliente': 'la forma de contactar, fidelizar o recibir opiniones' };
    const hintTxt = selT.length ? selT.map((n) => n + ': ' + ASP[n]).join('\n') : 'Elige tipos de innovación en el Paso 1 para ver qué aspectos puedes cambiar (insumo, pieza, proveedor, proceso, canal, servicio, marca…).';
    return {
      pct: M.pct, hechos: M.done.filter(Boolean).length,
      lR: 'lamp r' + (sk === 'r' ? ' on' : ''), lY: 'lamp y' + (sk === 'y' ? ' on' : ''), lG: 'lamp g' + (sk === 'g' ? ' on' : ''), msgCls: 'msg ' + sk,
      chips: FU.map((f) => ({ txt: '+ ' + f, add: () => { const cur = this.cl(d.fuente); if (cur.toLowerCase().includes(f.toLowerCase())) return; this.setD('fuente', cur ? cur + ', ' + f.toLowerCase() : f); } })),
      guardado: S.sync === 'err' ? 'Sin conexión: tus cambios quedan en este equipo y se guardarán al volver la conexión' : S.sync === 'pend' ? 'Guardando…' : S.savedAt ? 'Guardado en línea a las ' + S.savedAt : 'Guardado automático en línea',
      syncCls: S.sync === 'err' ? 'err' : S.sync === 'pend' ? 'pend' : '', driveNota: S.driveNota || '',
      confirmar: S.confirm, enPasos: st <= 4, s1: st === 1, s2: st === 2, s3: st === 3, s4: st === 4, s5: st === 5,
      cargarEjemplo: () => this.upd({ d: ex, orig: {}, notas: {}, ocultos: {}, edits: {}, delKey: '', editKey: '', step: 1, nid: 20, tareas: [{ id: 11, t: 'Conseguir y lavar 50 frascos reutilizados', r: 'Ana', d: '7' }, { id: 12, t: 'Cotizar cajas de cartón con la cooperativa', r: 'Luis', d: '5' }, { id: 13, t: 'Armar y despachar 50 pedidos de prueba', r: 'Ana', d: '15' }, { id: 14, t: 'Medir costo por pedido y opinión de clientes', r: 'Luis', d: '7' }], rubros: [{ id: 11, c: 'Soda y jabón para lavar frascos', v: '20000' }, { id: 12, c: 'Cajas de cartón (50)', v: '40000' }, { id: 13, c: 'Rótulos impresos', v: '25000' }, { id: 14, c: 'Transporte de prueba', v: '30000' }] }),
      pedirLimpiar: () => this.setState({ confirm: true }), cancelarLimpiar: () => this.setState({ confirm: false }),
      limpiar: () => { clearTimeout(this.tGuardar); this.nGuardar = (this.nGuardar || 0) + 1; this.setState({ cargado: false, confirm: false }); const reset = { d: {}, orig: {}, notas: {}, ocultos: {}, edits: {}, delKey: '', editKey: '', step: 1, nid: 2, confirm: false, tareas: [{ id: 1, t: '', r: '', d: '' }], rubros: [{ id: 1, c: '', v: '' }] }; fetch('/api/ficha/nueva', { method: 'POST', credentials: 'same-origin' }).catch(() => {}).then(() => { try { localStorage.removeItem('cemi_v1'); } catch (e) {} this.setState({ ...reset, cargado: true, savedAt: '', sync: 'ok', driveNota: '', dlNota: '' }); }); },
      verReporte: () => this.upd({ step: 5, dlNota: '', driveNota: '' }), volver: () => this.upd({ step: 1 }), volver4: () => this.upd({ step: 4 }),
      pasos: pasoTxt.map((t, i) => ({ txt: t, n: M.done[i] && st !== i + 1 ? '✓' : String(i + 1), cls: 'tab' + (st === i + 1 ? ' on' : '') + (M.done[i] ? ' ok' : ''), ir: () => this.upd({ step: i + 1 }) })),
      f1: [mk('reto', 'Reto de innovación', 'Ej.: comprar otro envase porque el proveedor sube precios', '¿Qué oportunidad o cuello de botella quieres transformar con una solución nueva o distinta?'), mk('objetivo', 'Objetivo de innovación', 'Ej.: Reducir 20% el costo en 60 días con una prueba de 50 unidades', 'Debe cumplir la metodología SMART: Específico, Medible, Alcanzable, Relevante y con Tiempo definido.')],
      tipos: TP.map((t) => ({ txt: t[0], cls: 'ty' + (selT.includes(t[0]) ? ' on' : ''), pr: selT.includes(t[0]) ? 'true' : 'false', pick: () => togT(t[0]) })),
      tiposSel: TP.filter((t) => selT.includes(t[0])).map((t) => ({ n: t[0], x: t[1] })),
      tiposInfo: selT.length ? 'Elegidos: ' + selT.length + ' de 3. Pulsa un tipo elegido para quitarlo.' : 'Aún no eliges ninguno. Puedes elegir hasta 3.',
      f2: [mk('cambio', '¿Qué cambio pequeño, económico y práctico vas a probar primero?', 'Ej.: usar frascos reutilizados'), mk('reemplazo', '¿Qué aspecto quieres reemplazar, simplificar o adaptar?', 'Ej.: el envase del proveedor de otra ciudad', 'Insumo, pieza, proveedor, proceso, canal, servicio, marca…'), mk('local', '¿Qué material, recurso o alternativa local usarás en su lugar?', 'Ej.: cartón de reciclaje del barrio'), mk('cuidado', '¿Qué cuidado normativo, de calidad o de seguridad debes revisar antes de probar?', 'Ej.: rótulo, limpieza, tapas sellando')],
      agente: this.agent(), agenteHora: S.agentTs ? 'Análisis actualizado a las ' + S.agentTs + '. Se actualiza solo cuando cambias los textos.' : 'Este análisis se actualiza solo cuando cambias los textos o pulsas Mejorar.',
      actualizarAgente: () => this.setState({ agentTs: this.hora() }),
      tareas: S.tareas.map((t, i) => ({ key: t.id, n: i + 1, t: t.t, r: t.r, d: t.d, onT: (e) => this.setRow('tareas', t.id, 't', e.target.value), onR: (e) => this.setRow('tareas', t.id, 'r', e.target.value), onD: (e) => this.setRow('tareas', t.id, 'd', e.target.value), del: () => this.upd({ tareas: S.tareas.length > 1 ? S.tareas.filter((x) => x.id !== t.id) : [{ id: S.nid, t: '', r: '', d: '' }], nid: S.nid + 1 }) })),
      noAddT: S.tareas.length >= 6, addT: () => this.upd({ tareas: S.tareas.concat([{ id: S.nid, t: '', r: '', d: '' }]), nid: S.nid + 1 }),
      totalDias: M.totalDias,
      rubros: S.rubros.map((r, i) => ({ key: r.id, n: i + 1, c: r.c, v: r.v, onC: (e) => this.setRow('rubros', r.id, 'c', e.target.value), onV: (e) => this.setRow('rubros', r.id, 'v', e.target.value), del: () => this.upd({ rubros: S.rubros.length > 1 ? S.rubros.filter((x) => x.id !== r.id) : [{ id: S.nid, c: '', v: '' }], nid: S.nid + 1 }) })),
      addR: () => this.upd({ rubros: S.rubros.concat([{ id: S.nid, c: '', v: '' }]), nid: S.nid + 1 }),
      totalCosto: this.cop(M.total), fuente: d.fuente || '', onFuente: (e) => this.setD('fuente', e.target.value),
      semCls: M.semCls, semTxt: { verde: 'Verde', amarillo: 'Amarillo', rojo: 'Rojo' }[M.semCls], semMsg: M.semMsg,
      checks: M.cs.map((c) => ({ ic: 'ic ' + (c[0] ? 'si' : 'no'), sym: c[0] ? '✓' : '!', est: c[0] ? 'Listo' : 'Falta', txt: c[1] })),
      noPrev: st === 1, prev: () => this.upd({ step: Math.max(1, st - 1) }), next: () => this.upd({ step: st + 1 }), nextTxt: st === 4 ? 'Generar reporte' : 'Siguiente',
      resumen: M.resumen.map((r) => ({ ...r, ...del(r.key), editar: () => this.upd({ step: r.step }) })),
      h1: M.h1.map(fila), h2: M.h2.map(fila),
      manana: M.manana, mananaIA: M.mananaIA, mananaCargando: S.ia?.estado === 'cargando', dlNota: S.dlNota || '', hayNota: !!S.dlNota,
      hayOcultos: nOc > 0, ocultosTxt: nOc === 1 ? 'Eliminaste 1 elemento del reporte.' : 'Eliminaste ' + nOc + ' elementos del reporte.', restaurar: () => this.upd({ ocultos: {}, delKey: '' }),
      empresa: d.empresa || '', onEmpresa: (e) => this.setD('empresa', e.target.value), codigo: d.codigo || '', onCodigo: (e) => this.setD('codigo', e.target.value), correo: d.correo || '', onCorreo: (e) => this.setD('correo', e.target.value), correoMal: !!this.cl(d.correo) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.cl(d.correo)),
      pasaDe60: M.pasa,
      copiar: () => this.copy(M.text), copiarTxt: S.copied ? '¡Copiado!' : 'Copiar resumen para WhatsApp',
      descargarPdf: () => this.pdf(M),
      descargar: () => this.bajar('ficha-micro-innovacion.txt', new Blob([M.text + '\n'], { type: 'text/plain;charset=utf-8' }))
    };
  }
  render() {
    return <ConstructorView V={this.renderVals()} cargado={this.state.cargado} />;
  }
}
