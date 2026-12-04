"""Machine learning models: random forest, XGBoost and LightGBM.

The econometric models answer "what is the conditional relationship?" under a linear
specification. The machine learning models ask two complementary questions on the same
PWT 11.0 panel:

  1. How do tree models and linear benchmarks compare on held-out countries?
  2. Are the fitted relationships with initial income consistent with convergence?

Two prediction tasks mirror the two sides of the panel:

  level   Growth is predicted from the regressors and the period, as in the pooled model.
          Linear benchmark: pooled OLS with period dummies.
  within  Growth and the time-varying regressors are expressed as deviations from the
          country mean (the within transformation of the fixed effects model); the period
          is added as a feature. Linear benchmark: OLS on the demeaned data with period
          dummies, which reproduces the fixed effects (FE) slope estimates exactly in a
          balanced panel.

Validation holds out whole countries in five outer folds. Hyperparameters are tuned inside
each training fold with a second, grouped cross-validation. Both tasks use observed periods,
including same-period investment and population growth. In the within task, predictors and
the target are centered using each country's complete history, including held-out countries.
This evaluates retrospective deviations in new countries, with no future-period holdout.

Interpretation uses permutation importance on the test folds and partial dependence curves
from models fitted on the full sample. A line fitted to each curve summarizes its direction
and scale over the evaluated grid.

Input : data/processed/panel_pwt11.csv, outputs/results.json
Output: outputs/tables/ml_*.csv (including the out-of-fold predictions) and an "ml" block added to
        outputs/results.json
"""
import json
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor
from sklearn.base import clone
from sklearn.ensemble import RandomForestRegressor
from sklearn.inspection import partial_dependence, permutation_importance
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GridSearchCV, GroupKFold
from xgboost import XGBRegressor

from paths import PROCESSED, RESULTS, TABLES

SEED = 42
OUTER_FOLDS = 5  # countries are split into five groups; each group is the test set once
INNER_FOLDS = 4  # grouped cross-validation inside the training countries for tuning

TIME_VARYING = ["ln_gdp0", "investment", "pop_growth", "ln_hc0"]
TASKS = {
    "level": TIME_VARYING + ["landlocked", "period"],
    # landlocked does not vary within a country and disappears after demeaning, as in FE
    "within": TIME_VARYING + ["period"],
}

MODELS = {
    "random_forest": (
        RandomForestRegressor(n_estimators=500, random_state=SEED, n_jobs=1),
        {"max_features": [0.33, 0.66, 1.0], "min_samples_leaf": [1, 5, 10]},
    ),
    "xgboost": (
        XGBRegressor(subsample=0.8, colsample_bytree=0.8, tree_method="hist", random_state=SEED, n_jobs=1),
        {"n_estimators": [200, 500], "learning_rate": [0.03, 0.1], "max_depth": [2, 4],
         "min_child_weight": [1, 5]},
    ),
    "lightgbm": (
        LGBMRegressor(subsample=0.8, subsample_freq=1, colsample_bytree=0.8, random_state=SEED,
                      deterministic=True, force_row_wise=True, n_jobs=1, verbose=-1),
        {"n_estimators": [200, 500], "learning_rate": [0.03, 0.1], "num_leaves": [7, 15],
         "min_child_samples": [10, 30]},
    ),
}
LINEAR = {"level": "pooled_ols", "within": "fe_ols"}


# ----------------------------------------------------------------------------
# Data
# ----------------------------------------------------------------------------
def load() -> pd.DataFrame:
    return pd.read_csv(PROCESSED / "panel_pwt11.csv").sort_values(["country", "period"]).reset_index(drop=True)


def task_data(df: pd.DataFrame, task: str) -> tuple[pd.DataFrame, pd.Series]:
    """Build the retrospective targets and features, using full country histories for within."""
    x = df[TASKS[task]].copy()
    y = df["growth"].copy()
    if task == "within":
        x[TIME_VARYING] = x[TIME_VARYING] - df.groupby("country")[TIME_VARYING].transform("mean")
        y = y - df.groupby("country")["growth"].transform("mean")
    return x, y


def country_folds(df: pd.DataFrame) -> np.ndarray:
    """Randomly assign each country (with all of its periods) to one of the outer folds."""
    countries = np.sort(df["country"].unique())
    shuffled = np.random.default_rng(SEED).permutation(countries)
    fold_of = {c: i % OUTER_FOLDS for i, c in enumerate(shuffled)}
    return df["country"].map(fold_of).to_numpy()


