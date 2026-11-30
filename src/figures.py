"""Draw the figures used in the report and the slides.

Colour, line style, marker shape, hatching and labels distinguish series.
Model colours are shared across the individual and comparative figures.
Labels inside the figures are Turkish because the report and the slides are in Turkish.

Input : data/raw/pwt110.csv, data/processed/*.csv, outputs/tables/*.csv, outputs/results.json
Output: outputs/figures/*.png
"""
import json

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor
from matplotlib.colors import LinearSegmentedColormap, TwoSlopeNorm, to_rgba
from matplotlib.ticker import FuncFormatter
from sklearn.ensemble import RandomForestRegressor
from sklearn.inspection import partial_dependence
from xgboost import XGBRegressor

from paths import FIGURES, PROCESSED, RAW, RESULTS, ROOT, TABLES

RESULT = json.loads(RESULTS.read_text(encoding="utf-8"))
THEME = json.loads((ROOT / "config" / "visual_theme.json").read_text(encoding="utf-8"))

BLACK, DARK, MID, LIGHT = (THEME[key] for key in ("ink", "text", "muted", "line"))
ACCENT = THEME["accent"]
ECON_COLORS = THEME["econometric"]
COUNTRY_COLORS = THEME["countries"]
ML_COLORS = THEME["models"]
MODEL_LABELS = {"pooled": "Havuzlanmış EKK", "fe": "Sabit Etkiler", "re": "Rassal Etkiler"}

plt.rcParams.update({
    "figure.facecolor": "white", "axes.facecolor": "white", "savefig.facecolor": "white",
    "font.family": "DejaVu Sans", "font.size": 14,
    "axes.titlesize": 16, "axes.titleweight": "bold", "axes.titlelocation": "left",
    "axes.labelsize": 14, "axes.edgecolor": BLACK, "axes.linewidth": 1.2,
    "xtick.color": BLACK, "ytick.color": BLACK, "xtick.labelsize": 13, "ytick.labelsize": 13,
    "text.color": BLACK, "axes.labelcolor": BLACK,
    "axes.spines.top": False, "axes.spines.right": False,
    "axes.grid": True, "grid.color": THEME["grid"], "grid.linewidth": 0.8,
    "legend.frameon": False, "legend.fontsize": 13,
})


def fmt(x: float, digits: int = 2) -> str:
    """Turkish decimal comma and a true minus sign."""
    return f"{x:.{digits}f}".replace(".", ",").replace("-", "−")


TICK_FORMAT = FuncFormatter(lambda v, _: f"{v:g}".replace(".", ",").replace("-", "−"))


def comma_ticks(*axes, x: bool = True) -> None:
    for ax in axes:
        ax.yaxis.set_major_formatter(TICK_FORMAT)
        if x:
            ax.xaxis.set_major_formatter(TICK_FORMAT)


def save(fig, name: str) -> None:
    FIGURES.mkdir(parents=True, exist_ok=True)
    fig.savefig(FIGURES / name, dpi=200, bbox_inches="tight")
    plt.close(fig)
    print("written:", (FIGURES / name).relative_to(ROOT))


def label_box(ax, x, y, text, **kw):
    ax.text(x, y, text, transform=ax.transAxes, fontsize=14, fontweight="bold",
            bbox=dict(facecolor="white", edgecolor=BLACK, boxstyle="round,pad=0.3"), **kw)


# ----------------------------------------------------------------------------
def turkey_korea() -> None:
    """Opening figure: Turkey, South Korea and Argentina from 1960 to 2023."""
    raw = pd.read_csv(RAW / "pwt110.csv")
    raw["per_capita"] = raw["rgdpe"] / raw["pop"] / 1000
    series = {
        "KOR": ("Güney Kore", dict(lw=2.6, ls="-")),
        "TUR": ("Türkiye", dict(lw=3.6, ls="-", marker="o", markevery=10, ms=8)),
        "ARG": ("Arjantin", dict(lw=2.4, ls="--")),
    }
    fig, ax = plt.subplots(figsize=(11.5, 5.4))
    for code, (name, style) in series.items():
        color = COUNTRY_COLORS[code]
        g = raw[(raw["countrycode"] == code) & (raw["year"] >= 1960)].dropna(subset=["per_capita"])
        ax.plot(g["year"], g["per_capita"], color=color, **style)
        last = g.iloc[-1]
        ax.annotate(f"{name}  {fmt(last['per_capita'], 1)}", (last["year"], last["per_capita"]),
                    xytext=(8, 0), textcoords="offset points", va="center", fontsize=13, fontweight="bold",
                    color=color)
    ax.set_yscale("log")
    ax.set_yticks([2, 5, 10, 20, 50])
    ax.yaxis.set_major_formatter(TICK_FORMAT)
    ax.yaxis.set_minor_formatter(plt.NullFormatter())
    ax.set_xlim(1960, 2036)
    ax.set_xticks(range(1960, 2030, 10))
    ax.set_ylabel("Kişi başı reel GSYH (bin 2021 $, SGP, log)")
    ax.set_title("Kişi başı gelir, 1960–2023")
    fig.tight_layout()
    save(fig, "01_turkey_korea.png")


