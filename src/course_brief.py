"""A one-page monthly brief for a planning unit: the decision tool proposed in Section 6.

For each category it gives what a planner would read at the start of a month, using only
data up to the last complete month (October 2026):

    forecast        ETS forecast for next month (November 2026)
    plan            90th percentile of that forecast, the plan of Section 5.4
    last year       the same month last year, as a cross-check
    error monitor   the CUSUM of Section 5.3, run on one-month-ahead errors up to October
                    2026, as a share of the alarm threshold, with the latest alarm
    action          the rule of Section 6: plan to the 90th percentile; if the monitor is
                    close to or past its threshold, review the series before the plan is set

Writes results/course/monthly_brief.csv and figures/course/monthly_brief.png.

Usage:
    python src/course_brief.py      # about 1 minute
"""
from __future__ import annotations

import os

os.environ.setdefault("OPENBLAS_CORETYPE", "Haswell")

import pandas as pd
from statsforecast import StatsForecast
from statsforecast.models import AutoETS

from course_data import COURSE_FIGURES, COURSE_RESULTS, SEASON, citywide_series
from monitoring import ALLOWANCE, THRESHOLD, Z80

FIRST_ORIGIN = pd.Timestamp("2019-12-01")
REVIEW_SHARE = 0.75  # monitor at 75% of its threshold or more: review before planning


def monitor(z: pd.Series) -> tuple[float, float, str | None]:
    """Run the two-sided CUSUM to the end; return both sums and the last alarm."""
    up = down = 0.0
    last = None
    for month, value in z.items():
        up = max(0.0, up + value - ALLOWANCE)
        down = max(0.0, down - value - ALLOWANCE)
        if up > THRESHOLD or down > THRESHOLD:
            last = f"{month:%b %Y} ({'above' if up > THRESHOLD else 'below'})"
            up = down = 0.0
    return up, down, last


def main() -> None:
    series = citywide_series()
    last_month = series["ds"].max()
    sf = StatsForecast(models=[AutoETS(season_length=SEASON)], freq="MS", n_jobs=1)

    n_windows = int((series["ds"].drop_duplicates() > FIRST_ORIGIN).sum())
    cv = sf.cross_validation(df=series, h=1, n_windows=n_windows, step_size=1, level=[80])
    cv["z"] = (cv["y"] - cv["AutoETS"]) / ((cv["AutoETS-hi-80"] - cv["AutoETS-lo-80"]) / (2 * Z80))

    ahead = sf.forecast(df=series, h=1, level=[80])
    rows = []
    for cat, g in ahead.groupby("unique_id"):
        target = g["ds"].iloc[0]
        history = series[series["unique_id"] == cat].set_index("ds")["y"]
        up, down, last = monitor(cv[cv["unique_id"] == cat].set_index("ds")["z"].sort_index())
        level = max(up, down) / THRESHOLD
        rows.append({
            "category": cat,
            "month": f"{target:%B %Y}",
            "forecast": round(float(g["AutoETS"].iloc[0])),
            "plan_90th_percentile": round(float(g["AutoETS-hi-80"].iloc[0])),
            "same_month_last_year": int(history[target - pd.DateOffset(years=1)]),
            "last_month_recorded": int(history[last_month]),
            "monitor_share_of_threshold": round(level, 2),
            "monitor_direction": "above" if up >= down else "below",
            "last_alarm": last or "none",
            "action": "Review the series before setting the plan" if level >= REVIEW_SHARE
                      else "Plan to the 90th percentile",
        })
    brief = pd.DataFrame(rows)
    COURSE_RESULTS.mkdir(parents=True, exist_ok=True)
    brief.to_csv(COURSE_RESULTS / "monthly_brief.csv", index=False)
    print(f"Data to {last_month:%B %Y}\n")
    print(brief.to_string(index=False))
    figure(brief, last_month)


def figure(brief: pd.DataFrame, last_month: pd.Timestamp) -> None:
    import matplotlib.pyplot as plt

    import figures

    fig, ax = plt.subplots(figsize=(10, 3.2))
    ax.axis("off")
    cols = ["Category", "Forecast", "Plan (90th pct)", "Same month\nlast year",
            "Error monitor", "Last alarm", "Action"]
    cells = [[r.category, f"{r.forecast:,}", f"{r.plan_90th_percentile:,}",
              f"{r.same_month_last_year:,}", f"{r.monitor_share_of_threshold:.0%} {r.monitor_direction}",
              r.last_alarm, r.action] for r in brief.itertuples()]
    table = ax.table(cellText=cells, colLabels=cols, loc="center", cellLoc="left", colLoc="left",
                     colWidths=[0.15, 0.08, 0.10, 0.09, 0.11, 0.15, 0.30])
    table.auto_set_font_size(False)
    table.set_fontsize(8.5)
    table.scale(1, 1.6)
    for (r, c), cell in table.get_celld().items():
        cell.set_edgecolor(figures.GRID)
        if r == 0:
            cell.set_text_props(weight="bold")
    ax.set_title(f"Monthly brief for {brief['month'].iloc[0]} (data to {last_month:%B %Y})",
                 loc="left")
    fig.tight_layout()
    COURSE_FIGURES.mkdir(parents=True, exist_ok=True)
    fig.savefig(COURSE_FIGURES / "monthly_brief.png", dpi=200, bbox_inches="tight")


if __name__ == "__main__":
    main()