# ----------------------------------------------------------------------------
# Models
# ----------------------------------------------------------------------------
class LinearBenchmark:
    """OLS with period dummies: pooled OLS on levels, the FE estimator on demeaned data."""

    def fit(self, x: pd.DataFrame, y: pd.Series):
        self.periods = sorted(x["period"].unique())
        self.model = LinearRegression().fit(self._design(x), y)
        return self

    def _design(self, x: pd.DataFrame) -> pd.DataFrame:
        dummies = pd.DataFrame({f"d{p}": (x["period"] == p).astype(float) for p in self.periods[1:]}, index=x.index)
        return pd.concat([x.drop(columns="period"), dummies], axis=1)

    def predict(self, x: pd.DataFrame) -> np.ndarray:
        return self.model.predict(self._design(x))

    def coefficient(self, name: str) -> float:
        return float(self.model.coef_[list(self.model.feature_names_in_).index(name)])


def tuned(name: str, x: pd.DataFrame, y: pd.Series, groups: pd.Series) -> GridSearchCV:
    """Grid search with grouped (by country) cross-validation."""
    estimator, grid = MODELS[name]
    search = GridSearchCV(clone(estimator), grid, cv=GroupKFold(n_splits=INNER_FOLDS),
                          scoring="neg_root_mean_squared_error", n_jobs=-1)
    return search.fit(x, y, groups=groups)


def scores(y: np.ndarray, prediction: np.ndarray) -> dict:
    return {"rmse": float(np.sqrt(mean_squared_error(y, prediction))),
            "mae": float(mean_absolute_error(y, prediction)),
            "r2": float(r2_score(y, prediction))}


# ----------------------------------------------------------------------------
# Nested cross-validation
# ----------------------------------------------------------------------------
def cross_validate(df: pd.DataFrame, task: str) -> dict:
    x, y = task_data(df, task)
    groups = df["country"]
    folds = country_folds(df)
    names = [LINEAR[task]] + list(MODELS)
    predictions = {n: np.zeros(len(y)) for n in names}
    fold_r2 = {n: [] for n in names}
    # In-sample fit on the training countries of each outer fold, to compare with the test scores
    train_scores = {n: [] for n in names}
    importance = {n: [] for n in MODELS}
    chosen = {n: [] for n in MODELS}

    for k in range(OUTER_FOLDS):
        train, test = folds != k, folds == k
        for name in names:
            if name in MODELS:
                search = tuned(name, x[train], y[train], groups[train])
                model = search.best_estimator_
                chosen[name].append(search.best_params_)
                pi = permutation_importance(model, x[test], y[test], n_repeats=20, random_state=SEED,
                                            scoring="neg_root_mean_squared_error", n_jobs=-1)
                importance[name].append(pi.importances_mean)
            else:
                model = LinearBenchmark().fit(x[train], y[train])
            predictions[name][test] = model.predict(x[test])
            fold_r2[name].append(r2_score(y[test], predictions[name][test]))
            train_scores[name].append(scores(y[train].to_numpy(), model.predict(x[train])))

    performance = {}
    for name in names:
        performance[name] = scores(y.to_numpy(), predictions[name])
        performance[name]["r2_fold_mean"] = float(np.mean(fold_r2[name]))
        performance[name]["r2_fold_sd"] = float(np.std(fold_r2[name], ddof=1))
        performance[name]["r2_folds"] = [float(v) for v in fold_r2[name]]
        # Training sets overlap across folds, so their scores are averaged rather than pooled
        for metric in ["rmse", "mae", "r2"]:
            performance[name][f"train_{metric}"] = float(np.mean([s[metric] for s in train_scores[name]]))
        performance[name]["train_r2_folds"] = [s["r2"] for s in train_scores[name]]
    return {
        "performance": performance,
        "importance": {n: dict(zip(x.columns, np.mean(v, axis=0).astype(float))) for n, v in importance.items()},
        "importance_sd": {n: dict(zip(x.columns, np.std(v, axis=0, ddof=1).astype(float))) for n, v in importance.items()},
        "chosen_parameters_by_fold": chosen,
        "predictions": predictions,
        "folds": folds,
        "target": y.to_numpy(),
    }