def panel_structure(df: pd.DataFrame) -> None:
    selected = ["USA", "KOR", "CHN", "BRA", "EGY", "IND", "ITA", "MEX", "NGA", "ESP", "GRC", "POL", "ARG"]
    periods = sorted(df["period"].unique())
    x = range(len(periods))
    fig, ax = plt.subplots(figsize=(11.5, 5.6))
    for code in selected:
        g = df[df["country"] == code].sort_values("period")
        ax.plot(x, g["growth"], color=LIGHT, lw=1.6, marker=".", ms=6, zorder=2)
    mean = df.groupby("period")["growth"].mean()
    ax.plot(x, mean.values, color=ACCENT, lw=2.6, ls="--", marker="s", ms=7, zorder=4)
    tur = df[df["country"] == "TUR"].sort_values("period")
    ax.plot(x, tur["growth"], color=COUNTRY_COLORS["TUR"], lw=3.6, marker="o", ms=9, zorder=5)
    ax.annotate("Türkiye", (len(x) - 1, tur["growth"].iloc[-1]), xytext=(10, 0), textcoords="offset points",
                va="center", fontsize=14, fontweight="bold", color=COUNTRY_COLORS["TUR"])
    ax.annotate(f"{RESULT['pwt11']['data']['N']} ülke ortalaması", (len(x) - 1, mean.iloc[-1]), xytext=(10, -2),
                textcoords="offset points", va="center", fontsize=13, color=ACCENT, fontweight="bold")
    ax.axhline(0, color=BLACK, lw=1)
    ax.set_xticks(list(x), [f"{p}–{str(p + 5)[2:]}" for p in periods], rotation=0, fontsize=11.5)
    ax.set_xlim(-0.3, len(x) + 1.6)
    ax.set_ylim(-8, 13)
    ax.set_ylabel("Yıllık ortalama büyüme (%)")
    ax.set_title("Her ülke için on dönemlik bir zaman serisi")
    ax.yaxis.set_major_formatter(TICK_FORMAT)
    fig.tight_layout()
    save(fig, "02_panel_structure.png")


def pooled_vs_within(df: pd.DataFrame) -> None:
    fig, ax = plt.subplots(1, 2, figsize=(13, 5.3))
    x, y = df["ln_gdp0"], df["growth"]
    x_dm = x - df.groupby("country")["ln_gdp0"].transform("mean")
    y_dm = y - df.groupby("country")["growth"].transform("mean")
    panels = [
        (ax[0], x, y, "pooled", "o", "-", "Havuzlanmış veri", "ln(Başlangıç GSYH)", "Yıllık büyüme (%)"),
        (ax[1], x_dm, y_dm, "fe", "s", "--", "Ülke ortalamalarından sapmalar", "ln(Başlangıç GSYH) − ülke ort.",
         "Büyüme − ülke ort."),
    ]
    for a, xx, yy, model, marker, ls, title, xlabel, ylabel in panels:
        color = ECON_COLORS[model]
        slope, intercept = np.polyfit(xx, yy, 1)
        a.scatter(xx, yy, s=14, color=color, alpha=0.4, edgecolor="none", marker=marker)
        xs = np.linspace(xx.min(), xx.max(), 50)
        a.plot(xs, intercept + slope * xs, color=color, lw=2.8, ls=ls)
        a.set_ylim(-16, 16)
        a.set_title(title)
        a.set_xlabel(xlabel)
        a.set_ylabel(ylabel)
        label_box(a, 0.04, 0.05, f"Eğim = {fmt(slope)}")
    comma_ticks(*ax)
    fig.tight_layout()
    save(fig, "03_pooled_vs_within.png")


def convergence() -> None:
    """Cross-section slope of every period; both data sources in one chart."""
    fig, ax = plt.subplots(figsize=(11.5, 5.2))
    for name, style, label in [
        ("pwt5", dict(color=THEME["warm"], lw=2.4, ls="--", marker="^", ms=10, mfc="white", mew=2), "PWT 5 (1991), 125 ülke"),
        ("pwt11", dict(color=ACCENT, lw=2.8, ls="-", marker="o", ms=9), "PWT 11.0 (2025), 129 ülke"),
    ]:
        slopes = RESULT[name]["cross_section_slopes"]
        midpoints = [int(k) + 2.5 for k in slopes]
        ax.plot(midpoints, list(slopes.values()), label=label, **style)
    ax.axhline(0, color=BLACK, lw=1.3)
    ax.text(1968, 1.0, "Zenginler daha hızlı büyüyor (ıraksama)", fontsize=12.5, color=DARK, va="center")
    ax.text(1958.5, -0.85, "Yoksullar arayı kapatıyor (yakınsama)", fontsize=12.5, color=DARK, va="center")
    ax.set_ylim(-1.2, 1.2)
    ax.set_xticks(range(1960, 2030, 10))
    ax.set_xlabel("Beş yıllık dönemin orta noktası")
    ax.set_ylabel("Büyümenin başlangıç gelirine eğimi")
    ax.set_title("Koşulsuz yakınsama: her dönem için ayrı yatay kesit regresyonu")
    ax.legend(loc="upper right")
    ax.yaxis.set_major_formatter(TICK_FORMAT)
    fig.tight_layout()
    save(fig, "04_convergence.png")


def coefficients() -> None:
    coef = pd.read_csv(TABLES / "coefficients_pwt11.csv")
    variables = [("ln_gdp0", "ln(Başlangıç GSYH)"), ("investment", "Yatırım oranı"),
                 ("pop_growth", "Nüfus artışı"), ("ln_hc0", "ln(Beşeri sermaye)")]
    models = [("pooled", "o"), ("fe", "s"), ("re", "^")]
    fig, axes = plt.subplots(1, 4, figsize=(15, 4.6), gridspec_kw={"wspace": 0.22})
    for ax, (variable, title) in zip(axes, variables):
        for i, (model, marker) in enumerate(models):
            color = ECON_COLORS[model]
            r = coef[(coef["model"] == model) & (coef["variable"] == variable)].iloc[0]
            ax.errorbar(r["estimate"], 3 - i,
                        xerr=[[r["estimate"] - r["ci_lower"]], [r["ci_upper"] - r["estimate"]]],
                        fmt=marker, ms=12, color=color, mfc="white" if model == "pooled" else color,
                        mec=color, mew=1.8, elinewidth=2.2,
                        capsize=5, label=MODEL_LABELS[model])
        ax.axvline(0, color=BLACK, lw=1.3, ls=":")
        ax.set_title(title, fontsize=14, loc="center")
        ax.set_yticks([])
        ax.set_ylim(0.4, 3.6)
        ax.grid(axis="y", visible=False)
        ax.xaxis.set_major_formatter(TICK_FORMAT)
        ax.tick_params(axis="x", labelsize=12)
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower center", ncol=3, bbox_to_anchor=(0.5, -0.04), columnspacing=2.2)
    fig.suptitle("Katsayılar ve %95 güven aralıkları (ülke düzeyinde kümelenmiş standart hata)",
                 fontsize=15, fontweight="bold", x=0.04, ha="left")
    fig.subplots_adjust(left=0.03, right=0.98, top=0.82, bottom=0.2)
    save(fig, "05_coefficients.png")


