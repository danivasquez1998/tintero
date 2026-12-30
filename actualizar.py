"""Ejecutar tras cualquier cambio: renueva la versión de sw.js para que los dispositivos reciban lo nuevo."""
import hashlib, json, os, re
FUERA = {'sw.js', 'README.md', 'CLAUDE.md', 'actualizar.py', 'letra-licencia.txt'}
os.chdir(os.path.dirname(os.path.abspath(__file__)))
lista = sorted(f for f in os.listdir('.') if os.path.isfile(f) and not f.startswith('.') and f not in FUERA)
v = hashlib.sha256(b''.join(open(f, 'rb').read() for f in lista)).hexdigest()[:10]
s = open('sw.js', encoding='utf-8').read()
s, n = re.subn(r"const V = '[^']*', ARCHIVOS = \[.*?\];", lambda _: f"const V = 'tintero-{v}', ARCHIVOS = {json.dumps(lista)};", s, count=1)
assert n == 1, 'no se encontró la línea de versión en sw.js'
open('sw.js', 'w', encoding='utf-8').write(s); print(v, len(lista), 'archivos')
