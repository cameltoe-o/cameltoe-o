// Genera los SVG del perfil (banner, tarjetas y viborita) con datos reales de GitHub.
// Uso: GH_TOKEN=... node generar.mjs <usuario> <carpeta de salida>
import { mkdir, writeFile } from 'node:fs/promises';

const [usuario, salida = 'dist'] = process.argv.slice(2);
if (!usuario) throw new Error('Falta el usuario: node generar.mjs <usuario> [carpeta]');
if (!process.env.GH_TOKEN) throw new Error('Falta la variable GH_TOKEN');

const TEMAS = {
  dark: {
    fondo: '#0d1117', borde: '#30363d', texto: '#f0f6fc', suave: '#9198a1',
    niveles: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'], vibora: '#f0f6fc',
  },
  light: {
    fondo: '#ffffff', borde: '#d1d9e0', texto: '#1f2328', suave: '#59636e',
    niveles: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'], vibora: '#1f2328',
  },
};
const FUENTE = `font-family="-apple-system, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif"`;
const NIVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const numero = (n) => n.toLocaleString('es-BO');
const redondear = (n) => +n.toFixed(3);

async function leerDatos() {
  const query = `query($u:String!){user(login:$u){
    repositories(first:100,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){nodes{name
      languages(first:20){edges{size node{name color}}}}}
    contributionsCollection{totalCommitContributions
      contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount contributionLevel}}}}}}`;
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.GH_TOKEN}`, 'user-agent': 'perfil-readme' },
    body: JSON.stringify({ query, variables: { u: usuario } }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await r.json();
  if (!r.ok || json.errors) throw new Error(`GitHub respondió ${r.status}: ${JSON.stringify(json.errors ?? json)}`);
  return json.data.user;
}

function resumir(user) {
  const repos = user.repositories.nodes.filter((r) => r.name.toLowerCase() !== usuario.toLowerCase());
  const calendario = user.contributionsCollection.contributionCalendar;
  const dias = calendario.weeks.flatMap((s) => s.contributionDays);

  let racha = 0;
  let mejorRacha = 0;
  for (const d of dias) {
    racha = d.contributionCount ? racha + 1 : 0;
    mejorRacha = Math.max(mejorRacha, racha);
  }
  const mejorDia = dias.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a));

  const lenguajes = new Map();
  for (const { size, node } of repos.flatMap((r) => r.languages.edges)) {
    const previo = lenguajes.get(node.name) ?? { nombre: node.name, color: node.color ?? '#8b949e', bytes: 0 };
    previo.bytes += size;
    lenguajes.set(node.name, previo);
  }
  return {
    semanas: calendario.weeks,
    contribuciones: calendario.totalContributions,
    commits: user.contributionsCollection.totalCommitContributions,
    repos: repos.length,
    mejorRacha,
    mejorDia,
    lenguajes: [...lenguajes.values()].sort((a, b) => b.bytes - a.bytes),
  };
}

// Letras de 7 filas: las dos primeras son para los trazos altos.
const LETRAS = {
  a: ['....', '....', '.##.', '...#', '.###', '#..#', '.###'],
  c: ['....', '....', '.###', '#...', '#...', '#...', '.###'],
  e: ['....', '....', '.##.', '#..#', '####', '#...', '.###'],
  l: ['#', '#', '#', '#', '#', '#', '#'],
  m: ['.....', '.....', '####.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  o: ['....', '....', '.##.', '#..#', '#..#', '#..#', '.##.'],
  t: ['...', '.#.', '###', '.#.', '.#.', '.#.', '.##'],
  '-': ['...', '...', '...', '...', '###', '...', '...'],
};

function banner(t) {
  const PASO = 15;
  const CELDA = 12;
  const COLUMNAS = 53;
  const letras = [...usuario].map((l) => {
    if (!LETRAS[l]) throw new Error(`Falta dibujar la letra «${l}» en LETRAS`);
    return LETRAS[l];
  });
  const ancho = letras.reduce((n, l) => n + l[0].length + 1, -1);
  const encendidas = new Set();
  let x = Math.floor((COLUMNAS - ancho) / 2);
  for (const l of letras) {
    l.forEach((fila, y) => [...fila].forEach((c, i) => c === '#' && encendidas.add(`${x + i},${y}`)));
    x += l[0].length + 1;
  }
  const margen = (846 - (COLUMNAS * PASO - (PASO - CELDA))) / 2;
  let celdas = '';
  for (let c = 0; c < COLUMNAS; c++) {
    for (let f = 0; f < 7; f++) {
      const on = encendidas.has(`${c},${f}`);
      const tono = on ? t.niveles[(c * 7 + f * 3) % 5 === 0 ? 3 : 4] : t.niveles[0];
      const extra = on ? ` class="n" style="animation-delay:${c * 22}ms"` : '';
      celdas += `<rect x="${redondear(margen + c * PASO)}" y="${30 + f * PASO}" width="${CELDA}" height="${CELDA}" rx="2.5" fill="${tono}"${extra}/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="846" height="200" viewBox="0 0 846 200" role="img" aria-label="${escapar(usuario)}, desarrollo web desde Santa Cruz, Bolivia">