def panel_length() -> None:
    t = pd.DataFrame(RESULT["pwt11"]["panel_length_effect"])
    fig, ax = plt.subplots(figsize=(10.5, 5))
    ax.errorbar(t["T"], t["estimate"], yerr=1.96 * t["std_error"], fmt="o-", color=ECON_COLORS["fe"], ms=9, lw=2.4,
                capsize=5, mfc="white", mew=2)
    for _, r in t.iterrows():
        ax.annotate(fmt(r["estimate"]), (r["T"], r["estimate"]), xytext=(12, -2), textcoords="offset points",
                    fontsize=12.5, fontweight="bold", va="center")
    ax.set_xticks(t["T"], [f"T = {a}\n1973–{str(b)[2:]}" for a, b in zip(t["T"], t["end_year"])], fontsize=11.5)
    ax.set_xlim(3.5, 10.7)
    ax.set_ylabel("FE katsayısı: ln(Başlangıç GSYH)")
    ax.set_title("Panel uzadıkça sabit etkiler katsayısı küçülüyor")
    ax.yaxis.set_major_formatter(TICK_FORMAT)
    fig.tight_layout()
    save(fig, "06_panel_length.png")


def turkey() -> None:
    t = pd.read_csv(TABLES / "turkey.csv")
    x = np.arange(len(t))
    w = 0.38
    fig, ax = plt.subplots(figsize=(12, 5.4))
    ax.bar(x - w / 2, t["growth"], w, color=COUNTRY_COLORS["TUR"], edgecolor=BLACK, label="Gerçekleşen")
    ax.bar(x + w / 2, t["fitted"], w, color=THEME["tint"], edgecolor=ECON_COLORS["fe"], hatch="///", lw=1.4,
           label="Sabit etkiler modeli")
    ax.plot(x, t["sample_mean"], color=ACCENT, lw=2, ls="--", marker="D", ms=6, label="Tüm ülkelerin ortalaması")
    ax.axhline(0, color=BLACK, lw=1.1)
    for xi, g in zip(x, t["growth"]):
        ax.text(xi - w / 2, g + (0.15 if g >= 0 else -0.45), fmt(g, 1), ha="center", fontsize=11.5,
                fontweight="bold")
    ax.set_xticks(x, t["period_label"], fontsize=11.5)
    ax.set_ylabel("Yıllık ortalama büyüme (%)")
    ax.set_title("Türkiye: gerçekleşen büyüme ve model uyumu")
    ax.set_ylim(-0.8, 7)
    ax.legend(loc="upper left", ncol=3)
    ax.yaxis.set_major_formatter(TICK_FORMAT)
    fig.tight_layout()
    save(fig, "07_turkey.png")


def fixed_effect_distribution() -> None:
    e = pd.read_csv(TABLES / "country_fixed_effects.csv")
    fig, ax = plt.subplots(figsize=(10.5, 5))
    ax.hist(e["fixed_effect_deviation"], bins=20, color=THEME["tint"], edgecolor=ECON_COLORS["fe"], lw=1.2,
            hatch="//")
    ax.axvline(0, color=BLACK, lw=2.4, ls="--")
    tur = float(e.loc[e["country"] == "TUR", "fixed_effect_deviation"].iloc[0])
    ax.annotate("Türkiye", (tur, 0), xytext=(tur, ax.get_ylim()[1] * 0.75), ha="center",
                fontsize=13, fontweight="bold", color=COUNTRY_COLORS["TUR"],
                arrowprops=dict(arrowstyle="-|>", color=COUNTRY_COLORS["TUR"], lw=1.6))
    ax.set_xlabel("Ülke sabit etkisinin ortalamadan farkı (yüzde puan)")
    ax.set_ylabel("Ülke sayısı")
    ax.set_title("Ülke sabit etkilerinin dağılımı")
    comma_ticks(ax)
    fig.tight_layout()
    save(fig, "08_fixed_effect_distribution.png")


