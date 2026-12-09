# MGSC 661 Group 6: code for the final report

*When Can Montréal's Monthly Crime Forecasts Be Trusted for Planning?*

Everything in the report can be rebuilt from this folder. No download is needed: the data
are frozen in `data/`.

## Run

```bash
pip install -r requirements.txt pytest
python src/course_run_all.py      # about 15 minutes on 4 cores; rewrites results/course and figures/course
pytest -q                         # method checks, a few seconds
Rscript course/r/check_first_origin.R   # optional: the first-date fits in R (fpp2), as in the labs
```

Python 3.13 with the versions in `requirements.txt`. The R check needs `install.packages("fpp2")`.
The outputs shipped in `results/course` and `figures/course` are the ones in the report;
rerunning reproduces them.

## Workflow

```
data/snapshots/2026-11-15.csv.gz   monthly incident counts, 2015-01 to 2026-10, frozen from the
                                   15 Nov 2026 download of the SPVM open data
data/bilan/                        official monthly statistics (Bilan), for the consistency check
data/geo/                          2021 census characteristics by police district
results/backtest_forecasts.parquet ETS, ARIMA and benchmark forecasts at 77 rolling origins
results/*.csv                      summaries of those forecasts (accuracy, error ratios,
                                   coverage, planning, CUSUM alarms), made by the underlying
                                   study from the same download
        │
        ▼
src/course_run_all.py runs, in order:
  1 course_ols.py              PoC regression (trend + month dummies) at the same 77 origins;
                               Durbin–Watson, Ljung–Box, HAC errors
  2 course_dlr.py              the same regression with ARIMA errors (Lecture 11)
  3 course_structure.py        ETS / ARIMA structures chosen at every origin; residual checks
  4 course_bilan_check.py      incident file against the official statistics
  5 course_geo.py              census characteristics and district differences
  6 course_census_forecast.py  do census characteristics improve district forecasts?
  7 course_alarm_response.py   should the plan change after an error-monitor alarm?
  8 course_brief.py            one-page monthly brief for November 2026 (decision tool)
  9 course_figures.py          Figures 1 and 2
 10 course_report_extras.py    Figure 4, Table A1, one-month error ratios by category
        │
        ▼
results/course/*.csv           tables behind every number in the report
figures/course/*.png           report figures
```

## Where each part of the report comes from

| Report | Script | Output |
|---|---|---|
| Table 1, Section 2 (PoC recap) | `course_ols.py` | `results/course/ols_*` |
| Figure 1 (rolling origins), Figure 2 (error by horizon) | `course_figures.py` | `figures/course/rolling_origins.png`, `mase_by_horizon_with_ols.png` |
| Table 2, 5.1, Appendix D (error ratios) | `course_ols.py`, `course_dlr.py`, `course_report_extras.py`; other ETS and ARIMA ratios from the underlying study | `results/course/ols_comparisons.csv`, `dlr_comparisons.csv`, `report_extra_ratios.csv`, `results/significance.csv` |
| Table A1 (accuracy and coverage by model) | `course_report_extras.py` | `results/course/report_model_summary.csv` |
| 5.2, Figure 3, Appendix B and C (diagnostics, structures) | `course_ols.py`, `course_dlr.py`, `course_structure.py`, `course/r/check_first_origin.R` | `results/course/ols_first_origin_*`, `dlr_first_origin_checks.csv`, `structure_*`, `residual_checks_first_origin.csv`, `course/r/r_first_origin_structures.csv` |
| 5.3, Figure 4 (vehicle theft and alarms) | `course_report_extras.py`; alarms in `results/monitoring_alarms.csv` | `figures/course/vehicle_theft_alarms.png` |
| 5.3, Figure 5 (interval coverage by year) | underlying study | `figures/fig3_coverage_by_year.png`, `results/raw_coverage_by_year.csv` |
| 5.4, Table 3 (planning) | underlying study | `results/planning_one_month_ahead*.csv` |
| 5.4, Appendix G (alarm responses) | `course_alarm_response.py` | `results/course/alarm_response*.csv` |
| Appendix E (approaches dropped) | underlying study | `results/calibration_by_year.csv`, `adaptation_ratios.csv`, `significance.csv` |
| 5.5, Appendix F (district characteristics) | `course_geo.py`, `course_census_forecast.py` | `results/course/geo_*`, `census_forecast_*.csv`, `figures/course/geo_feasibility.png` |
| Appendix A (official statistics) | `course_bilan_check.py` | `results/course/bilan_consistency.csv` |
| Section 6, Table 4, Appendix H (monthly brief) | `course_brief.py` | `results/course/monthly_brief.csv` |

`src/course_geo_prepare.py` built `data/geo` from the Montréal and Statistics Canada files
(it downloads them and needs geopandas); it is included for reference and is not part of the
run. The shared modules (`data.py`, `backtest.py`, `count_models.py`, `hierarchy.py`,
`significance.py`, `monitoring.py`, `planning.py`, `figures.py`) come from the underlying
study and are imported by the course scripts.

## Data

Actes criminels and Bilan mensuel sur la criminalité, Service de police de la Ville de
Montréal; police district boundaries and 2021 census variables, Ville de Montréal open data
portal (CC BY 4.0). Dissemination area boundaries, Statistics Canada (Open Government
Licence – Canada).
