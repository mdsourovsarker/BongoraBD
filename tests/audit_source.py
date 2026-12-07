"""Bounded static inventory, not a vulnerability certification. No secret values emitted."""
from pathlib import Path
import ast,json,subprocess,hashlib
root=Path(__file__).resolve().parents[1];dynamic=[];counts={};sizes={}
for folder,suffix in [('backend','.py'),('frontend','.js')]:
 files=sorted((root/folder).glob('*'+suffix));counts[folder]=len(files);sizes[folder]=sum(p.stat().st_size for p in files)
 for p in files:
  if suffix=='.py':
   tree=ast.parse(p.read_text(),filename=str(p))
   for node in ast.walk(tree):
    if isinstance(node,ast.Call) and isinstance(node.func,ast.Attribute) and node.func.attr in ('execute','executemany') and node.args and not isinstance(node.args[0],ast.Constant):dynamic.append({'file':str(p.relative_to(root)),'line':node.lineno,'status':'Manual review required; dynamic SQL is not automatically injection'})
  else:subprocess.run(['node','--check',str(p)],check=True,capture_output=True)
manifest_path=root.parent/'preservation_019.json'
protected_files_unchanged=None
if manifest_path.is_file():
 manifest=json.loads(manifest_path.read_text())
 changed=[p for p,v in manifest.items() if hashlib.sha256((root/p).read_bytes()).hexdigest()!=v]
 if changed:raise AssertionError('Protected files changed: '+', '.join(changed))
 protected_files_unchanged=len(manifest)
print(json.dumps({'syntax':'passed','file_counts':counts,'source_bytes':sizes,'protected_files_unchanged':protected_files_unchanged,'preservation_manifest':'checked' if protected_files_unchanged is not None else 'not provided; hash comparison skipped','dynamic_query_review_candidates':dynamic,'limitations':'No dependency advisory database, full secret scan or penetration test performed by this script'},indent=2))