# ----------------------------------------------------------------------------
# Machine learning figures
# ----------------------------------------------------------------------------
ML_TASKS = {"level": "Düzey: büyümenin kendisi", "within": "Ülke içi: ülke ortalamasından sapmalar"}
ML_LINEAR = {"level": ("pooled_ols", "Havuzlanmış EKK"), "within": ("fe_ols", "Ülke içi EKK (FE)")}
ML_MODELS = {"random_forest": "Random Forest", "xgboost": "XGBoost", "lightgbm": "LightGBM"}
ML_BAR_STYLE = {
    "linear": dict(color=THEME["tint"], edgecolor=ECON_COLORS["pooled"], hatch="///", lw=1.4),
    **{model: dict(color=to_rgba(ML_COLORS[model], 0.55), edgecolor=ML_COLORS[model], hatch=hatch, lw=1.3)
       for model, hatch in zip(ML_MODELS, ("", "//", ".."))},
}
ML_LINE_STYLE = {
    "random_forest": dict(color=ML_COLORS["random_forest"], lw=2.8, ls="-", marker="o", ms=6, markevery=4),
    "xgboost": dict(color=ML_COLORS["xgboost"], lw=2.4, ls="--", marker="s", ms=6, markevery=4),
    "lightgbm": dict(color=ML_COLORS["lightgbm"], lw=2.4, ls="-.", marker="^", ms=7, markevery=4, mfc="white", mew=1.8),
}
FEATURE_LABELS = {"ln_gdp0": "ln(Başlangıç GSYH)", "investment": "Yatırım oranı", "pop_growth": "Nüfus artışı",
                  "ln_hc0": "ln(Beşeri sermaye)", "period": "Dönem", "landlocked": "Denize kıyısız"}


def ml_performance() -> None:
    """Pooled held-out R2 with the descriptive standard deviation across folds."""
    ml = RESULT["pwt11"]["ml"]["tasks"]
    fig, axes = plt.subplots(1, 2, figsize=(13, 4.8), sharex=True)
    for ax, (task, title) in zip(axes, ML_TASKS.items()):
        linear, linear_label = ML_LINEAR[task]
        names = [(linear, linear_label, "linear")] + [(n, label, n) for n, label in ML_MODELS.items()]
        for i, (name, label, style) in enumerate(names):
            p = ml[task]["performance"][name]
            y = len(names) - 1 - i
            ax.barh(y, p["r2"], height=0.62, **ML_BAR_STYLE[style])
            endpoint = p["r2"]
            spread = p["r2_fold_sd"]
            ax.errorbar(endpoint, y, xerr=spread, color=BLACK, capsize=4, lw=1.5, zorder=3)
            ax.text(p["r2"] + p["r2_fold_sd"] + 0.008, y, fmt(p["r2"], 3), va="center", fontsize=13,
                    fontweight="bold")
        ax.set_yticks(range(len(names)), [label for _, label, _ in reversed(names)])
        ax.set_title(title, fontsize=15)
        ax.set_xlim(0, 0.36)
        ax.set_axisbelow(True)
        ax.grid(axis="y", visible=False)
        ax.set_xlabel("Test ülkelerinde R²")
        ax.xaxis.set_major_formatter(TICK_FORMAT)
    fig.suptitle("Test ülkelerinde tahmin başarısı · Birleşik R² ve katlar arası std. sapma",
                 fontsize=15, fontweight="bold", x=0.01, ha="left")
    fig.tight_layout()
    save(fig, "09_ml_performance.png")


def ml_importance() -> None:
    """Permutation importance on the test folds: increase in RMSE when a feature is shuffled."""
    ml = RESULT["pwt11"]["ml"]["tasks"]
    fig, axes = plt.subplots(1, 2, figsize=(13, 5.2), gridspec_kw={"width_ratios": [1, 1]})
    for ax, (task, title) in zip(axes, ML_TASKS.items()):
        features = [f for f in RESULT["pwt11"]["ml"]["features"][task]]
        order = sorted(features, key=lambda f: np.mean([ml[task]["importance"][m][f] for m in ML_MODELS]))
        h = 0.26
        for j, (name, label) in enumerate(ML_MODELS.items()):
            values = [ml[task]["importance"][name][f] for f in order]
            ax.barh(np.arange(len(order)) + (1 - j) * h, values, height=h, label=label, **ML_BAR_STYLE[name])
        ax.set_yticks(range(len(order)), [FEATURE_LABELS[f] for f in order])
        ax.axvline(0, color=BLACK, lw=1)
        ax.set_axisbelow(True)
        ax.set_title(title, fontsize=15)
        ax.set_xlabel("RMSE artışı (yüzde puan)")
        ax.grid(axis="y", visible=False)
        ax.xaxis.set_major_formatter(TICK_FORMAT)
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower center", ncol=3, bbox_to_anchor=(0.5, -0.03))
    fig.suptitle("Değişken önemi: değişken karıştırıldığında test hatası ne kadar artıyor?",
                 fontsize=15, fontweight="bold", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0.06, 1, 1))
    save(fig, "10_ml_importance.png")


def _partial_dependence_figure(feature: str, slope_symbol: str, xlabels: dict[str, str],
                               suptitle: str, filename: str, legend_loc: str = "lower left") -> None:
    """Plot centred partial dependence curves across tasks against the linear slope."""
    ml = RESULT["pwt11"]["ml"]["tasks"]
    fig, axes = plt.subplots(1, 2, figsize=(13, 5.2))
    for ax, (task, title) in zip(axes, ML_TASKS.items()):
        lines = []
        for name, label in ML_MODELS.items():
            c = ml[task]["partial_dependence"][name][feature]
            x, y = np.array(c["x"]), np.array(c["y"])
            ax.plot(x, y - y.mean(), label=f"{label} (eğim {fmt(c['slope'])})", **ML_LINE_STYLE[name])
            lines.append(x)
        x = lines[0]
        b = ml[task]["linear_slopes"][feature]
        linear_label = ML_LINEAR[task][1]
        ax.plot(x, b * (x - x.mean()), color=BLACK, lw=1.6, ls=":",
                label=f"{linear_label} ({slope_symbol} = {fmt(b)})")
        ax.set_title(title, fontsize=15)
        ax.set_xlabel(xlabels[task])
        ax.set_ylabel("Merkezlenmiş ortalama tahmin (yüzde puan)")
        ax.legend(loc=legend_loc, fontsize=12)
        comma_ticks(ax)
    lim = max(abs(v) for a in axes for v in a.get_ylim())
    for a in axes:
        a.set_ylim(-lim, lim)
    fig.suptitle(suptitle, fontsize=15, fontweight="bold", x=0.01, ha="left")
    fig.tight_layout()
    save(fig, filename)


