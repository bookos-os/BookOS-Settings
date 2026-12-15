#!/usr/bin/env python3
"""Genera src/modules/pages/iconos.js con dos juegos de iconos.

- Los que identifican algo (correo, micro, disco) son los macizos de BookOS,
  con las formas de la barra: ../design/iconos-ajustes/svg-interior.
- Las acciones (volver, cerrar, copiar) son de Lucide, en línea: BookOS-HIG.

Los trazados se copian tal cual de los ficheros, nunca se escriben de memoria.
Los macizos entran todos; para una acción nueva, añade su nombre a NOMBRES.
"""
import re, sys
from pathlib import Path

MACIZOS = Path(__file__).resolve().parents[2] / "design" / "iconos-ajustes" / "svg-interior"
LUCIDE = Path(__file__).resolve().parents[2] / "BookOS-HIG" / "lucide" / "icons"
SALIDA = Path(__file__).resolve().parents[1] / "src" / "modules" / "pages" / "iconos.js"

NOMBRES = """
rotate-cw loader arrow-up-right check x arrow-left skip-back skip-forward play pencil copy
upload download
""".split()

CABECERA = """// MACIZOS: los de BookOS (design/iconos-ajustes), para lo que identifica algo.
// LUCIDE: Lucide (ISC), copiados de BookOS-HIG/lucide/icons, para las acciones.
// GENERADO por scripts/generar-iconos.py: no se edita a mano.
"""

PIE = """
let _serie=0;
// SVG en línea con el tamaño que se pida; `sw` solo afecta a los de línea.
// `currentColor`: el icono toma el color del texto que lo rodea, que es lo que
// no hace un emoji.
export function ico(nombre,{size=16,sw=2,cls=''}={}){
    const abre=`<svg${cls?` class="${cls}"`:''} viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"`;
    const macizo=MACIZOS[nombre];
    // Los calados son máscaras con id. Con el id repetido todas apuntan a la
    // primera del documento, y si esa está en algo oculto las demás se pierden.
    if(macizo!==undefined)return `${abre} fill="none">${macizo.replaceAll('%ID%',`ico${++_serie}`)}</svg>`;
    const d=LUCIDE[nombre];
    if(d===undefined)throw new Error(`icono sin definir: ${nombre}`);
    return `${abre} fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
}
"""

def interior(f):
    if not f.exists():
        sys.exit(f"no existe {f}")
    s = re.search(r"<svg[^>]*>(.*)</svg>", f.read_text(encoding="utf-8"), re.S).group(1)
    return re.sub(r"\s+", " ", s).strip().replace(" />", "/>")

def con_id(s):
    # Dos calados en un mismo icono necesitan ids distintos: %ID%a, %ID%b…
    for i, viejo in enumerate(re.findall(r'id="([^"]+)"', s)):
        nuevo = "%ID%" + "abcd"[i]
        s = s.replace(f'id="{viejo}"', f'id="{nuevo}"').replace(f"url(#{viejo})", f"url(#{nuevo})")
    return s

def tabla(nombre, filas):
    return f"export const {nombre}={{\n" + "".join(f"    '{n}':`{d}`,\n" for n, d in filas) + "};\n"

def main():
    macizos = [(f.stem, con_id(interior(f))) for f in sorted(MACIZOS.glob("*.svg"))]
    if not macizos:
        sys.exit(f"no hay iconos en {MACIZOS}")
    lucide = [(n, interior(LUCIDE / f"{n}.svg")) for n in NOMBRES]
    SALIDA.write_text(CABECERA + tabla("MACIZOS", macizos) + tabla("LUCIDE", lucide) + PIE, encoding="utf-8")
    print(f"{len(macizos)} macizos y {len(lucide)} de línea en {SALIDA}")

main()
