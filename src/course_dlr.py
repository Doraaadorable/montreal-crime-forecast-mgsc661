"""Dynamic regression: the PoC regression with ARIMA errors, in the same rolling backtest.

Added after Lecture 11 (ARIMA and dynamic linear regression). The OLS residuals are
autocorrelated, so this keeps the PoC's regressors and changes only the error model:

    y_t = b0 + b1 * t + month dummies (January = reference) + n_t,   n_t ~ ARIMA(p, d, q)

- Estimation is joint (regression and ARIMA error together), as auto.arima(y, xreg = X) in
  the Lab 11 script; statsforecast's AutoARIMA is a port of that function. It is not OLS
  followed by an ARIMA on its residuals.
- The trend and calendar regressors are known in advance, so the future values passed to
  the forecasts are exact. No other variables are added.
- Errors are non-seasonal (seasonal=False), a controlled extension of the PoC regression:
  the month dummies represent fixed seasonal effects, and no seasonal AR or MA error terms
  are added (a seasonal difference would also remove the dummies). If an origin selects d = 1, the
  regressors are differenced with the series and the constant column that the differenced
  trend becomes is dropped, as in R; at the origins checked, d was 0.
- Same frozen data, 77 origins, 1 to 6 month horizons and scoring as course_ols.py.

Residual checks use the innovation residuals (one-step errors of the full model), not the
regression errors y - Xb, which are autocorrelated by design.

Outputs (results/course/):
    dlr_forecasts.parquet             every forecast, same columns as backtest_forecasts
    dlr_summary.csv                   MASE, coverage and interval score, overall and h = 1, 3, 6
    dlr_comparisons.csv               error ratios with 95% block-bootstrap intervals
    dlr_structures.csv                selected error structure at every origin
    dlr_first_origin_checks.csv       coefficients and residual checks at the first origin
    dlr_sensitivity.csv               main results with and without the non-invertible fits

Two fits (robbery, ARIMA(1,0,1) errors) are not invertible. AutoARIMA's search is meant to
reject candidates with an AR or MA root within 1.01 of the unit circle, but in
statsforecast 2.1.1 that check is skipped when the model has a single AR or MA term (an index
that starts at 0 is tested with "> 0"), so MA(1) fits are not screened. All flagged fits
here have one MA term. They are kept as fitted; dlr_sensitivity.csv shows the results with
the affected category-origin pairs removed from every method.

Usage:
    python src/course_dlr.py     # about 4 minutes on 4 cores
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from statsforecast import StatsForecast
from statsforecast.arima import arima_string
from statsforecast.models import AutoARIMA
from statsmodels.stats.diagnostic import acorr_ljungbox
from statsmodels.tsa.stattools import acf

from backtest import summarize
from course_data import COURSE_RESULTS, HORIZON, ROOT, SEASON, citywide_series, mase_scale, origins
from course_ols import score
from significance import block_bootstrap_ratio

LEVELS = [80, 95]
COMPARED = ["DLR", "OLS", "SeasonalNaive", "AutoETS", "AutoARIMA"]
REGRESSORS = ["trend"] + [f"m{m:02d}" for m in range(2, 13)]


def with_regressors(series: pd.DataFrame) -> pd.DataFrame:
    """Add the PoC's regressors: months since the first month, and 11 month dummies."""
    out = series.copy()
    start = out["ds"].min()
    out["trend"] = ((out["ds"].dt.year - start.year) * 12 + out["ds"].dt.month - start.month).astype(float)
    for m in range(2, 13):
        out[f"m{m:02d}"] = (out["ds"].dt.month == m).astype(float)
    return out


def model() -> AutoARIMA:
    return AutoARIMA(season_length=SEASON, seasonal=False, alias="DLR")


def rolling_backtest(data: pd.DataFrame) -> pd.DataFrame:
    cut = origins(data)
    sf = StatsForecast(models=[model()], freq="MS", n_jobs=-1)
    # The last len(cut) windows of a 6-month horizon end at the same origins as backtest.py.
    cv = sf.cross_validation(df=data, h=HORIZON, step_size=1, n_windows=len(cut),
                             level=LEVELS, refit=True)
    cv = cv.reset_index() if "unique_id" not in cv.columns else cv
    cv = cv[cv["cutoff"].isin(cut)].copy()
    cv["horizon"] = ((cv["ds"].dt.year - cv["cutoff"].dt.year) * 12
                     + cv["ds"].dt.month - cv["cutoff"].dt.month)
    wide = data.pivot(index="ds", columns="unique_id", values="y")
    cv["scale"] = [mase_scale(wide[u], c) for u, c in zip(cv["unique_id"], cv["cutoff"])]
    cv = cv.rename(columns={"DLR": "forecast", **{f"DLR-{b}-{lv}": f"{b}{lv}" for b in ("lo", "hi")
                                                    for lv in LEVELS}})
    out = cv[["unique_id", "ds", "cutoff", "horizon", "y", "scale", "forecast",
              "lo80", "hi80", "lo95", "hi95"]].copy()
    out["model"] = "DLR"
    return score(out)


