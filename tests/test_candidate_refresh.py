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

    def test_short_house_page_and_query_order(self):
        for href in ('?rollnumber=383&amp;year=2026','?year=2026&rollnumber=383','/evs/2026/roll383'):
            self.assertEqual(r.house_window(f'119th Congress <a href="{href}">383</a>',2026),list(range(383,371,-1)))
        for html in ('119th Congress', '119 <a href="?year=2025&rollnumber=383">', '<a href="?year=2026&rollnumber=383">'):
            with self.assertRaises(ValueError):
                r.house_window(html,2026)

    def national(self,folder):
        import sys
        spec=importlib.util.spec_from_file_location("national",Path(r.__file__).with_name("national-research.py"))
        module=importlib.util.module_from_spec(spec)
        with patch.object(sys,"argv",["national",folder,"test"]),patch.object(Path,"read_text",return_value='{"people":[]}'):
            spec.loader.exec_module(module)
        module.OUT=Path(folder)
        return module

    def test_partial_refresh_keeps_other_sources(self):
        import subprocess, os
        with tempfile.TemporaryDirectory() as folder:
            n=self.national(folder)
            with patch("builtins.print"),patch.object(n.subprocess,"run",side_effect=[None,subprocess.TimeoutExpired("bills",10),None,subprocess.CalledProcessError(1,"votes")]),patch.object(n,"apply_source") as apply,patch.dict(os.environ,{"GITHUB_STEP_SUMMARY":""}),patch.object(n.dt,"date",wraps=n.dt.date) as date:
                date.today.return_value=date(2026,12,22)
                with self.assertRaises(SystemExit) as error:
                    n.refresh()
                self.assertEqual(error.exception.code,2)
                self.assertEqual([c.args[0] for c in apply.call_args_list],["finance","personal"])

    def test_incremental_vote_archive(self):
        with tempfile.TemporaryDirectory() as folder:
            n=self.national(folder)
            session={"expected":13,"rows":[{"number":i} for i in range(13,0,-1)]}
            n.store_group("house-2026",session)
            index=Path(folder)/"index"
            index.write_text('119 <a href="?year=2026&rollnumber=14">')
            def vote(cache,office,year,num,roster):
                (cache/f"h-{year}-{num}.xml").write_text("<root/>")
                return {"number":num,"votes":{str(i):"Yea" for i in range(350)}}
            with patch.object(n,"read",side_effect=[{},{"sessions":{"house-2026":session}}]),patch.object(n.base,"fetch",return_value=index),patch.object(n.research,"official_roll",side_effect=vote) as fetch:
                n.roll_data(True)
                self.assertEqual([c.args[3] for c in fetch.call_args_list],[14,13,12,11])
            (n.OUT/"snapshot.json").write_text('{"sessions":["house-2026"]}')
            n.apply_source("votes")
            updated=n.unpack("house-2026")
            self.assertEqual(updated["expected"],14)
            n.save("votes",{"sessions":{"house-2026":session}})
            with self.assertRaises(ValueError):
                n.apply_source("votes")
            self.assertEqual(updated,n.unpack("house-2026"))
    def test_member_updates_merge_without_overwriting_peers(self):
        with tempfile.TemporaryDirectory() as folder:
            research=self.national(folder).research
            old={"members":{"a":{"outside":1},"b":{"outside":2}}}
            def check(cache,roster,prior):
                slug=roster[0][0]
                updated=copy.deepcopy(prior)
                updated["members"][slug]["contact"]=slug
                return updated, []
            with patch.object(research,"single_member_stats",side_effect=check):
                data,errors=research.bill_stats(Path(folder),[("a","A"),("b","B")],old)
            self.assertFalse(errors)
            self.assertEqual(data["members"],{"a":{"outside":1,"contact":"a"},"b":{"outside":2,"contact":"b"}})
            self.assertNotIn("contact",old["members"]["a"])

if __name__=="__main__": unittest.main()