def ml_partial_dependence() -> None:
    """Partial dependence of growth on initial income, centred, against the linear slope."""
    _partial_dependence_figure(
        feature="ln_gdp0",
        slope_symbol="β₁",
        xlabels={"level": "ln(Başlangıç GSYH)", "within": "ln(Başlangıç GSYH) − ülke ort."},
        suptitle="Başlangıç geliri ile büyüme tahminleri arasındaki ilişki",
        filename="11_ml_partial_dependence.png",
        legend_loc="lower left",
    )


def ml_investment_partial_dependence() -> None:
    """Partial dependence of growth on investment share, centred, against the linear slope."""
    _partial_dependence_figure(
        feature="investment",
        slope_symbol="β₂",
        xlabels={"level": "Yatırım oranı (% GSYH)", "within": "Yatırım oranı − ülke ort."},
        suptitle="Yatırım oranı ile büyüme tahminleri arasındaki ilişki",
        filename="18_ml_investment_pdp.png",
        legend_loc="upper left",
    )


def p_label(p: float) -> str:
    return "< 0,001" if p < 0.001 else fmt(p, 3)


def ml_inference() -> None:
    """Forest plot of the R2 gain over the linear benchmark.

    For every task and tree model: the country-cluster bootstrap distribution of the gain
    (violin), its 95% interval (bar) and the point estimate. The table on the right gives
    the interval, the clustered Diebold-Mariano p value, the Holm-adjusted p value and the
    number of test folds the model wins.
    """
    rows = {(r["task"], r["model"]): r for r in RESULT["pwt11"]["ml_inference"]["rows"]}
    boot = pd.read_csv(TABLES / "ml_bootstrap.csv")
    folds = RESULT["pwt11"]["ml"]["outer_folds"]
    groups = [("within", "Ülke içi görev · karşılaştırma: Ülke içi EKK (FE)"),
              ("level", "Düzey görevi · karşılaştırma: Havuzlanmış EKK")]
    fig, ax = plt.subplots(figsize=(15, 5.9))
    fig.subplots_adjust(left=0.125, right=0.53, top=0.80, bottom=0.17)
    columns = {"delta": 1.04, "p": 1.70, "holm": 1.90, "wins": 2.12}
    y, ticks, labels, headers = 0, [], [], []
    for gi, (task, title) in enumerate(groups):
        headers.append((y, title))
        y -= 0.85
        for name, label in ML_MODELS.items():
            r = rows[(task, name)]
            color = ML_COLORS[name]
            data = boot[(boot["task"] == task) & (boot["model"] == name)]["delta_r2"].to_numpy()
            violin = ax.violinplot([data], positions=[y], orientation="horizontal", widths=0.78,
                                   showextrema=False)
            for body in violin["bodies"]:
                body.set_facecolor(to_rgba(color, 0.24))
                body.set_edgecolor(color)
                body.set_linewidth(1)
                body.set_alpha(None)
            excludes_zero = r["delta_r2_lo"] > 0 or r["delta_r2_hi"] < 0
            ax.hlines(y, r["delta_r2_lo"], r["delta_r2_hi"], color=color, lw=3.2, zorder=3)
            ax.plot(r["delta_r2"], y, "o", ms=12, mec=color, mew=2, zorder=4,
                    mfc=color if excludes_zero else "white")
            sign = "+" if r["delta_r2"] > 0 else ""
            ax.text(columns["delta"], y, f"{sign}{fmt(r['delta_r2'], 3)}", transform=ax.get_yaxis_transform(),
                    va="center", fontsize=15.5, fontweight="bold")
            ax.text(columns["delta"] + 0.21, y, f"[{fmt(r['delta_r2_lo'], 3)}; {fmt(r['delta_r2_hi'], 3)}]",
                    transform=ax.get_yaxis_transform(), va="center", fontsize=15.5)
            for key, value in [("p", p_label(r["p"])), ("holm", p_label(r["p_holm"])),
                               ("wins", f"{int(r['fold_wins'])}/{folds}")]:
                ax.text(columns[key], y, value, transform=ax.get_yaxis_transform(), va="center", fontsize=15.5)
            ticks.append(y)
            labels.append(label)
            y -= 1
        y -= 0.35 if gi == 0 else 0
    ax.axvline(0, color=BLACK, lw=1.4, ls="--", zorder=2)
    ax.set_yticks(ticks, labels, fontsize=15.5)
    ax.set_ylim(y + 0.45, 0.75)
    for hy, title in headers:
        ax.text(0.01, hy - 0.15, title, transform=ax.get_yaxis_transform(), fontsize=15, fontweight="bold",
                va="center", ha="left", zorder=5, bbox=dict(facecolor="white", edgecolor="none", pad=2))
        ax.axhline(hy - 0.45, color=LIGHT, lw=1)
    lo = min(r["delta_r2_lo"] for r in rows.values() if r.get("p") is not None)
    hi = max(r["delta_r2_hi"] for r in rows.values() if r.get("p") is not None)
    ax.set_xlim(lo - 0.06, hi + 0.06)
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("ΔR²: ağaç modeli − doğrusal model (test ülkeleri)")
    ax.xaxis.set_major_formatter(TICK_FORMAT)
    for col, head in [(columns["delta"], "ΔR²   [%95 GA]"), (columns["p"], "p"), (columns["holm"], "Holm p"),
                      (columns["wins"], "Kat")]:
        ax.text(col, 1.02, head, transform=ax.transAxes, fontsize=14.5, color=DARK, fontweight="bold", va="bottom")
    fig.text(0.125, 0.935, "Ağaç modelleri doğrusal modelden ne kadar iyi?", fontsize=19, fontweight="bold")
    fig.text(0.125, 0.875, "Nokta: ΔR² · çubuk: %95 küme bootstrap aralığı · gölge: 2.000 bootstrap çekilişi · "
             "dolu nokta: aralık sıfırı içermiyor", fontsize=14, color=DARK)
    fig.text(0.125, 0.015, "p: kümelenmiş Diebold–Mariano testi (129 ülke) · Holm p: altı karşılaştırma için düzeltilmiş · "
             "Kat: doğrusal modeli geçtiği test grubu", fontsize=13.5, color=MID)
    save(fig, "12_ml_inference.png")


