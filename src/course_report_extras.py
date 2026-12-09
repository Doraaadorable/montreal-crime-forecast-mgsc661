"""Extra numbers and the revised Figure 4 for the final report.

Uses the committed backtest forecasts and the same moving-block bootstrap as
significance.py (blocks of 12 forecast dates, 5,000 resamples, seed 0).

    results/course/report_extra_ratios.csv        one-month ratios by category, the
                                                  three-month ETS ratio, ARIMA vs ETS by horizon
    results/course/report_model_summary.csv       MASE, 80%/95% coverage and interval score by model
    figures/course/vehicle_theft_alarms.png       Figure 4, with the legend outside the plot

Usage:
    python src/course_report_extras.py     # a few seconds; place this file in src/
"""
from __future__ import annotations

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

import figures
from course_data import COURSE_FIGURES, COURSE_RESULTS, ROOT
from significance import block_bootstrap_ratio


def ratio(d: pd.DataFrame, a: str, b: str) -> tuple[float, float, float]:
    total = lambda m: (d[d["model"] == m].groupby("cutoff")["abs_scaled_error"]
                       .sum().sort_index().to_numpy())
    return block_bootstrap_ratio(total(a), total(b))


def extra_ratios(long: pd.DataFrame) -> pd.DataFrame:
    rows = []

    def add(label: str, d: pd.DataFrame, a: str, b: str) -> None:
        r, lo, hi = ratio(d, a, b)
        rows.append({"comparison": label, "error_ratio": round(r, 3),
                     "ci_low": round(lo, 3), "ci_high": round(hi, 3)})

    h1 = long[long["horizon"] == 1]
    for cat in sorted(long["unique_id"].unique()):
        add(f"ETS vs same month last year, 1 month ahead: {cat}",
            h1[h1["unique_id"] == cat], "AutoETS", "SeasonalNaive")
    add("ETS vs same month last year: 3 months ahead", long[long["horizon"] == 3],
        "AutoETS", "SeasonalNaive")
    for h in (1, 3, 6):
        add(f"ARIMA vs ETS: {h} month{'s' if h > 1 else ''} ahead",
            long[long["horizon"] == h], "AutoARIMA", "AutoETS")
    return pd.DataFrame(rows)


def model_summary(long: pd.DataFrame) -> pd.DataFrame:
    cols = {"abs_scaled_error": "MASE", "covered80": "coverage80", "covered95": "coverage95",
            "interval_score80": "interval_score80"}
    parts = [long[long["model"].isin(["SeasonalNaive", "AutoETS", "AutoARIMA"])]]
    for name in ("ols_forecasts.parquet", "dlr_forecasts.parquet"):
        parts.append(pd.read_parquet(COURSE_RESULTS / name))
    both = pd.concat([p[["model", *cols]] for p in parts])
    return both.groupby("model")[list(cols)].mean().rename(columns=cols).round(3).reset_index()


def fig_vehicle_theft_alarms(long: pd.DataFrame) -> None:
    f = long[(long["unique_id"] == "Vehicle theft") & (long["model"] == "AutoETS")
             & (long["horizon"] == 3)].sort_values("ds")
    alarms = pd.read_csv(ROOT / "results" / "monitoring_alarms.csv", parse_dates=["month"])
    alarms = alarms[(alarms["category"] == "Vehicle theft") & (alarms["direction"] == "above forecast")]
    color = figures.MODEL_COLORS["AutoETS"]
    fig, ax = plt.subplots(figsize=(9, 4.0))
    ax.fill_between(f["ds"], f["lo80"].clip(lower=0), f["hi80"], color=color, alpha=0.18, lw=0,
                    label="80% interval")
    ax.plot(f["ds"], f["forecast"], color=color, lw=2, label="ETS forecast made 3 months earlier")
    ax.plot(f["ds"], f["y"], color=figures.INK, lw=1.6, label="Recorded")
    for i, month in enumerate(alarms["month"]):
        ax.axvline(month, color=figures.MODEL_COLORS["SeasonalNaive"], lw=1.4,
                   label="Upward CUSUM alarm" if i == 0 else None)
        left = i == 0
        ax.text(month + np.timedelta64(-12 if left else 12, "D"), 1440, f"{month:%b %Y}",
                ha="right" if left else "left", va="center", fontsize=8.5, color=figures.MUTED)
    ax.set_ylim(0, 1520)
    ax.set_ylabel("Vehicle thefts per month")
    ax.set_title("Vehicle theft: forecasts and intervals lag the surge; the error monitor flags it by July 2021")
    ax.grid(axis="x", visible=False)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.1), ncol=4, fontsize=8.5,
              handlelength=1.8, columnspacing=1.6)
    fig.savefig(COURSE_FIGURES / "vehicle_theft_alarms.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    long = pd.read_parquet(ROOT / "results" / "backtest_forecasts.parquet")
    extra_ratios(long).to_csv(COURSE_RESULTS / "report_extra_ratios.csv", index=False)
    model_summary(long).to_csv(COURSE_RESULTS / "report_model_summary.csv", index=False)
    fig_vehicle_theft_alarms(long)
    print("Written to", COURSE_RESULTS, "and", COURSE_FIGURES)


if __name__ == "__main__":
    main()
