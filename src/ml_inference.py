"""Statistical comparison of the machine learning models with the linear benchmarks.

ml_models.py produces out-of-fold predictions: every country is predicted by a model that
never saw it. This step asks whether the differences between models are larger than what
the sampling of countries alone would produce.

  Confidence intervals  Country-cluster bootstrap (B = 2,000). Countries are resampled with
                        all of their periods, because observations of the same country are
                        not independent. The predictions are held fixed, so the intervals
                        describe uncertainty from the set of test countries.
  Paired test           Clustered Diebold-Mariano test on squared errors. For every country
                        the mean loss difference d_i = mean(e_linear^2 - e_model^2) is formed;
                        H0: E[d_i] = 0 is tested with a t test across the 129 countries
                        (two-sided, df = N - 1). Countries are treated as independent, which
                        the Pesaran CD test does not contradict.
  Multiple testing      Holm correction over the six model-versus-benchmark comparisons.
  Fold view             In how many of the five outer folds the model beats the benchmark.

Input : outputs/tables/ml_predictions.csv, outputs/results.json
Output: printed report, outputs/tables/ml_inference.csv, outputs/tables/ml_bootstrap.csv (the
        bootstrap distribution of the R2 gain, drawn in figures.py) and an "ml_inference"
        block in outputs/results.json
"""
import json

import numpy as np
import pandas as pd
from scipy import stats

from paths import RESULTS, TABLES

SEED = 42
BOOTSTRAP = 2000
LINEAR = {"level": "pooled_ols", "within": "fe_ols"}
MODELS = ["random_forest", "xgboost", "lightgbm"]
LABELS = {"pooled_ols": "Havuzlanmış EKK", "fe_ols": "FE (ülke içi EKK)", "random_forest": "Random Forest",
          "xgboost": "XGBoost", "lightgbm": "LightGBM"}
TASK_LABELS = {"level": "Düzey görevi", "within": "Ülke içi görev"}


def panel(frame: pd.DataFrame, column: str) -> np.ndarray:
    """Country x period matrix; the panel is balanced, so every country has the same periods."""
    return frame.pivot(index="country", columns="period", values=column).to_numpy()


def r2(y: np.ndarray, f: np.ndarray) -> np.ndarray:
    """R2 over the last two axes (countries x periods); works on all bootstrap draws at once."""
    return 1 - ((y - f) ** 2).sum((-2, -1)) / ((y - y.mean((-2, -1), keepdims=True)) ** 2).sum((-2, -1))


def rmse(y: np.ndarray, f: np.ndarray) -> np.ndarray:
    return np.sqrt(((y - f) ** 2).mean((-2, -1)))


def compare(frame, linear, model, draws):
    """Tree model vs. linear benchmark on held-out countries."""
    y = panel(frame, "y")
    f_lin, f_mod = panel(frame, linear), panel(frame, model)

    # Clustered Diebold-Mariano: mean loss difference per country, t test
    d = ((y - f_lin) ** 2 - (y - f_mod) ** 2).mean(axis=1)
    t = d.mean() / (d.std(ddof=1) / np.sqrt(len(d)))
    p = 2 * stats.t.sf(abs(t), df=len(d) - 1)

    # Country-cluster bootstrap: resample countries with all their periods
    delta = r2(y[draws], f_mod[draws]) - r2(y[draws], f_lin[draws])
    low, high = np.percentile(delta, [2.5, 97.5])
    return r2(y, f_mod) - r2(y, f_lin), low, high, t, p, delta


def holm(p: list[float]) -> list[float]:
    order = np.argsort(p)
    adjusted, running = np.empty(len(p)), 0.0
    for rank, i in enumerate(order):
        running = max(running, (len(p) - rank) * p[i])
        adjusted[i] = min(1.0, running)
    return adjusted.tolist()


def fmt_p(p: float) -> str:
    return "<0.001" if p < 0.001 else f"{p:.3f}"