def ml_folds() -> None:
    """Paired fold-level R2: each line joins the linear model and a tree model in one test fold."""
    ml = RESULT["pwt11"]["ml"]["tasks"]
    folds = RESULT["pwt11"]["ml"]["outer_folds"]
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.4), sharey=True)
    for ax, task in zip(axes, ["within", "level"]):
        linear, linear_label = ML_LINEAR[task]
        base = ml[task]["performance"][linear]["r2_folds"]
        for j, (name, label) in enumerate(ML_MODELS.items()):
            model = ml[task]["performance"][name]["r2_folds"]
            color = ML_COLORS[name]
            x0, x1 = 3 * j, 3 * j + 1.5
            for a, b in zip(base, model):
                better = b > a
                ax.plot([x0, x1], [a, b], color=color if better else MID, lw=2 if better else 1.6,
                        ls="-" if better else "--", zorder=2)
                ax.plot(x0, a, "s", ms=9, mfc="white", mec=BLACK, mew=1.6, zorder=3)
                ax.plot(x1, b, "o", ms=9, mfc=color, mec=color, zorder=3)
            wins = sum(b > a for a, b in zip(base, model))
            ax.text((x0 + x1) / 2, 0.37, f"{wins}/{folds}", ha="center", fontsize=16, fontweight="bold")
        ax.set_xticks([3 * j + 0.75 for j in range(3)], list(ML_MODELS.values()), fontsize=13.5)
        ax.set_xlim(-0.6, 8.1)
        ax.set_ylim(-0.02, 0.41)
        ax.grid(axis="x", visible=False)
        ax.set_title(f"{ML_TASKS[task]}\nkarşılaştırma: {linear_label}", fontsize=14.5)
        ax.yaxis.set_major_formatter(TICK_FORMAT)
    axes[0].set_ylabel("Test grubundaki R²")
    handles = [plt.Line2D([], [], marker="s", ls="", ms=9, mfc="white", mec=BLACK, label="Doğrusal model"),
               plt.Line2D([], [], marker="o", ls="", ms=9, mfc=BLACK, mec=BLACK, label="Ağaç modeli"),
               plt.Line2D([], [], color=BLACK, lw=2, label="Ağaç modeli daha iyi"),
               plt.Line2D([], [], color=MID, lw=1.6, ls="--", label="Doğrusal model daha iyi")]
    fig.legend(handles=handles, loc="lower center", ncol=4, bbox_to_anchor=(0.5, -0.02), fontsize=13)
    fig.suptitle("Beş test grubunun her birinde doğrusal model ile ağaç modeli", fontsize=16, fontweight="bold",
                 x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0.07, 1, 1))
    save(fig, "13_ml_folds.png")


def ml_model_profiles(within: pd.DataFrame) -> None:
    """Compare observed and held-out within-country growth for each tree model."""
    turkey = within.loc[within["country"].eq("TUR")].sort_values("period")
    years = turkey["period"].to_numpy()
    turkey_limit = np.ceil(turkey[["y", *ML_MODELS]].abs().max().max() + 0.5)
    limit = 10
    ticks = np.linspace(-limit, limit, 5)

    for number, (model, name) in enumerate(ML_MODELS.items(), start=14):
        color = ML_COLORS[model]
        fig, (observed, example) = plt.subplots(1, 2, figsize=(13.2, 4.55),
                                                gridspec_kw={"width_ratios": [1, 1.34]},
                                                layout="constrained")
        shown = within[["y", model]].abs().le(limit).all(axis=1)
        observed.scatter(within.loc[shown, "y"], within.loc[shown, model], s=16,
                         color=color, alpha=0.32, linewidths=0, zorder=3)
        observed.plot([-limit, limit], [-limit, limit], ls="--", color=MID, lw=1.5, label="Bire bir uyum")
        observed.set(xlim=(-limit, limit), ylim=(-limit, limit), xticks=ticks,
                     yticks=ticks, xlabel="Gerçekleşen sapma (yüzde puan)",
                     ylabel="Tahmin edilen sapma (yüzde puan)")
        observed.set_aspect("equal")
        observed.set_title("Test ülkeleri", loc="center", fontsize=16, pad=10)
        observed.legend(loc="upper left", fontsize=11)

        example.axhline(0, color=MID, lw=1.0, zorder=2)
        example.plot(years, turkey["y"], color=BLACK, marker="o", lw=2.5, ms=6, label="Gerçekleşen")
        example.plot(years, turkey[model], color=color, marker="s", mfc="white", mew=1.5,
                     ls="--", lw=2.1, ms=6, label="Tahmin edilen")
        example.set(ylim=(-turkey_limit, turkey_limit), xlabel="Beş yıllık dönemin başlangıcı",
                    ylabel="Büyüme sapması (yüzde puan)")
        example.set_xticks(years, [str(year) for year in years], fontsize=11)
        example.set_title("Türkiye · test ülkesi örneği", fontsize=16, pad=10)
        example.legend(loc="upper right", fontsize=11, ncol=2)
        example.grid(axis="x", visible=False)

        comma_ticks(observed)
        comma_ticks(example, x=False)
        count = f"{shown.sum():,} / {len(within):,}".replace(",", ".")
        fig.suptitle(f"{name} · Ülke içi büyüme sapmaları", fontsize=17, fontweight="bold", color=color)
        fig.supxlabel(f"Sol grafik ±{limit} yüzde puan aralığını gösterir ({count} gözlem). "
                      "Performans ölçütleri tüm test gözlemlerinden hesaplanır.", fontsize=12, color=DARK)
        save(fig, f"{number:02d}_ml_{model}.png")


