"""Consolidate existing translations without changing generated/user content."""
import json,re
from pathlib import Path
root=Path(__file__).resolve().parents[1];p=root/'frontend/i18n.js';source=p.read_text();match=re.search(r'const dictionaries=(.*);\n',source);d=json.loads((root/'frontend/i18n-data.json').read_text()) if (root/'frontend/i18n-data.json').exists() else json.loads(match[1])
for lang,raw in re.findall(r'Object.assign\(dictionaries\.(en|bn|hi|ar),(\{.*?\})\);',source):d[lang].update(json.loads(raw))
for raw in re.findall(r'for\(const \[code,phrases\] of Object.entries\((\{.*?\})\)\)Object.assign\(dictionaries\[code\],phrases\);',source):
 for lang,phrases in json.loads(raw).items():d[lang].update(phrases)
source=re.sub(r'for\(const \[code,phrases\] of Object.entries\(\{.*?\}\)\)Object.assign\(dictionaries\[code\],phrases\);\n','',source)
# Stable phrase-based keys avoid changing existing API/markup keys.
import hashlib
for path in sorted((root/'tools').glob('translations_*.txt')):
 for line in path.read_text().splitlines():
  if not line.strip() or line.startswith('#'):continue
  row=line.split('\t')
  if len(row)!=4:raise ValueError('Expected four languages in '+path.name+': '+row[0])
  key='phrase_'+hashlib.sha256(row[0].encode()).hexdigest()[:12]
  for lang,value in zip(('en','bn','hi','ar'),row):d[lang][key]=value
source=source[:match.start(1)]+json.dumps({'en':d['en']},ensure_ascii=False,separators=(',',':'))+source[match.end(1):]
source=re.sub(r'Object.assign\(dictionaries\.(?:en|bn|hi|ar),\{.*?\}\);\n','',source)

# Seed only translated phrases actually present in legacy source markup.
legacy='\n'.join(x.read_text() for folder,suffix in [(root/'frontend','*.html'),(root/'frontend','*.js'),(root/'backend','*.py')] for x in folder.glob(suffix) if x.name not in ('i18n.js','locale_text.py'))
seed={value:key for lang in ('bn','hi','ar') for key,value in d[lang].items() if len(value)>1 and value in legacy}
source=re.sub(r'const legacyLocaleAliases=.*?;\n','',source)
source=source.replace('const reverse=new Map();','const legacyLocaleAliases='+json.dumps(seed,ensure_ascii=False,separators=(',',':'))+';\nconst reverse=new Map();',1)
source=source.replace('for(const [phrase,key] of Object.entries(aliases))reverse.set(phrase,key);','for(const [phrase,key] of Object.entries({...legacyLocaleAliases,...aliases}))reverse.set(phrase,key);')
for lang in ('bn','hi','ar'):(root/('frontend/i18n-'+lang+'.json')).write_text(json.dumps(d[lang],ensure_ascii=False,separators=(',',':')))
p.write_text(source);(root/'frontend/i18n-data.json').write_text(json.dumps(d,ensure_ascii=False,indent=2))
print('Consolidated',len(d['en']),'translation keys across four languages')
