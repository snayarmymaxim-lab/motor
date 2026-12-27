"""Обновляет номер версии в sw.js по содержимому файлов, чтобы телефоны скачали новую версию игры."""
import hashlib, json, os, re
os.chdir(os.path.dirname(os.path.abspath(__file__)))
s = open('sw.js', encoding='utf-8').read()
files = json.loads(re.search(r'FILES = (\[.*?\]);', s).group(1))
h = hashlib.sha1(b''.join(open(f, 'rb').read() for f in files if f != './')).hexdigest()[:10]
open('sw.js', 'w', encoding='utf-8').write(re.sub(r"motor-[0-9a-f]{10}", 'motor-' + h, s))
print('motor-' + h)