def main() -> None:
    predictions = pd.read_csv(TABLES / "ml_predictions.csv")
    results = json.loads(RESULTS.read_text(encoding="utf-8"))
    folds = results["pwt11"]["ml"]["outer_folds"]
    countries = predictions["country"].nunique()
    draws = np.random.default_rng(SEED).integers(0, countries, size=(BOOTSTRAP, countries))

    rows, bootstrap = [], []
    for task, frame in predictions.groupby("task", sort=False):
        linear = LINEAR[task]
        y = panel(frame, "y")
        fold_r2 = lambda m: frame.groupby("fold").apply(
            lambda f: 1 - ((f["y"] - f[m]) ** 2).sum() / ((f["y"] - f["y"].mean()) ** 2).sum())
        for name in [linear] + MODELS:
            f = panel(frame, name)
            boot_rmse, boot_r2 = rmse(y[draws], f[draws]), r2(y[draws], f[draws])
            row = {"task": task, "model": name, "rmse": float(rmse(y, f)),
                   "rmse_lo": np.percentile(boot_rmse, 2.5), "rmse_hi": np.percentile(boot_rmse, 97.5),
                   "r2": float(r2(y, f)), "r2_lo": np.percentile(boot_r2, 2.5), "r2_hi": np.percentile(boot_r2, 97.5)}
            if name in MODELS:
                delta, low, high, t, p, boot_delta = compare(frame, linear, name, draws)
                bootstrap.append(pd.DataFrame({"task": task, "model": name, "delta_r2": boot_delta}))
                row.update({"delta_r2": float(delta), "delta_r2_lo": low, "delta_r2_hi": high, "dm_t": float(t),
                            "p": float(p), "fold_wins": int((fold_r2(name) > fold_r2(linear)).sum())})
            rows.append(row)
    table = pd.DataFrame(rows)
    tested = table["p"].notna()
    table.loc[tested, "p_holm"] = holm(table.loc[tested, "p"].tolist())

    # ---------------------------------------------------------------- report
    n_obs = len(predictions) // predictions["task"].nunique()
    lines = [
        "MAKİNE ÖĞRENMESİ · İSTATİSTİKSEL KARŞILAŞTIRMA",
        f"Doğrulama : ülkeye göre gruplanmış {folds} katlı iç içe çapraz doğrulama, "
        f"N = {countries} ülke, {n_obs:,} gözlem".replace(f"{n_obs:,}", f"{n_obs:,}".replace(",", ".")),
        f"Aralıklar : %95, ülke düzeyinde küme bootstrap (B = {BOOTSTRAP})",
        "Test      : kümelenmiş Diebold-Mariano, H0: MSE(doğrusal) = MSE(model), Holm düzeltmesi",
    ]
    ci = lambda lo, hi, sign="": f"[{lo:{sign}.3f}, {hi:{sign}.3f}]"
    header = (f"{'Model':<18}{'RMSE':>6}  {'%95 GA':<16}{'R²':>6}  {'%95 GA':<16}{'ΔR²':>6}  {'%95 GA':<17}"
              f"{'DM t':>6}{'p':>8}{'p Holm':>8}{'Kat':>6}")
    for task in ["level", "within"]:
        lines += ["", f"[{TASK_LABELS[task]}]  karşılaştırma: {LABELS[LINEAR[task]]}", header, "-" * len(header)]
        for r in table[table["task"] == task].itertuples():
            base = (f"{LABELS[r.model]:<18}{r.rmse:>6.3f}  {ci(r.rmse_lo, r.rmse_hi):<16}"
                    f"{r.r2:>6.3f}  {ci(r.r2_lo, r.r2_hi):<16}")
            if r.model in MODELS:
                base += (f"{r.delta_r2:>+6.3f}  {ci(r.delta_r2_lo, r.delta_r2_hi, '+'):<17}"
                         f"{r.dm_t:>6.2f}{fmt_p(r.p):>8}{fmt_p(r.p_holm):>8}{f'{int(r.fold_wins)}/{folds}':>6}")
            else:
                base += f"{'—':>6}  {'':<17}{'—':>6}{'—':>8}{'—':>8}{'—':>6}"
            lines.append(base)
    significant = table[(table["p_holm"] < 0.05)]
    raw = table[(table["p"] < 0.05)]
    where = lambda r: f"{LABELS[r.model]} ({'düzey' if r.task == 'level' else 'ülke içi'})"
    lines += ["", "p < 0,05 (düzeltmesiz)      : " + (", ".join(where(r) for r in raw.itertuples()) or "yok"),
              "p < 0,05 (Holm düzeltmeli)  : " + (", ".join(where(r) for r in significant.itertuples()) or "yok")]
    report = "\n".join(lines)
    print(report)

    pd.concat(bootstrap).to_csv(TABLES / "ml_bootstrap.csv", index=False)
    table.to_csv(TABLES / "ml_inference.csv", index=False)
    results["pwt11"]["ml_inference"] = {
        "bootstrap": BOOTSTRAP, "seed": SEED,
        "rows": json.loads(table.astype(object).where(table.notna(), None).to_json(orient="records")),
    }
    RESULTS.write_text(json.dumps(results, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")


if __name__ == "__main__":
    main()