<style>.n{animation:n .5s ease-out backwards}@keyframes n{from{opacity:0}}@media(prefers-reduced-motion:reduce){.n{animation:none}}</style>
<rect x=".5" y=".5" width="845" height="199" rx="6" fill="${t.fondo}" stroke="${t.borde}"/>
${celdas}
<text x="${redondear(margen)}" y="172" ${FUENTE} font-size="26" font-weight="600" fill="${t.texto}">Desarrollo web</text>
<text x="${redondear(846 - margen)}" y="172" ${FUENTE} font-size="26" fill="${t.suave}" text-anchor="end">Santa Cruz, Bolivia</text>
</svg>`;
}

const tarjeta = (t, titulo, descripcion, cuerpo) => `<svg xmlns="http://www.w3.org/2000/svg" width="415" height="210" viewBox="0 0 415 210" role="img" aria-label="${escapar(descripcion)}">
<rect x=".5" y=".5" width="414" height="209" rx="6" fill="${t.fondo}" stroke="${t.borde}"/>
<text x="22" y="36" ${FUENTE} font-size="17" font-weight="600" fill="${t.texto}">${escapar(titulo)}</text>
${cuerpo}
</svg>`;

function actividad(t, d) {
  const fecha = new Date(`${d.mejorDia.date}T12:00:00Z`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const filas = [
    ['Commits', numero(d.commits)],
    ['Repositorios públicos', numero(d.repos)],
    ['Racha más larga', `${d.mejorRacha} ${d.mejorRacha === 1 ? 'día' : 'días'}`],
    ['Mejor día', `${fecha}, ${numero(d.mejorDia.contributionCount)}`],
  ];
  const cuerpo = `<text x="22" y="88" ${FUENTE} font-size="42" font-weight="700" fill="${t.niveles[4]}">${numero(d.contribuciones)}<tspan dx="10" font-size="15" font-weight="400" fill="${t.suave}">contribuciones</tspan></text>
