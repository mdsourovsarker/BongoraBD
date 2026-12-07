"""Limited high-confidence pattern scan; emits locations, never matched secret values."""
from pathlib import Path
import re,json
root=Path(__file__).resolve().parents[1]
patterns={'private_key':r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----','aws_access_key':r'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b','github_token':r'\bgh[pousr]_[A-Za-z0-9]{36,}\b','google_api_key':r'\bAIza[A-Za-z0-9_-]{35}\b'}
findings=[];count=0
for folder in ('backend','frontend','deploy'):
 for p in (root/folder).rglob('*'):
  if not p.is_file() or p.suffix not in ('.py','.js','.html','.txt','.json','.css'):continue
  count+=1
  for n,line in enumerate(p.read_text(errors='replace').splitlines(),1):
   for kind,pattern in patterns.items():
    if re.search(pattern,line):findings.append({'file':str(p.relative_to(root)),'line':n,'pattern':kind})
print(json.dumps({'files_scanned':count,'findings':findings,'scope':'Limited signature scan of source/config. No assurance about arbitrary passwords, unrecognized provider formats or external hosting secrets.'},indent=2))
raise SystemExit(bool(findings))