def ma_root_modulus(theta: list[float]) -> float:
    """Smallest modulus of the roots of 1 + theta_1 z + ... + theta_q z^q (inf if no MA terms).

    The MA part is invertible when every root lies outside the unit circle; a value close to
    1 means the fit is at or near the invertibility boundary.
    """
    if not theta or not any(theta):
        return float("inf")
    roots = np.roots(np.r_[theta[::-1], 1.0])  # highest power first
    return float(np.min(np.abs(roots)))


def structures(data: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    rows, first = [], {}
    cut = origins(data)
    for cutoff in cut:
        sf = StatsForecast(models=[model()], freq="MS", n_jobs=-1).fit(data[data["ds"] <= cutoff])
        for i, uid in enumerate(sf.uids):
            m = sf.fitted_[i, 0].model_
            p, q, P, Q, _, d, D = m["arma"]
            theta = [v for k, v in m["coef"].items() if k.startswith("ma")]
            rows.append({"unique_id": uid, "cutoff": cutoff, "structure": arima_string(m).strip(),
                         "p": p, "d": d, "q": q, "n_regressors": sum(k.startswith("ex_") for k in m["coef"]),
                         "min_ma_root_modulus": ma_root_modulus(theta)})
            if cutoff == cut[0]:
                first[uid] = m
    return pd.DataFrame(rows), first


def first_origin_checks(first: dict, data: pd.DataFrame) -> pd.DataFrame:
    cutoff = origins(data)[0]
    rows = []
    for uid, m in first.items():
        p, q, P, Q, mm, d, D = m["arma"]
        innov = np.asarray(m["residuals"], dtype=float)[d + mm * D:]
        lb = acorr_ljungbox(innov, lags=[12, 24], model_df=p + q)
        sub = data[(data["unique_id"] == uid) & (data["ds"] <= cutoff)]
        coef = m["coef"]
        beta = np.array([coef[f"ex_{j + 1}"] for j in range(len(REGRESSORS))])
        reg_err = sub["y"].to_numpy() - coef.get("intercept", 0.0) - sub[REGRESSORS].to_numpy() @ beta
        se = np.sqrt(np.diag(m["var_coef"]))
        names = list(coef)
        rows.append({"unique_id": uid, "structure": arima_string(m).strip(),
                     "trend_coef": round(coef["ex_1"], 2),
                     "trend_se": round(float(se[names.index("ex_1")]), 2),
                     "n_innovations": len(innov), "ljung_box_df_reduction": p + q,
                     "ljung_box_p_lag12": round(lb["lb_pvalue"].iloc[0], 3),
                     "ljung_box_p_lag24": round(lb["lb_pvalue"].iloc[1], 3),
                     "innovation_lag1_acf": round(acf(innov, nlags=1)[1], 2),
                     "regression_error_lag1_acf": round(acf(reg_err, nlags=1)[1], 2)})
    return pd.DataFrame(rows)


def sensitivity(long: pd.DataFrame, struct: pd.DataFrame) -> pd.DataFrame:
    """Main DLR results with and without the category-origin pairs whose fit is not invertible.

    The pairs are removed from every method, so all methods are compared on the same records.
    """
    bad = struct.loc[struct["min_ma_root_modulus"] < 0.99, ["unique_id", "cutoff"]]
    drop = long.set_index(["unique_id", "cutoff"]).index.isin(bad.set_index(["unique_id", "cutoff"]).index)
    rows = []
    for sample, data in [("all forecasts", long), ("non-invertible fits removed", long[~drop])]:
        s = summarize(data[data["model"] == "DLR"], ["model"]).iloc[0]
        row = {"sample": sample, "n_dlr_forecasts": int(s["n"]), "dlr_MASE": s["MASE"],
               "dlr_coverage80": s["coverage80"], "dlr_interval_score80": s["interval_score80"]}
        for _, r in comparisons(data).iterrows():
            key = f"vs_{r['B']}_{r['horizons'].replace(' ', '_')}"
            row[key] = f"{r['error_ratio']:.3f} ({r['ci_low']:.3f}-{r['ci_high']:.3f})"
        rows.append(row)
    return pd.DataFrame(rows)


def comparisons(long: pd.DataFrame) -> pd.DataFrame:
    by = {m: g for m, g in long.groupby("model")}

    def per_origin(m: str, h) -> np.ndarray:
        g = by[m] if h is None else by[m][by[m]["horizon"] == h]
        return g.groupby("cutoff")["abs_scaled_error"].sum().sort_index().to_numpy()

    rows = []
    for b in ["OLS", "SeasonalNaive", "AutoETS"]:
        for label, h in [("all horizons", None), ("1 month ahead", 1), ("3 months ahead", 3),
                         ("6 months ahead", 6)]:
            ratio, lo, hi = block_bootstrap_ratio(per_origin("DLR", h), per_origin(b, h))
            rows.append({"A": "DLR", "B": b, "horizons": label, "error_ratio": round(ratio, 3),
                         "ci_low": round(lo, 3), "ci_high": round(hi, 3)})
    return pd.DataFrame(rows)


def main() -> None:
    COURSE_RESULTS.mkdir(parents=True, exist_ok=True)
    data = with_regressors(citywide_series())
    dlr = rolling_backtest(data)
    dlr.to_parquet(COURSE_RESULTS / "dlr_forecasts.parquet", index=False)

    base = pd.read_parquet(ROOT / "results" / "backtest_forecasts.parquet")
    ols = pd.read_parquet(COURSE_RESULTS / "ols_forecasts.parquet")
    keys = ["unique_id", "cutoff", "ds", "horizon"]
    ref = base[base["model"] == "AutoETS"][keys + ["y", "scale"]].sort_values(keys).reset_index(drop=True)
    chk = dlr[keys + ["y", "scale"]].sort_values(keys).reset_index(drop=True)
    assert len(ref) == len(chk) and (ref[keys] == chk[keys]).all().all(), "forecast records do not align"
    assert np.allclose(ref["y"], chk["y"]) and np.allclose(ref["scale"], chk["scale"])

    long = pd.concat([base, ols[base.columns], dlr[base.columns]], ignore_index=True)
    long = long[long["model"].isin(COMPARED)]
    overall = summarize(long, ["model"]).assign(horizon="all").reset_index()
    by_h = summarize(long[long["horizon"].isin([1, 3, 6])], ["model", "horizon"]).reset_index()
    summary = pd.concat([overall, by_h], ignore_index=True)[
        ["model", "horizon", "MASE", "coverage80", "coverage95", "interval_score80", "n"]]
    summary.to_csv(COURSE_RESULTS / "dlr_summary.csv", index=False)
    comp = comparisons(long)
    comp.to_csv(COURSE_RESULTS / "dlr_comparisons.csv", index=False)

    struct, first = structures(data)
    struct.to_csv(COURSE_RESULTS / "dlr_structures.csv", index=False)
    checks = first_origin_checks(first, data)
    checks.to_csv(COURSE_RESULTS / "dlr_first_origin_checks.csv", index=False)
    sens = sensitivity(long, struct)
    sens.to_csv(COURSE_RESULTS / "dlr_sensitivity.csv", index=False)

    vt = long[(long["unique_id"] == "Vehicle theft") & (long["ds"].dt.year == 2021)]
    pd.set_option("display.width", 220)
    print(summary.to_string(index=False))
    print("\n", comp.to_string(index=False))
    print("\nd selected:", struct["d"].value_counts().to_dict(),
          "| MA root within 1% of the unit circle:", int((struct["min_ma_root_modulus"] < 1.01).sum()),
          "of", len(struct),
          "| regressors kept:", struct["n_regressors"].value_counts().to_dict())
    print(struct.groupby("unique_id")["structure"].agg(lambda s: s.mode().iloc[0]).to_string())
    print("\n", checks.to_string(index=False))
    print("\n", sens.T.to_string())
    print("\nVehicle theft, 2021 forecast months:\n",
          summarize(vt, ["model"])[["MASE", "coverage80"]].to_string())


if __name__ == "__main__":
    np.seterr(all="ignore")
    main()