` + filas.map(([k, v], i) => `<text x="22" y="${119 + i * 24}" ${FUENTE} font-size="15" fill="${t.suave}">${k}</text><text x="393" y="${119 + i * 24}" ${FUENTE} font-size="15" font-weight="600" fill="${t.texto}" text-anchor="end">${escapar(v)}</text>`).join('\n');
  return tarjeta(t, 'Último año', `Último año: ${d.contribuciones} contribuciones. ${filas.map((f) => f.join(': ')).join('. ')}`, cuerpo);
}

function lenguajes(t, d) {
  const total = d.lenguajes.reduce((n, l) => n + l.bytes, 0) || 1;
  const lista = d.lenguajes.slice(0, 6).map((l) => ({ ...l, pct: (l.bytes / total) * 100 }));
  const ANCHO = 371;
  const suma = lista.reduce((n, l) => n + l.pct, 0) || 1;
  const util = ANCHO - 2 * (lista.length - 1);
  let x = 22;
  const barra = lista.map((l) => {
    const w = (l.pct / suma) * util;
    const r = `<rect x="${redondear(x)}" y="58" width="${redondear(w)}" height="12" fill="${l.color}"/>`;
    x += w + 2;
    return r;
  }).join('');
  const pct = (l) => `${l.pct.toLocaleString('es-BO', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`;
  const leyenda = lista.map((l, i) => {
    const cx = i % 2 ? 217 : 22;
    const y = 111 + Math.floor(i / 2) * 32;
    return `<rect x="${cx}" y="${y - 11}" width="12" height="12" rx="2.5" fill="${l.color}"/><text x="${cx + 20}" y="${y}" ${FUENTE} font-size="15" fill="${t.texto}">${escapar(l.nombre)}</text><text x="${cx + 176}" y="${y}" ${FUENTE} font-size="15" fill="${t.suave}" text-anchor="end">${pct(l)}</text>`;
  }).join('\n');
  const cuerpo = `<clipPath id="b"><rect x="22" y="58" width="${ANCHO}" height="12" rx="6"/></clipPath><g clip-path="url(#b)">${barra}</g>\n${leyenda}`;
  return tarjeta(t, 'Lenguajes en mis repositorios', `Lenguajes: ${lista.map((l) => `${l.nombre} ${pct(l)}`).join(', ')}`, cuerpo);
}

// Recorrido de la viborita: va siempre a la contribución más cercana sin cruzar su cuerpo
// y vuelve al punto de partida para que la animación se repita sin salto.
const LARGO = 5;
function recorrido(semanas) {
  const columnas = semanas.length;
  const clave = (x, y) => `${x},${y}`;
  const pendientes = new Map();
  semanas.forEach((s, x) => s.contributionDays.forEach((d) => {
    if (d.contributionCount) pendientes.set(clave(x, d.weekday), { x, y: d.weekday, nivel: NIVEL[d.contributionLevel], cuenta: d.contributionCount });
  }));
  const camino = Array.from({ length: LARGO }, (_, i) => [i, -1]);
  const comidas = [];

  const buscar = (esMeta, prohibidas = []) => {
    const inicio = camino.at(-1);
    const vistos = new Set([...camino.slice(-LARGO).map((p) => clave(...p)), ...prohibidas]);
    let cola = [[inicio, null]];
    while (cola.length) {
      const siguiente = [];
      for (const nodo of cola) {
        const [[x, y]] = nodo;
        if (esMeta(x, y) && nodo[1]) {
          const tramo = [];
          for (let n = nodo; n[1]; n = n[1]) tramo.unshift(n[0]);
          return tramo;
        }
        for (const [dx, dy] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) {
          const p = [x + dx, y + dy];
          if (p[0] < -1 || p[0] > columnas || p[1] < -1 || p[1] > 7 || vistos.has(clave(...p))) continue;
          vistos.add(clave(...p));
          siguiente.push([p, nodo]);
        }
      }
      cola = siguiente;
    }
    throw new Error('La viborita quedó encerrada');
  };

  while (pendientes.size) {
    camino.push(...buscar((x, y) => pendientes.has(clave(x, y))));
    const k = clave(...camino.at(-1));
    comidas.push({ ...pendientes.get(k), paso: camino.length - LARGO });
    pendientes.delete(k);
  }
  const salidaFila = Array.from({ length: LARGO + 1 }, (_, i) => clave(i - 1, -1));
  camino.push(...buscar((x, y) => x === -1 && y === 0, salidaFila));
  for (let x = -1; x < LARGO; x++) camino.push([x, -1]);
  return { camino, comidas, pasos: camino.length - LARGO };
}

function vibora(t, d) {
  const PASO = 15;
  const CELDA = 12;
  const { camino, comidas, pasos } = recorrido(d.semanas);
  const ancho = (d.semanas.length + 2) * PASO + 6;
  const px = (v) => (v + 1) * PASO + 4.5;
  const pct = (n) => `${redondear((n / pasos) * 100)}%`;
  const MS = 90;
  let estilos = `.v,.c,.p{animation:${pasos * MS}ms linear infinite}`;
  let celdas = '';

  const comida = new Map(comidas.map((c, i) => [`${c.x},${c.y}`, { ...c, i }]));
  d.semanas.forEach((s, x) => s.contributionDays.forEach(({ weekday: y }) => {
    const c = comida.get(`${x},${y}`);
    if (c) estilos += `@keyframes c${c.i}{0%,${pct(c.paso - 0.4)}{fill:${t.niveles[c.nivel]}}${pct(c.paso)},99.9%{fill:${t.niveles[0]}}}`;
    celdas += `<rect x="${px(x)}" y="${px(y)}" width="${CELDA}" height="${CELDA}" rx="2.5" fill="${t.niveles[c ? c.nivel : 0]}"${c ? ` class="c" style="animation-name:c${c.i}"` : ''}/>`;
  }));

  let cuerpo = '';
  for (let i = LARGO - 1; i >= 0; i--) {
    const puntos = camino.slice(LARGO - 1 - i, LARGO - 1 - i + pasos + 1);
    let marcos = '';
    puntos.forEach(([x, y], n) => {
      const a = puntos[n - 1];
      const b = puntos[n + 1];
      if (a && b && b[0] - x === x - a[0] && b[1] - y === y - a[1]) return;
      marcos += `${pct(n)}{transform:translate(${px(x)}px,${px(y)}px)}`;
    });
    const lado = CELDA - i * 1.3;
    const centro = redondear((CELDA - lado) / 2);
    estilos += `@keyframes v${i}{${marcos}}`;
    cuerpo += `<rect class="v" style="animation-name:v${i};transform:translate(${px(puntos[0][0])}px,${px(puntos[0][1])}px)" x="${centro}" y="${centro}" width="${redondear(lado)}" height="${redondear(lado)}" rx="3.5" fill="${t.vibora}"/>`;
  }

  const yBarra = px(8) + 4;
  const anchoBarra = ancho - 2 * px(0);
  let xBarra = px(0);
  let barra = `<rect x="${xBarra}" y="${yBarra}" width="${anchoBarra}" height="8" fill="${t.niveles[0]}"/>`;
  comidas.forEach((c, i) => {
    const w = (c.cuenta / d.contribuciones) * anchoBarra;
    estilos += `@keyframes p${i}{0%,${pct(c.paso - 0.4)}{opacity:0}${pct(c.paso)},99.9%{opacity:1}}`;
    barra += `<rect class="p" style="animation-name:p${i}" x="${redondear(xBarra)}" y="${yBarra}" width="${redondear(w + 0.3)}" height="8" fill="${t.niveles[c.nivel]}"/>`;
    xBarra += w;
  });
  estilos += '@media(prefers-reduced-motion:reduce){.v,.c,.p{animation:none!important}}';

  const alto = yBarra + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Una viborita recorre mi calendario y se come las ${d.contribuciones} contribuciones del último año">
<style>${estilos}</style>
${celdas}
<clipPath id="b"><rect x="${px(0)}" y="${yBarra}" width="${anchoBarra}" height="8" rx="4"/></clipPath><g clip-path="url(#b)">${barra}</g>
${cuerpo}
</svg>`;
}

const datos = resumir(await leerDatos());
await mkdir(salida, { recursive: true });
for (const [nombre, t] of Object.entries(TEMAS)) {
  const piezas = { banner: banner(t), actividad: actividad(t, datos), lenguajes: lenguajes(t, datos), vibora: vibora(t, datos) };
  for (const [pieza, svg] of Object.entries(piezas)) await writeFile(`${salida}/${pieza}-${nombre}.svg`, svg);
}
console.log(`Listo: ${datos.contribuciones} contribuciones, ${datos.commits} commits, ${datos.repos} repositorios, racha ${datos.mejorRacha}`);
