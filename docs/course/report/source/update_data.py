"""Refresh report/data.json from the course repository's results (district, alarm, brief)."""
import json
from pathlib import Path

import pandas as pd

HERE = Path(__file__).parent
R = Path(__file__).resolve().parents[4] / "results" / "course"
d = json.loads((HERE / "data.json").read_text())

g = pd.read_csv(R / "geo_between_districts.csv")
d["geo_between_cols"] = list(g.columns)
d["geo_between"] = g.astype(object).where(g.notna(), None).values.tolist()
s = pd.read_csv(R / "geo_surge.csv")
d["geo_surge_cols"] = list(s.columns)
d["geo_surge"] = s.astype(object).where(s.notna(), None).values.tolist()

r = pd.read_csv(R / "census_forecast_ratios.csv")
fmt = lambda x: f"{x.error_ratio:.3f} ({x.ci_low:.3f}–{x.ci_high:.3f})"
rows = []
for period, label in [("Origins from 2023", "From 2023 (40)"), ("All origins", "All (77)")]:
    for comp, name in [("Baseline + census / Baseline", "Baseline + census characteristics"),
                       ("Census instead of district / Baseline", "Census characteristics instead of district ID")]:
        q = r[(r.period == period) & (r.comparison == comp)].set_index("horizon")
        rows.append([name, label] + [fmt(q.loc[h]) for h in ["All horizons", "1 month", "6 months"]])
main = r[(r.period == "Origins from 2023") & (r.horizon == "All horizons")].set_index("comparison")
add, rep = main.loc["Baseline + census / Baseline"], main.loc["Census instead of district / Baseline"]
d["cf"] = {"rows": rows, "add": fmt(add), "replace": fmt(rep),
           "add_pct": f"{(add.error_ratio - 1) * 100:.1f}%", "replace_pct": f"{(rep.error_ratio - 1) * 100:.1f}%"}

a = pd.read_csv(R / "alarm_response.csv")
a = a[a.horizons == "One month ahead"].pivot(index="rule", columns="period", values="cost")
labels = {"No response": "No change: 90th percentile",
          "Wider after upward": "After an upward alarm: 97.5th percentile (chosen)",
          "Shift after upward": "After an upward alarm: add recent mean error",
          "Shift both ways": "After any alarm: add recent mean error",
          "Always raise": "Always the 97.5th percentile"}
d["alarm"] = {"rows": [[labels[k], f"{a.loc[k, 'Development']:.3f}", f"{a.loc[k, 'Evaluation']:.3f}"] for k in labels],
              "test_chosen": f"{a.loc['Wider after upward', 'Evaluation']:.3f}",
              "test_none": f"{a.loc['No response', 'Evaluation']:.3f}"}

b = pd.read_csv(R / "monthly_brief.csv")
d["brief"] = [[x.category, f"{x.forecast:,}", f"{x.plan_90th_percentile:,}", f"{x.same_month_last_year:,}",
               f"{x.monitor_share_of_threshold:.0%} ({x.monitor_direction})", x.last_alarm, x.action]
              for x in b.itertuples()]
(HERE / "data.json").write_text(json.dumps(d, ensure_ascii=False))
print(json.dumps({k: d[k] for k in ["cf", "alarm"]}, ensure_ascii=False, indent=1))
