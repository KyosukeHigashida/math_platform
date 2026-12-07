"""Local-only studio: python3 studio/server.py (Python standard library only)."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
from http.server import SimpleHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parent.parent
LIMIT = 5_000_000


def validate(doc):
    if not isinstance(doc, dict) or doc.get('version') not in (1, 2):
        raise ValueError('対応していない原稿形式です')
    if 'lesson' in doc and (doc['lesson'] not in ('fibers', 'sets') or
                            not isinstance(doc.get('sourceRevision'), str) or
                            not re.fullmatch(r'[a-f0-9]{64}', doc['sourceRevision'])):
        raise ValueError('既存教材の参照が不正です')
    blocks = doc.get('blocks')
    if not isinstance(blocks, list) or len(blocks) > 500:
        raise ValueError('ブロック数が不正です')
    ids = set()
    for block in blocks:
        if not isinstance(block, dict) or not isinstance(block.get('id'), str) or not block['id'] or block['id'] in ids:
            raise ValueError('ブロックIDが不正です')
        ids.add(block['id'])
        if 'slot' in block and (not doc.get('lesson') or block['slot'] != block['id']):
            raise ValueError('既存教材の本文参照が不正です')
        if block.get('pairSide') not in (None, 'left', 'right'):
            raise ValueError('図の配置が不正です')
        if block.get('type') not in ('heading', 'paragraph', 'formula', 'image', 'interactive', 'reservation'):
            raise ValueError('ブロック種別が不正です')
        for key in ('text', 'src', 'alt', 'ref', 'instructions', 'state', 'layout', 'rowId', 'slot', 'pairSide'):
            if key in block and not isinstance(block[key], str):
                raise ValueError('文字列フィールドが不正です')
        for key in ('height', 'width', 'space'):
            if key in block and (type(block[key]) not in (int, float) or not 0 <= block[key] <= 2000):
                raise ValueError('組版寸法が不正です')
        if doc['version'] == 2 and block['type'] in ('heading', 'paragraph') and 'content' not in block:
            raise ValueError('本文がありません')
        if 'content' in block:
            if not isinstance(block['content'], list) or len(block['content']) > 10000:
                raise ValueError('インライン要素が不正です')
            for node in block['content']:
                if not isinstance(node, dict) or node.get('type') not in ('text', 'math', 'strong', 'paragraph-break', 'line-break') or not isinstance(node.get('text'), str):
                    raise ValueError('インライン要素が不正です')
    return doc

def draft_entry(path):
    """Read enough of a small draft to expose only its title and source kind."""
    entry = {'name': path.name}
    try:
        with open(path, 'rb', opener=lambda name, flags: os.open(
                name, flags | os.O_NOFOLLOW | os.O_NONBLOCK)) as stream:
            data = stream.read(256 * 1024 + 1)
        if len(data) > 256 * 1024:
            return entry
        doc = json.loads(data)
        if not isinstance(doc, dict):
            return entry
        if doc.get('lesson') in ('fibers', 'sets'):
            entry['lesson'] = doc['lesson']
        blocks = doc.get('blocks')
        if not isinstance(blocks, list):
            return entry
        for block in blocks:
            if not isinstance(block, dict) or block.get('type') != 'heading':
                continue
            title = block.get('text', '')
            if isinstance(block.get('content'), list):
                title = ''.join(node['text'] for node in block['content']
                                if isinstance(node, dict) and node.get('type') in ('text', 'strong')
                                and isinstance(node.get('text'), str))
            if isinstance(title, str) and title.strip():
                entry['title'] = ' '.join(title.split())[:160]
                break
    except (OSError, ValueError):
        pass
    return entry


def digest(data):
    return hashlib.sha256(data).hexdigest() if data is not None else None


def atomic(path, data):
    fd, temp = tempfile.mkstemp(prefix='.saving-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
        directory = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def allowed(self):
        port = self.server.server_port
        hosts = {f'localhost:{port}', f'127.0.0.1:{port}'}
        origin = self.headers.get('Origin')
        return (self.headers.get('Host') in hosts
                and (origin is None or origin in {f'http://{h}' for h in hosts})
                and self.headers.get('Sec-Fetch-Site') not in ('cross-site',))

    def reply(self, code, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def path_for(self, name):
        if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.json', name):
            raise ValueError('原稿名は英数字・ハイフン・アンダースコアと.jsonです')
        path = self.server.drafts / name
        for candidate in (path, path.with_suffix('.json.bak')):
            if candidate.is_symlink() or candidate.resolve().parent != self.server.drafts:
                raise ValueError('リンク先のファイルは操作できません')
        return path

    def do_HEAD(self):
        self.reply(405, {'error': 'Method not allowed'})

    def do_GET(self):
        if not self.allowed():
            return self.reply(403, {'error': 'localhostから開いてください'})
        route = unquote(urlsplit(self.path).path)
        try:
            if route == '/api/drafts':
                paths = sorted(p for p in self.server.drafts.glob('*.json')
                               if not p.is_symlink() and p.is_file())
                return self.reply(200, {'files': [p.name for p in paths],
                                        'entries': [draft_entry(p) for p in paths],
                                        'directory': str(self.server.drafts)})
            if route.startswith('/api/drafts/'):
                name = route.removeprefix('/api/drafts/')
                backup = name.endswith('/backup')
                if backup:
                    name = name[:-7]
                path = self.path_for(name)
                if backup:
                    path = path.with_suffix('.json.bak')
                if path.stat().st_size > LIMIT:
                    return self.reply(413, {'error': '原稿は5MB以下にしてください'})
                data = path.read_bytes()
                try:
                    doc = validate(json.loads(data))
                except (ValueError, TypeError):
                    return self.reply(422, {'error': '原稿が破損しています。バックアップを確認してください', 'revision': digest(data)})
                return self.reply(200, {'document': doc, 'revision': digest(data), 'path': str(path)})
            # Only editor and published-site inputs are served, never drafts/.git.
            target = (ROOT / route.lstrip('/')).resolve()
            allowed = ((target.is_relative_to(ROOT / 'assets')) or
                       (target.parent == ROOT and target.suffix == '.html') or
                       (target.parent == ROOT / 'studio' and target.suffix in ('.html', '.js', '.css')) or
                       target in (ROOT / 'studio/lessons/fibers.html', ROOT / 'studio/lessons/sets.html') or
                       route in ('/studio/', '/'))
            if not allowed or target.is_relative_to(self.server.drafts):
                return self.reply(404, {'error': 'Not found'})
            return super().do_GET()
        except FileNotFoundError:
            self.reply(404, {'error': '原稿が見つかりません'})
        except (ValueError, OSError) as error:
            self.reply(400, {'error': str(error)})

    def do_PUT(self):
        if not self.allowed() or self.headers.get('Content-Type') != 'application/json':
            return self.reply(403, {'error': '許可されていない保存要求です'})
        try:
            route = unquote(urlsplit(self.path).path)
            if not route.startswith('/api/drafts/'):
                return self.reply(404, {'error': 'Not found'})
            path = self.path_for(route.removeprefix('/api/drafts/'))
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= LIMIT:
                return self.reply(413, {'error': '原稿は5MB以下にしてください'})
            body = json.loads(self.rfile.read(size))
            doc = validate(body['document'])
            old = path.read_bytes() if path.exists() else None
            if body.get('revision') != digest(old):
                return self.reply(409, {'error': '外部で変更されています。別名保存またはディスク版の読込を選んでください'})
            data = (json.dumps(doc, ensure_ascii=False, indent=2, allow_nan=False) + '\n').encode()
            if len(data) > LIMIT:
                return self.reply(413, {'error': '原稿は5MB以下にしてください'})
            if old is not None:
                try:
                    validate(json.loads(old))
                except (ValueError, TypeError):
                    pass  # Preserve the last healthy backup when restoring corruption.
                else:
                    atomic(path.with_suffix('.json.bak'), old)
            if (path.read_bytes() if path.exists() else None) != old:
                return self.reply(409, {'error': '保存直前に外部変更を検出しました'})
            atomic(path, data)
            self.reply(200, {'revision': digest(data), 'path': str(path)})
        except (ValueError, KeyError, TypeError) as error:
            self.reply(400, {'error': str(error)})
        except OSError as error:
            self.reply(500, {'error': '保存失敗: ' + str(error)})


def serve(port=3000, drafts=None):
    drafts = Path(drafts or ROOT / 'studio/drafts').resolve()
    drafts.mkdir(parents=True, exist_ok=True)
    # A single server process owns this directory; OS lock is released on exit.
    import fcntl
    lock = open(drafts / '.studio.lock', 'a')
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    server = HTTPServer(('127.0.0.1', port), Handler)
    server.drafts = drafts
    print(f'制作スタジオ: http://localhost:{server.server_port}/studio/\n保存先: {drafts}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=3000)
    parser.add_argument('--drafts', type=Path)
    args = parser.parse_args()
    serve(args.port, args.drafts)
