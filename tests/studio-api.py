import importlib.util,json,tempfile,threading,unittest,urllib.request,urllib.error
from unittest.mock import patch
from pathlib import Path
spec=importlib.util.spec_from_file_location('studio_server',Path(__file__).resolve().parents[1]/'studio/server.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class API(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);self.server=module.HTTPServer(('127.0.0.1',0),module.Handler);self.server.drafts=self.root;threading.Thread(target=self.server.serve_forever,daemon=True).start();self.url=f'http://127.0.0.1:{self.server.server_port}'
 def tearDown(self):self.server.shutdown();self.server.server_close();self.tmp.cleanup()
 def req(self,path,body=None,headers=None):
  req=urllib.request.Request(self.url+path,data=json.dumps(body).encode() if body else None,method='PUT' if body else 'GET',headers=headers or {'Content-Type':'application/json'})
  try:
   with urllib.request.urlopen(req) as response:return response.status,json.load(response)
  except urllib.error.HTTPError as error:return error.code,json.load(error)
 def test_save_conflict_backup(self):
  doc={'version':2,'blocks':[{'id':'a','type':'paragraph','content':[{'type':'text','text':'日本語'}]}]}
  code,result=self.req('/api/drafts/a.json',{'revision':None,'document':doc});self.assertEqual(code,200);rev=result['revision']
  doc['blocks'][0]['content'][0]['text']='追記';self.assertEqual(self.req('/api/drafts/a.json',{'revision':None,'document':doc})[0],409)
  self.assertEqual(self.req('/api/drafts/a.json',{'revision':rev,'document':doc})[0],200)
  self.assertEqual(self.req('/api/drafts/a.json/backup')[1]['document']['blocks'][0]['content'][0]['text'],'日本語')
  code, listing = self.req('/api/drafts')
  self.assertEqual(code, 200)
  self.assertEqual(listing['files'], ['a.json'])
  self.assertEqual(listing['entries'], [{'name': 'a.json'}])
  title = {'id': 'h', 'type': 'heading', 'content': [{'type': 'text', 'text': '題名 '}, {'type': 'strong', 'text': 'テスト'}]}
  self.assertEqual(self.req('/api/drafts/a.json', {'revision': self.req('/api/drafts/a.json')[1]['revision'],
                                                   'document': {'version': 2, 'blocks': [title, *doc['blocks']]}})[0], 200)
  self.assertEqual(self.req('/api/drafts')[1]['entries'], [{'name': 'a.json', 'title': '題名 テスト'}])

  (self.root/'a.json').write_text('broken');self.assertEqual(self.req('/api/drafts/a.json')[0],422);self.assertEqual(self.req('/api/drafts/a.json/backup')[0],200)
 def test_write_failure_keeps_original(self):
  doc={'version':2,'blocks':[]};_,first=self.req('/api/drafts/a.json',{'revision':None,'document':doc})
  before=(self.root/'a.json').read_bytes()
  with patch.object(module, 'atomic', side_effect=OSError('disk full')):
   self.assertEqual(self.req('/api/drafts/a.json',{'revision':first['revision'],'document':doc})[0],500)
  self.assertEqual((self.root/'a.json').read_bytes(),before)
 def test_security(self):
  doc={'version':2,'blocks':[]};body={'revision':None,'document':doc}
  self.assertEqual(self.req('/api/drafts/a.json',body,{'Content-Type':'application/json','Origin':'https://evil.test'})[0],403)
  self.assertEqual(self.req('/api/drafts/../a.json',body)[0],400)
  (self.root/'link.json').symlink_to('/tmp/outside-studio.json');self.assertEqual(self.req('/api/drafts/link.json',body)[0],400)
  self.assertEqual(self.req('/.git/config')[0],404)
  self.assertEqual(self.req('/api/drafts/a.json',{'revision':None,'document':{'version':2,'blocks':[{'id':'x','type':'paragraph','content':[{'type':'bad','text':'x'}]}]}})[0],400)
if __name__=='__main__':unittest.main()
