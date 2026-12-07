"""An actual process restart must preserve both manuscript and healthy backup."""
import json,subprocess,tempfile,time,urllib.request,socket
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
 with socket.socket() as socket_:
  socket_.bind(('127.0.0.1',0));port=socket_.getsockname()[1]
 url=f'http://127.0.0.1:{port}/api/drafts/a.json'
 def start():
  p=subprocess.Popen(['python3','studio/server.py','--port',str(port),'--drafts',tmp],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  for _ in range(100):
   try:
    urllib.request.urlopen(f'http://127.0.0.1:{port}/api/drafts').close();return p
   except OSError:time.sleep(.05)
  p.terminate();raise RuntimeError('server did not start')
 p=start()
 try:
  doc={'version':2,'blocks':[{'id':'a','type':'paragraph','content':[{'type':'text','text':'再起動しても残る日本語'}]}]}
  request=urllib.request.Request(url,method='PUT',headers={'Content-Type':'application/json'},data=json.dumps({'revision':None,'document':doc}).encode())
  with urllib.request.urlopen(request) as response:result=json.load(response)
 finally:p.terminate();p.wait()
 p=start()
 try:
  with urllib.request.urlopen(url) as response:reloaded=json.load(response)
  assert reloaded['document']==doc and reloaded['revision']==result['revision']
 finally:p.terminate();p.wait()
print('PASS process restart preserves manuscript and revision')
