# -*- coding: utf-8 -*-
"""把象棋站打包为可挂 CloudBase 默认白名单域名的单文件联机版。
用法: python tools/embed-chess.py [输出路径]
默认输出 release/chess-online.html。
内嵌: js/rules.js(blob module) / pikafish-engine.js(inline) / worker.js+pikafish.js(blob worker)
      / pikafish.wasm 与 data/pikafish.data(base64 data URI)。
"""
import base64, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, 'docs')


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def read_b64(p):
    with open(p, 'rb') as f:
        return base64.b64encode(f.read()).decode('ascii')


html = read(os.path.join(DOCS, 'index.html'))
rules = read(os.path.join(DOCS, 'js', 'rules.js'))
engine = read(os.path.join(DOCS, 'pikafish-engine.js'))
worker = read(os.path.join(DOCS, 'worker.js'))
pikafish = read(os.path.join(DOCS, 'pikafish.js'))
wasm_b64 = read_b64(os.path.join(DOCS, 'pikafish.wasm'))
data_b64 = read_b64(os.path.join(DOCS, 'data', 'pikafish.data'))

for name, txt in [('rules', rules), ('engine', engine), ('worker', worker), ('pikafish', pikafish)]:
    assert '</script' not in txt.lower(), name + ' contains </script, cannot inline'

# worker: importScripts 指向 blob；locateFile 指向 data URI（worker 内用 self 全局）
worker = worker.replace("importScripts('pikafish.js')", "importScripts('__PIKAFISH_URL__')")
worker = worker.replace(
    "locateFile: (f) => (f === 'pikafish.data' ? 'data/' + f : f),",
    "locateFile: (f) => (f === 'pikafish.data' ? self.__embDataUri : (f === 'pikafish.wasm' ? self.__embWasmUri : f)),")
assert '__PIKAFISH_URL__' in worker and 'self.__embDataUri' in worker

html = html.replace('<script src="pikafish-engine.js"></script>', '<script>\n' + engine + '\n</script>')
html = html.replace("import * as Rules from './js/rules.js';", "const Rules = await import(window.__embRulesUrl);")
html = html.replace("wasmUrl: 'worker.js',", "wasmUrl: window.__embWorkerUrl,")
assert 'window.__embRulesUrl' in html and 'window.__embWorkerUrl' in html

payload = []
payload.append('<script type="text/plain" id="embRules">' + rules + '</script>')
payload.append('<script type="text/plain" id="embWorker">' + worker + '</script>')
payload.append('<script type="text/plain" id="embPikafish">' + pikafish + '</script>')
payload.append('<script type="text/plain" id="embWasm">' + wasm_b64 + '</script>')
payload.append('<script type="text/plain" id="embData">' + data_b64 + '</script>')
bootstrap = """<script>
(function(){
  var t = function(id){ return document.getElementById(id).textContent; };
  window.__embRulesUrl = URL.createObjectURL(new Blob([t('embRules')], {type:'text/javascript'}));
  window.__embWasmUri = 'data:application/wasm;base64,' + t('embWasm').trim();
  window.__embDataUri = 'data:application/octet-stream;base64,' + t('embData').trim();
  var pfUrl = URL.createObjectURL(new Blob([t('embPikafish')], {type:'text/javascript'}));
  var w = t('embWorker').split('__PIKAFISH_URL__').join(pfUrl);
  w = 'self.__embWasmUri=' + JSON.stringify(window.__embWasmUri) + ';self.__embDataUri=' + JSON.stringify(window.__embDataUri) + ';\\n' + w;
  window.__embWorkerUrl = URL.createObjectURL(new Blob([w], {type:'text/javascript'}));
})();
</script>
"""
html = html.replace('</body>', '\n'.join(payload) + '\n' + bootstrap + '</body>')

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'release', 'chess-online.html')
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print('OUT', out, 'bytes', len(html.encode('utf-8')))