# ----------------------------------------------------------------------------
# Interpretation on the full sample
# ----------------------------------------------------------------------------
def curves(model, x: pd.DataFrame, feature: str) -> dict:
    """Average predictions over the same observed rows for every estimator and grid value."""
    pd_result = partial_dependence(model, x, [feature], grid_resolution=30, percentiles=(0.05, 0.95),
                                   kind="average", method="brute")
    grid, values = pd_result["grid_values"][0], pd_result["average"][0]
    return {"x": grid.astype(float).tolist(), "y": values.astype(float).tolist(),
            "slope": float(np.polyfit(grid, values, 1)[0])}


def full_sample(df: pd.DataFrame, task: str) -> dict:
    x, y = task_data(df, task)
    linear = LinearBenchmark().fit(x, y)
    out = {"parameters": {}, "partial_dependence": {},
           "linear_slopes": {f: linear.coefficient(f) for f in ["ln_gdp0", "investment"]}}
    for name in MODELS:
        model = tuned(name, x, y, df["country"])
        out["parameters"][name] = {k: (float(v) if isinstance(v, float) else int(v))
                                   for k, v in model.best_params_.items()}
        out["partial_dependence"][name] = {f: curves(model.best_estimator_, x, f) for f in ["ln_gdp0", "investment"]}
    return out


def main() -> None:
    start = time.time()
    df = load()
    result = {"seed": SEED, "outer_folds": OUTER_FOLDS, "inner_folds": INNER_FOLDS,
              "features": TASKS, "grids": {n: g for n, (_, g) in MODELS.items()}, "tasks": {}}
    performance_rows, importance_rows, pd_rows, parameter_rows, prediction_tables = [], [], [], [], []
    turkey = df["country"] == "TUR"

    for task in TASKS:
        print(f"\n=== task: {task} ===")
        cv = cross_validate(df, task)
        full = full_sample(df, task)
        result["tasks"][task] = {
            "performance": cv["performance"], "importance": cv["importance"], "importance_sd": cv["importance_sd"],
            "chosen_parameters_by_fold": cv["chosen_parameters_by_fold"], **full,
            "turkey_predictions": {n: [float(v) for v in p[turkey]] for n, p in cv["predictions"].items()},
        }
        # Out-of-fold predictions: the input of the statistical comparison in ml_inference.py
        prediction_tables.append(pd.DataFrame({"task": task, "country": df["country"], "period": df["period"],
                                               "fold": cv["folds"], "y": cv["target"],
                                               **{n: v for n, v in cv["predictions"].items()}}))
        for name, p in cv["performance"].items():
            performance_rows.append({"task": task, "model": name,
                                     **{k: v for k, v in p.items() if not k.endswith("r2_folds")}})
        for name, values in cv["importance"].items():
            for feature, value in values.items():
                importance_rows.append({"task": task, "model": name, "feature": feature, "importance": value,
                                        "importance_sd": cv["importance_sd"][name][feature]})
        for name, features in full["partial_dependence"].items():
            parameter_rows.append({"task": task, "model": name, **full["parameters"][name]})
            for feature, c in features.items():
                pd_rows += [{"task": task, "model": name, "feature": feature, "x": a, "y": b}
                            for a, b in zip(c["x"], c["y"])]
        print(pd.DataFrame(cv["performance"]).T[["train_rmse", "train_r2", "rmse", "mae", "r2", "r2_fold_mean",
                                                 "r2_fold_sd"]].round(3))
        print("ln_gdp0 slope:", {"linear": round(full["linear_slopes"]["ln_gdp0"], 3),
                                 **{n: round(c["ln_gdp0"]["slope"], 3) for n, c in full["partial_dependence"].items()}})

    pd.DataFrame(performance_rows).to_csv(TABLES / "ml_performance.csv", index=False)
    pd.DataFrame(importance_rows).to_csv(TABLES / "ml_importance.csv", index=False)
    pd.DataFrame(pd_rows).to_csv(TABLES / "ml_partial_dependence.csv", index=False)
    pd.DataFrame(parameter_rows).to_csv(TABLES / "ml_hyperparameters.csv", index=False)
    pd.concat(prediction_tables).to_csv(TABLES / "ml_predictions.csv", index=False)

    results = json.loads(RESULTS.read_text(encoding="utf-8"))
    results["pwt11"]["ml"] = result
    RESULTS.write_text(json.dumps(results, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
    print(f"\nDone in {time.time() - start:.0f} s.")


if __name__ == "__main__":
    main()
