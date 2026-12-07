"""Run each unique Python test implementation once, using the most complete fixture.
Browser viewport scenarios remain separate acceptance tests, not counted here.
"""
import unittest,json
from test_local_completion import LocalCompletionTests
from test_release import ReleaseTests
from test_experience import ExperienceTests
from test_safe_update import SafeUpdateTests

def suite():
 loader=unittest.TestLoader();tests=[];seen=set();duplicates=[]
 for cls in (LocalCompletionTests,ReleaseTests,ExperienceTests,SafeUpdateTests):
  for name in loader.getTestCaseNames(cls):
   function=getattr(cls,name);key=(function.__module__,function.__qualname__)
   if key in seen:duplicates.append(cls.__name__+'.'+name);continue
   seen.add(key);tests.append(cls(name))
 return unittest.TestSuite(tests),{'unique_python_test_methods':len(tests),'duplicate_inherited_selections_removed':len(duplicates),'selection_policy':'Most complete fixture first; deduplicated by original test implementation, not by similar test names.'}
if __name__=='__main__':
 tests,summary=suite();print(json.dumps(summary),flush=True)
 result=unittest.TextTestRunner(verbosity=1).run(tests)
 raise SystemExit(0 if result.wasSuccessful() else 1)