def ml_errors_by_growth(within: pd.DataFrame) -> None:
    """Summarize signed and absolute held-out errors by observed growth quintile."""
    quintiles = pd.qcut(within["y"], 5, labels=False)
    errors = within[list(ML_MODELS)].sub(within["y"], axis=0)
    signed_mean = errors.groupby(quintiles).mean()
    mean_absolute = errors.abs().groupby(quintiles).mean()

    fig, axes = plt.subplots(1, 2, figsize=(13.8, 5.1))
    groups = np.arange(5)
    width = 0.23
    labels = ["En düşük\n%20", "2. dilim", "3. dilim", "4. dilim", "En yüksek\n%20"]
    for ax, values, title in zip(axes, (signed_mean, mean_absolute),
                                 ("Ortalama hata (tahmin − gerçekleşen)", "Ortalama mutlak hata")):
        for index, (model, label) in enumerate(ML_MODELS.items()):
            ax.bar(groups + (index - 1) * width, values[model], width, label=label, **ML_BAR_STYLE[model])
        ax.axhline(0, color=BLACK, linewidth=1.1)
        ax.set_xticks(groups, labels, fontsize=12)
        ax.set_title(title, fontsize=15)
        ax.set_ylabel("Yüzde puan")
        comma_ticks(ax, x=False)

    fig.suptitle("Test hataları · gerçekleşen ülke içi büyüme sapmalarına göre",
                 x=0.02, ha="left", fontsize=17, fontweight="bold")
    handles, names = axes[0].get_legend_handles_labels()
    fig.legend(handles, names, loc="lower center", ncol=3, bbox_to_anchor=(0.5, 0.005))
    fig.tight_layout(rect=(0, 0.10, 1, 0.93))
    save(fig, "17_ml_errors_by_growth.png")


def ml_rmse_mae() -> None:
    """Compare test RMSE (with 95% cluster bootstrap CI) and MAE across models."""
    perf = pd.read_csv(TABLES / "ml_performance.csv").set_index(["task", "model"])
    inf = pd.read_csv(TABLES / "ml_inference.csv").set_index(["task", "model"])
    fig, axes = plt.subplots(2, 2, figsize=(13.4, 7.6), sharex="row")
    metrics = [
        ("rmse", "RMSE (yüzde puan) · %95 küme bootstrap aralığı", True),
        ("mae", "MAE (yüzde puan)", False),
    ]
    for row, (metric, xlabel, with_ci) in enumerate(metrics):
        for col, (task, title) in enumerate(ML_TASKS.items()):
            ax = axes[row, col]
            linear, linear_label = ML_LINEAR[task]
            names = [(linear, linear_label, "linear")] + [(n, label, n) for n, label in ML_MODELS.items()]
            for i, (name, _, style) in enumerate(names):
                y = len(names) - 1 - i
                val = float(perf.loc[(task, name), metric])
                ax.barh(y, val, height=0.62, **ML_BAR_STYLE[style])
                if with_ci:
                    lo = float(inf.loc[(task, name), "rmse_lo"])
                    hi = float(inf.loc[(task, name), "rmse_hi"])
                    ax.errorbar(val, y, xerr=[[val - lo], [hi - val]], color=BLACK, capsize=4, lw=1.5, zorder=3)
                    text_x = hi + 0.06
                else:
                    text_x = val + 0.04
                ax.text(text_x, y, fmt(val, 3), va="center", fontsize=12.5, fontweight="bold")
            ax.set_yticks(range(len(names)), [label for _, label, _ in reversed(names)])
            if row == 0:
                ax.set_title(title, fontsize=15)
            ax.set_xlim(0, 4.35 if with_ci else 2.65)
            ax.set_axisbelow(True)
            ax.grid(axis="y", visible=False)
            ax.set_xlabel(xlabel)
            ax.xaxis.set_major_formatter(TICK_FORMAT)
    fig.suptitle("Test ülkelerinde tahmin hatası · RMSE ve MAE karşılaştırması",
                 fontsize=15.5, fontweight="bold", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0, 1, 0.96))
    save(fig, "19_ml_rmse_mae.png")


def ml_turkey_comparison(predictions: pd.DataFrame) -> None:
    """Compare actual growth and all models' out-of-fold predictions for Turkey."""
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.2), sharey=False)
    ylabels = {"level": "Yıllık ortalama büyüme (%)", "within": "Büyüme sapması (yüzde puan)"}
    for ax, (task, title) in zip(axes, ML_TASKS.items()):
        sub = predictions.loc[predictions["task"].eq(task) & predictions["country"].eq("TUR")].sort_values("period")
        years = sub["period"].to_numpy()
        linear, linear_label = ML_LINEAR[task]
        ax.axhline(0, color=MID, lw=1.0, zorder=1)
        ax.plot(years, sub["y"], color=BLACK, lw=2.8, marker="o", ms=6.5, label="Gerçekleşen", zorder=4)
        ax.plot(years, sub[linear], color=ECON_COLORS["pooled"], lw=1.9, ls=":", marker="D", ms=5,
                mfc="white", mew=1.4, label="Doğrusal model (EKK / FE)" if task == "level" else "_nolegend_",
                zorder=2)
        for name, label in ML_MODELS.items():
            style = {**ML_LINE_STYLE[name], "markevery": 1, "ms": 5.5}
            ax.plot(years, sub[name], label=label, zorder=3, **style)
        ax.set_title(f"{title}\nDoğrusal referans: {linear_label}", fontsize=14)
        ax.set_xticks(years, [str(y) for y in years], fontsize=10.5)
        ax.set_xlabel("Beş yıllık dönemin başlangıcı")
        ax.set_ylabel(ylabels[task])
        ax.grid(axis="x", visible=False)
        comma_ticks(ax, x=False)
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower center", ncol=5, bbox_to_anchor=(0.5, -0.01), fontsize=12)
    fig.suptitle("Türkiye · test ülkesi olarak tüm modellerin dönem bazlı tahmin karşılaştırması",
                 fontsize=15.5, fontweight="bold", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0.08, 1, 0.96))
    save(fig, "20_ml_turkey_comparison.png")


