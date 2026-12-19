"""Offline safety checks for the candidate updater."""
import copy
import csv
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

SPEC = importlib.util.spec_from_file_location("refresh", Path(__file__).resolve().parents[1]/"scripts/refresh-candidate-data.py")
r = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(r)

class RefreshTests(unittest.TestCase):
    def setUp(self):
        self.previous = {"from":"2025-01-01","to":"2026-09-30","receipts":1000,"spending":900,"cash":100,
                         "itemized":200,"unitemized":100,"party":100,"otherCommittee":200,"candidate":0,"transfers":0,"committee":"C00000001"}
        self.row = {names[0]:str(self.previous[k]) for k,names in r.MONEY.items()}
        self.row.update(Coverage_Start_Date="01/01/2025",Coverage_End_Date="09/30/2026")

    def test_same_summary_does_not_change_snapshot(self):
        self.assertEqual(r.financial_row(self.row,"csv",self.previous),self.previous)

    def test_changed_amount_and_coverage(self):
        row = {**self.row,"Total_Receipt":"1200","Coverage_End_Date":"11/23/2026"}
        updated = r.financial_row(row,"csv",self.previous)
        self.assertEqual((updated["receipts"],updated["to"]),(1200,"2026-11-23"))
        self.assertEqual(self.previous["receipts"],1000)

    def test_refuse_missing_inconsistent_or_regressed_records(self):
        for changes in ({"Total_Receipt":"0"},{"Total_Receipt":"NaN"},{"Individual_Itemized_Contribution":"10000"},
                        {"Coverage_End_Date":"09/29/2026"},{"Coverage_Start_Date":"01/01/2023"},{"Total_Receipt":"-20"}):
            with self.subTest(changes=changes), self.assertRaises((ValueError,ArithmeticError)):
                r.financial_row({**self.row,**changes},"csv",self.previous)
        missing = self.row.copy(); del missing["Total_Receipt"]
        with self.assertRaises(KeyError): r.financial_row(missing,"csv",self.previous)

    def test_declared_api_scope_uses_same_fields(self):
        row = {names[1]:str(self.previous[k]) for k,names in r.MONEY.items()}
        row.update(coverage_start_date="2025-01-01T00:00:00",coverage_end_date="2026-09-30T00:00:00")
        self.assertEqual(r.financial_row(row,"api",self.previous),self.previous)

    def test_no_op_save_preserves_file(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(r,"CONTENT",Path(tmp)):
            path = Path(tmp)/"candidate-recent-votes.json"
            path.write_text('{"hello":1}\n')
            before = path.stat().st_mtime_ns
            self.assertFalse(r.save(path.name,{"hello":1},{"hello":1}))
            self.assertEqual(path.stat().st_mtime_ns,before)
            self.assertTrue(r.save(path.name,{"hello":1},{"hello":2}))
            self.assertEqual(json.loads(path.read_text()),{"hello":2})

    def test_house_index_preserves_reviewed_holdings(self):
        roster = [["suzan-delbene","D000617","H0WA08046","D",1]]
        with tempfile.TemporaryDirectory() as tmp:
            cache = Path(tmp)
            yr = r.dt.datetime.now(r.dt.timezone.utc).year
            header = "Prefix\tLast\tFirst\tSuffix\tFilingType\tStateDst\tYear\tFilingDate\tDocID\n"
            for y in (yr-1,yr):
                with zipfile.ZipFile(cache/f"{y}FD.zip","w") as z:
                    rows = [f"Hon.\tDelBene\tSuzan K.\t\tP\tWA01\t{y}\t5/15/{y}\t20000001"]
                    rows += [f"\tOther\tName\t\tP\tWA02\t{y}\t5/16/{y}\t{20000002+i}" for i in range(11)]
                    z.writestr(f"{y}FD.txt",header+"\n".join(rows))
            result = r.house_filings(cache,roster,{"members":{}})
            self.assertEqual(result["members"]["suzan-delbene"]["indexYear"],yr)
            self.assertNotIn("holdings",result["members"]["suzan-delbene"])
            self.assertEqual(r.house_filings(cache,roster,result),result)

if __name__=="__main__": unittest.main()
