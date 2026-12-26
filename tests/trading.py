import runpy, unittest
api=runpy.run_path('scripts/refresh-trades.py')

class TestTrades(unittest.TestCase):
    def test_owner_and_matching(self):
        text='Filing ID #42\nState/District: WA01\nStatus: Member\nSP Example (EX) [ST] S (partial) 11/01/2026 11/02/2026 $1,001 - $15,000'
        def parse(s):
            return api['parse'](s,'42','WA01',dict(slug='test'),'2026-11-05','url')
        self.assertEqual(parse(text)[0]['owner'],'Spouse')
        self.assertEqual(parse(text.replace('SP ',''))[0]['owner'],'Unknown')
        for src in ['42','WA01','Member','[ST]','11/01/2026']:
            self.assertFalse(parse(text.replace(src,'12/01/2026')))
    def test_publish_only_changed_records(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        with TemporaryDirectory() as folder:
            path=Path(folder)/'house.json'
            path.write_text('prior snapshot')
            self.assertFalse(api['publish'](path,{'a':1},{'a':1}))
            self.assertEqual(path.read_text(),'prior snapshot')
            self.assertTrue(api['publish'](path,{'a':1},{'a':2}))
            self.assertIn('"a": 2',path.read_text())

    def test_senate_retry(self):
        from unittest.mock import patch
        from urllib.error import HTTPError
        from io import BytesIO
        calls=[]
        def request(url,timeout):
            calls.append(url)
            if len(calls)<3:
                raise HTTPError('test',503,'unavailable',{},None)
            return BytesIO(b'archive')
        with patch.dict(api['download'].__globals__,urlopen=request,sleep=lambda _:None):
            self.assertEqual(api['download'](api['senate_url']),b'archive')
            self.assertIn('api.github.com/repos/LuxAlgo/',calls[-1].full_url)

    def test_senate(self):
        with self.assertRaises(ValueError):
            api['senate']([])
        self.assertEqual(len(api['roster']),len(api['people']))

unittest.main()