def ml_interaction_2d(df: pd.DataFrame) -> None:
    """2D partial dependence of within-country growth on initial income and investment."""
    tv = ["ln_gdp0", "investment", "pop_growth", "ln_hc0"]
    ordered = df.sort_values(["country", "period"]).reset_index(drop=True)
    x = ordered[tv + ["period"]].copy()
    x[tv] = x[tv] - ordered.groupby("country")[tv].transform("mean")
    y = ordered["growth"] - ordered.groupby("country")["growth"].transform("mean")

    params = RESULT["pwt11"]["ml"]["tasks"]["within"]["parameters"]
    seed = RESULT["pwt11"]["ml"]["seed"]
    estimators = {
        "random_forest": RandomForestRegressor(n_estimators=500, random_state=seed, n_jobs=1,
                                               **params["random_forest"]),
        "xgboost": XGBRegressor(subsample=0.8, colsample_bytree=0.8, tree_method="hist",
                                random_state=seed, n_jobs=1, **params["xgboost"]),
        "lightgbm": LGBMRegressor(subsample=0.8, subsample_freq=1, colsample_bytree=0.8,
                                  random_state=seed, deterministic=True, force_row_wise=True,
                                  n_jobs=1, verbose=-1, **params["lightgbm"]),
    }

    surfaces = {}
    for name, est in estimators.items():
        est.fit(x, y)
        pdp = partial_dependence(est, x, ["ln_gdp0", "investment"], grid_resolution=18,
                                 percentiles=(0.05, 0.95), kind="average", method="brute")
        gx, gy = pdp["grid_values"]
        zz = pdp["average"][0].T  # shape (len(gy), len(gx)) for contourf(gx, gy, zz)
        surfaces[name] = (gx, gy, zz - zz.mean())

    raw_lim = max(abs(zz).max() for _, _, zz in surfaces.values())
    lim = float(np.ceil(raw_lim * 2) / 2)
    cmap = LinearSegmentedColormap.from_list("panel_div", [ML_COLORS["xgboost"], "#F7F5F0", ML_COLORS["random_forest"]])
    norm = TwoSlopeNorm(vmin=-lim, vcenter=0.0, vmax=lim)
    levels = np.linspace(-lim, lim, 17)

    fig, axes = plt.subplots(1, 3, figsize=(15, 4.9), sharex=True, sharey=True, layout="constrained")
    gx0, gy0, _ = next(iter(surfaces.values()))
    in_bounds = (
        x["ln_gdp0"].between(gx0[0], gx0[-1]) & x["investment"].between(gy0[0], gy0[-1])
    )
    cf = None
    for ax, (name, label) in zip(axes, ML_MODELS.items()):
        gx, gy, zz = surfaces[name]
        cf = ax.contourf(gx, gy, zz, levels=levels, cmap=cmap, norm=norm, extend="both")
        ax.contour(gx, gy, zz, levels=7, colors=BLACK, linewidths=0.6, alpha=0.45)
        ax.scatter(x.loc[in_bounds, "ln_gdp0"], x.loc[in_bounds, "investment"],
                   s=8, color=BLACK, alpha=0.14, linewidths=0)
        ax.set_title(label, fontsize=15, color=ML_COLORS[name])
        ax.set_xlabel("ln(Başlangıç GSYH) − ülke ort.")
        comma_ticks(ax)
    axes[0].set_ylabel("Yatırım oranı − ülke ort.")
    cbar = fig.colorbar(cf, ax=axes, shrink=0.92, pad=0.02, ticks=np.linspace(-4, 4, 9))
    cbar.set_label("Merkezlenmiş ortalama tahmin (yüzde puan)")
    cbar.ax.yaxis.set_major_formatter(TICK_FORMAT)
    fig.suptitle("Ağaç modellerinde ortak etki: Başlangıç geliri × Yatırım oranı (Ülke içi görev)",
                 fontsize=15.5, fontweight="bold")
    save(fig, "21_ml_interaction_2d.png")


def main() -> None:
    df = pd.read_csv(PROCESSED / "panel_pwt11.csv")
    turkey_korea()
    panel_structure(df)
    pooled_vs_within(df)
    convergence()
    coefficients()
    panel_length()
    turkey()
    fixed_effect_distribution()
    ml_performance()
    ml_importance()
    ml_partial_dependence()
    ml_investment_partial_dependence()
    ml_inference()
    ml_folds()
    ml_rmse_mae()
    predictions = pd.read_csv(TABLES / "ml_predictions.csv")
    within = predictions.loc[predictions["task"].eq("within")]
    ml_model_profiles(within)
    ml_errors_by_growth(within)
    ml_turkey_comparison(predictions)
    ml_interaction_2d(df)


if __name__ == "__main__":
    main()
