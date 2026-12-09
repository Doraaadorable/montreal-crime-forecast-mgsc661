"""Checks on the MGSC 661 course additions."""
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from course_data import citywide_series, origins
from course_dlr import REGRESSORS, ma_root_modulus, with_regressors
from course_ols import design, forecast
from course_structure import ets_row, usable_residuals

ROOT = Path(__file__).resolve().parents[1]


def toy_series(n: int = 60) -> pd.Series:
    rng = np.random.default_rng(0)
    ds = pd.date_range("2015-01-01", periods=n, freq="MS")
    y = 500 - 2 * np.arange(n) + 40 * np.sin(2 * np.pi * ds.month / 12) + rng.normal(0, 10, n)
    return pd.Series(y, index=ds)


def test_design_has_trend_and_eleven_month_dummies():
    X = design(pd.date_range("2015-01-01", periods=24, freq="MS"), pd.Timestamp("2015-01-01"))
    assert list(X.columns) == ["const", "trend"] + [f"m{m:02d}" for m in range(2, 13)]
    assert X["trend"].tolist() == list(range(24))
    assert X.loc["2015-01-01", [f"m{m:02d}" for m in range(2, 13)]].sum() == 0  # reference
    assert (X.iloc[:, 2:].sum(axis=1) <= 1).all()


def test_ols_forecast_matches_least_squares_and_intervals_nest():
    y = toy_series()
    out = forecast(y, h=6)
    X = design(y.index, y.index[0]).to_numpy()
    beta = np.linalg.lstsq(X, y.to_numpy(), rcond=None)[0]
    future = pd.date_range("2020-01-01", periods=6, freq="MS")
    expected = design(future, y.index[0]).to_numpy() @ beta
    assert np.allclose(out["forecast"], expected)
    assert (out["lo95"] < out["lo80"]).all() and (out["hi80"] < out["hi95"]).all()
    assert out["horizon"].tolist() == [1, 2, 3, 4, 5, 6]


def test_holt_winters_label_needs_trend_and_season():
    base = {"par": np.array([0.5, np.nan, np.nan, np.nan]), "aicc": 1.0, "components": ""}
    assert ets_row({**base, "method": "ETS(A,A,A)"})["holt_winters"]
    assert ets_row({**base, "method": "ETS(M,Ad,M)"})["holt_winters"]
    assert not ets_row({**base, "method": "ETS(A,N,A)"})["holt_winters"]
    assert not ets_row({**base, "method": "ETS(M,A,N)"})["holt_winters"]


@pytest.mark.skipif(not (ROOT / "results" / "backtest_forecasts.parquet").exists(),
                    reason="needs committed backtest results")
def test_snapshot_rebuilds_the_backtest_data():
    series = citywide_series()
    cut = origins(series)
    assert len(cut) == 77 and cut[0] == pd.Timestamp("2019-12-01")
    bt = pd.read_parquet(ROOT / "results" / "backtest_forecasts.parquet")
    bt = bt[["unique_id", "ds", "y"]].drop_duplicates()
    merged = bt.merge(series, on=["unique_id", "ds"], suffixes=("_bt", ""))
    assert len(merged) == len(bt)
    assert (merged["y_bt"] == merged["y"]).all()


def test_only_differencing_start_up_residuals_are_dropped():
    r = np.arange(60, dtype=float)
    # arma = (p, q, P, Q, m, d, D)
    assert len(usable_residuals("AutoARIMA", {"residuals": r, "arma": (1, 0, 0, 0, 12, 0, 0)})) == 60
    assert len(usable_residuals("AutoARIMA", {"residuals": r, "arma": (0, 1, 0, 1, 12, 1, 1)})) == 47
    assert len(usable_residuals("AutoARIMA", {"residuals": r, "arma": (0, 1, 1, 0, 12, 1, 0)})) == 59
    assert len(usable_residuals("AutoETS", {"residuals": r})) == 60


def test_dynamic_regression_uses_the_ols_regressors():
    ds = pd.date_range("2015-01-01", periods=30, freq="MS")
    series = pd.DataFrame({"unique_id": "A", "ds": ds, "y": np.arange(30.0)})
    X = with_regressors(series).set_index("ds")[REGRESSORS]
    expected = design(ds, ds[0]).drop(columns="const")
    assert list(X.columns) == list(expected.columns)
    assert np.allclose(X.to_numpy(), expected.to_numpy())


def test_ma_root_modulus():
    assert ma_root_modulus([]) == float("inf")
    assert np.isclose(ma_root_modulus([0.5]), 2.0)        # 1 + 0.5 z: root at -2
    assert np.isclose(ma_root_modulus([-1.0]), 1.0)       # unit root
    # 1 + 0.5 z - 0.5 z^2 = (1 + z)(1 - 0.5 z): roots -1 and 2
    assert np.isclose(ma_root_modulus([0.5, -0.5]), 1.0)


def test_district_census_data_excludes_crime_and_ethnicity_variables():
    geo = pd.read_csv(ROOT / "data" / "geo" / "pdq_census_2021.csv")
    das = pd.read_csv(ROOT / "data" / "geo" / "census_da_2021.csv", nrows=5)
    assert geo["pdq"].nunique() == 28 and 50 not in set(geo["pdq"])
    banned = ["nb_atre_crimes", "nb_mefait", "Score_securite", "ACP_securite", "Indice_emv",
              "pct_identiteautoch_minorite"]
    assert not set(banned) & (set(geo.columns) | set(das.columns))
