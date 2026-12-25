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
    def test_senate(self):
        with self.assertRaises(ValueError):
            api['senate']([])
        self.assertEqual(len(api['roster']),len(api['people']))

unittest.main()
