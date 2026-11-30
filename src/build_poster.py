"""Build the conference poster (A0 portrait, PDF).

Same visual language as the report and the slides: light theme, shared palette, Cambria
headings and Calibri text. Every number is read from outputs/results.json and every chart
is a figure from outputs/figures, so the poster always matches the analysis.

Layout: a title band, a strip of four headline results, three columns of numbered
sections and a footer. Each column is a reportlab Frame; the build fails loudly if a
column overflows instead of silently dropping content.

Input : outputs/results.json, outputs/figures/*.png, config/authors.json (optional)
Output: poster/panel_data_poster.pdf
"""
from PIL import Image as PILImage
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A0
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Frame, Image, Paragraph, Spacer, Table, TableStyle

from authors import load_authors
from build_report import BODY, HEADING, RESULT, THEME, coef, num, p_value, stars, thousands
from paths import FIGURES, ROOT

POSTER = ROOT / "poster" / "panel_data_poster.pdf"
REPO_URL = "https://github.com/devbarans/panel-data-convergence"
REPO_LABEL = "github.com/devbarans/panel-data-convergence"

S, K = RESULT["pwt11"], RESULT["pwt5"]
ML = S["ml"]["tasks"]
OLS, FE, RE = "pooled", "fe", "re"
COVER = load_authors()

INK, DARK, MID, RULE, CARD, ACCENT = (
    colors.HexColor(THEME[key]) for key in ("ink", "text", "muted", "line", "tint", "accent")
)
WHITE = colors.white

W, H = A0                    # 2384 x 3370 pt
MARGIN = 85                  # 30 mm
GUTTER = 60
COL_W = (W - 2 * MARGIN - 2 * GUTTER) / 3

STYLE = {
    "body": ParagraphStyle("body", fontName=BODY, fontSize=25, leading=34.5, textColor=INK, spaceAfter=16),
    "lead": ParagraphStyle("lead", fontName=BODY, fontSize=27, leading=37, textColor=INK, spaceAfter=16),
    "caption": ParagraphStyle("caption", fontName=BODY, fontSize=19.5, leading=25, textColor=MID,
                              spaceBefore=8, spaceAfter=24),
    "h2": ParagraphStyle("h2", fontName="Body-B", fontSize=27, leading=34, textColor=INK, spaceBefore=6,
                         spaceAfter=8),
    "bullet": ParagraphStyle("bullet", fontName=BODY, fontSize=25, leading=34.5, textColor=INK, leftIndent=30,
                             bulletIndent=2, bulletFontSize=14, bulletOffsetY=2, spaceAfter=10),
    "cell": ParagraphStyle("cell", fontName=BODY, fontSize=20.5, leading=25, textColor=INK),
    "cell_c": ParagraphStyle("cell_c", fontName=BODY, fontSize=20.5, leading=25, textColor=INK, alignment=TA_CENTER),
    "cell_b": ParagraphStyle("cell_b", fontName="Body-B", fontSize=20.5, leading=25, textColor=INK),
    "head": ParagraphStyle("head", fontName="Body-B", fontSize=20.5, leading=25, textColor=WHITE),
    "head_c": ParagraphStyle("head_c", fontName="Body-B", fontSize=20.5, leading=25, textColor=WHITE,
                             alignment=TA_CENTER),
    "equation": ParagraphStyle("equation", fontName=HEADING, fontSize=23, leading=32, textColor=INK,
                               alignment=TA_CENTER),
    "reference": ParagraphStyle("reference", fontName=BODY, fontSize=17.5, leading=22.5, textColor=DARK,
                                leftIndent=22, firstLineIndent=-22, spaceAfter=6),
}


# ---------------------------------------------------------------- flowables
def p(text: str, style: str = "body") -> Paragraph:
    return Paragraph(text, STYLE[style])


def bullets(items: list[str]) -> list:
    return [Paragraph(item, STYLE["bullet"], bulletText="■") for item in items]


def section(number: int, title: str) -> Table:
    """Numbered section heading with an accent rule."""
    t = Table([[Paragraph(str(number), ParagraphStyle("n", fontName=HEADING, fontSize=36, leading=40,
                                                      textColor=WHITE, alignment=TA_CENTER)),
                Paragraph(title, ParagraphStyle("t", fontName=HEADING, fontSize=44, leading=50, textColor=INK))]],
              colWidths=[64, COL_W - 64], rowHeights=[64])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), ACCENT),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (0, 0), 0), ("RIGHTPADDING", (0, 0), (0, 0), 0),
        ("LEFTPADDING", (1, 0), (1, 0), 22),
        ("LINEBELOW", (0, 0), (-1, 0), 3, ACCENT),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6), ("TOPPADDING", (0, 0), (-1, -1), 6),
    ]))
    t.spaceBefore, t.spaceAfter = 10, 26
    return t


def figure(file: str, caption: str, width: float = COL_W) -> list:
    w, h = PILImage.open(FIGURES / file).size
    return [Image(str(FIGURES / file), width=width, height=width * h / w), p(caption, "caption")]


def table(rows: list[list], widths: list[float], center_from: int = 1) -> Table:
    data = []
    for ri, row in enumerate(rows):
        cells = []
        for ci, c in enumerate(row):
            if ri == 0:
                style = "head_c" if ci >= center_from else "head"
            else:
                style = "cell_c" if ci >= center_from else ("cell_b" if ci == 0 else "cell")
            cells.append(Paragraph(c, STYLE[style]))
        data.append(cells)
    t = Table(data, colWidths=[COL_W * f for f in widths])
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), ACCENT),
        ("LINEBELOW", (0, 1), (-1, -1), 0.8, RULE),
        ("LINEBELOW", (0, -1), (-1, -1), 2, INK),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LEFTPADDING", (0, 0), (-1, -1), 10), ("RIGHTPADDING", (0, 0), (-1, -1), 10),
    ]
    for ri in range(2, len(data), 2):
        style.append(("BACKGROUND", (0, ri), (-1, ri), CARD))
    t.setStyle(TableStyle(style))
    t.spaceAfter = 12
    return t


def callout(text: str) -> Table:
    t = Table([[p(text, "lead")]], colWidths=[COL_W])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), CARD), ("LINEBEFORE", (0, 0), (0, -1), 8, ACCENT),
        ("LEFTPADDING", (0, 0), (-1, -1), 28), ("RIGHTPADDING", (0, 0), (-1, -1), 24),
        ("TOPPADDING", (0, 0), (-1, -1), 20), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    t.spaceBefore, t.spaceAfter = 6, 26
    return t


def validation_diagram() -> Drawing:
    """Five outer folds: each row is one round, the dark cell is the held-out country group."""
    folds = S["ml"]["outer_folds"]
    label_w, gap, cell_h = 110, 8, 40
    cell_w = (COL_W - label_w - (folds - 1) * gap) / folds
    height = 46 + folds * (cell_h + gap)
    d = Drawing(COL_W, height)
    for g in range(folds):
        d.add(String(label_w + g * (cell_w + gap) + cell_w / 2, height - 26, f"{g + 1}. grup",
                     fontName=BODY, fontSize=18, fillColor=MID, textAnchor="middle"))
    for r in range(folds):
        y = height - 46 - (r + 1) * (cell_h + gap) + gap
        d.add(String(0, y + 12, f"Tur {r + 1}", fontName="Body-B", fontSize=20, fillColor=INK))
        for g in range(folds):
            test = g == r
            x = label_w + g * (cell_w + gap)
            d.add(Rect(x, y, cell_w, cell_h, fillColor=ACCENT if test else CARD,
                       strokeColor=ACCENT if test else RULE,
                       strokeWidth=1.2))
            d.add(String(x + cell_w / 2, y + 12, "Test" if test else "Eğitim", fontName="Body-B" if test else BODY,
                         fontSize=18, fillColor=WHITE if test else DARK, textAnchor="middle"))
    return d


# ---------------------------------------------------------------- content helpers
def wins(task: str, model: str) -> int:
    linear = {"level": "pooled_ols", "within": "fe_ols"}[task]
    return sum(a > b for a, b in zip(ML[task]["performance"][model]["r2_folds"],
                                     ML[task]["performance"][linear]["r2_folds"]))


def cell(model: str, variable: str) -> str:
    c = coef(model, variable)
    if c is None:
        return "—"
    return f"<b>{num(c['estimate'], 3)}{stars(c['p'])}</b><br/><font size=17 color='#595959'>({num(c['std_error'], 3)})</font>"


# ---------------------------------------------------------------- columns
def column_one() -> list:
    g, desc = S["intro"], S["descriptives"]
    N, T, OBS = S["data"]["N"], S["data"]["T"], S["data"]["observations"]
    return [
        section(1, "Soru"),
        p(f"1973'te Türkiye'de kişi başı gelir {num(g['TUR_1973'], 1)} bin dolar, Güney Kore'de "
          f"{num(g['KOR_1973'], 1)} bin dolardı. 2023'te Kore {num(g['KOR_2023'], 1)} bin, Türkiye "
          f"{num(g['TUR_2023'], 1)} bin dolara ulaştı. Arjantin ise 1973'te Kore'nin önündeyken 2023'te "
          f"{num(g['ARG_2023'], 1)} bin dolarla üç ülkenin en gerisinde kaldı.", "lead"),
        *figure("01_turkey_korea.png", "Şekil 1. Kişi başı reel GSYH, 1960–2023 (rgdpe / nüfus, zincirlenmiş satın "
                "alma gücü paritesi, 2021 doları, logaritmik eksen). Kaynak: PWT 11.0."),
        p("Solow modeli iki hipotez önerir. <b>Koşulsuz yakınsama:</b> yoksul ülkeler, başka hiçbir şey kontrol "
          "edilmeden daha hızlı büyür. <b>Koşullu yakınsama:</b> her ülke kendi denge gelirine yakınsar; denge "
          "düzeyinden uzak olan daha hızlı büyür (Mankiw, Romer ve Weil, 1992)."),
        p("Denge düzeyini belirleyen kurumlar, coğrafya ve kültür büyük ölçüde gözlenemez ve başlangıç geliriyle "
          "ilişkilidir. Panel veri bu ülke etkilerini kontrol etmeye izin verir (Islam, 1995)."),

        section(2, "Veri"),
        p(f"<b>Penn World Table 11.0</b> (Ekim 2025). 1973–2023 arasında her yıl verisi olan {N} ülke; on adet beş "
          f"yıllık dönem. <b>N = {N}, T = {T}, {thousands(OBS)} gözlem</b>, dengeli panel. Karşılaştırma için "
          f"PWT 5 (1991): {K['data']['N']} ülke × {K['data']['T']} dönem, 1960–1985."),
        table([
            ["Değişken", "Tanım", "Ort. (SS)"],
            ["Büyüme", "Kişi başı reel GSYH'nin yıllık ortalama log büyümesi (%)",
             f"{num(desc['growth']['mean'])} ({num(desc['growth']['std'])})"],
            ["ln y<sub>0</sub>", "Dönem başı kişi başı gelirin logu",
             f"{num(desc['ln_gdp0']['mean'])} ({num(desc['ln_gdp0']['std'])})"],
            ["Yatırım", "Yatırımın GSYH payı, dönem ortalaması (%)",
             f"{num(desc['investment']['mean'], 1)} ({num(desc['investment']['std'], 1)})"],
            ["Nüfus", "Nüfusun yıllık ortalama log artışı (%)",
             f"{num(desc['pop_growth']['mean'])} ({num(desc['pop_growth']['std'])})"],
            ["ln h<sub>0</sub>", "Dönem başı beşeri sermaye endeksinin logu",
             f"{num(desc['ln_hc0']['mean'])} ({num(desc['ln_hc0']['std'])})"],
        ], [0.2, 0.55, 0.25], center_from=2),

        section(3, "Model ve yöntem"),
        p("g<sub>it</sub> = β<sub>1</sub> ln y<sub>i,t−1</sub> + β<sub>2</sub> s<sub>it</sub> + β<sub>3</sub> "
          "n<sub>it</sub> + β<sub>4</sub> ln h<sub>i,t−1</sub> + γ L<sub>i</sub> + δ<sub>t</sub> + μ<sub>i</sub> "
          "+ ε<sub>it</sub>", "equation"),
        Spacer(1, 14),
        p("β<sub>1</sub> yakınsama katsayısıdır; δ<sub>t</sub> ortak dönem şoklarını, μ<sub>i</sub> zamanla "
          "değişmeyen ülke etkisini temsil eder. Üç tahmin edicinin farkı μ<sub>i</sub>'nin ele alınışındadır:"),
        *bullets([
            "<b>Havuzlanmış EKK:</b> μ<sub>i</sub> yok sayılır.",
            "<b>Sabit etkiler (FE):</b> μ<sub>i</sub> açıklayıcılarla ilişkili olabilir; yalnızca ülke içi "
            "değişim kullanılır.",
            "<b>Rassal etkiler (RE):</b> μ<sub>i</sub> açıklayıcılarla ilişkisiz varsayılır.",
        ]),
        p("Model seçimi F, Breusch–Pagan LM, Hausman ve kümelenmiş Mundlak testleriyle; varsayımlar Wooldridge, "
          "değiştirilmiş Wald ve Pesaran CD testleriyle sınandı. Tüm çıkarımlar ülke düzeyinde kümelenmiş standart "
          "hatalarla yapıldı."),
    ]


def column_two() -> list:
    b = S["bivariate_slopes"]
    tests = S["tests"]
    F_, BP, HA, MU = tests["f_poolability"], tests["breusch_pagan_lm"], tests["hausman"], tests["mundlak"]
    WO, MW, CD = tests["wooldridge"], tests["modified_wald"], tests["pesaran_cd"]
    fit = {x["model"]: x for x in S["fit"]}
    speed = S["convergence_speed"]
    cs11, cs5 = list(S["cross_section_slopes"].values()), list(K["cross_section_slopes"].values())
    rows = [["Bağımlı: büyüme (%)", "EKK", "FE", "RE"]]
    for v, label in [("ln_gdp0", "ln y<sub>0</sub>"), ("investment", "Yatırım"), ("pop_growth", "Nüfus artışı"),
                     ("ln_hc0", "ln h<sub>0</sub>"), ("landlocked", "Kıyısız")]:
        rows.append([label, cell(OLS, v), cell(FE, v), cell(RE, v)])
    rows.append(["R² (ülke içi)", *[num(fit[m]["r2_within"], 3) for m in (OLS, FE, RE)]])
    rows.append(["Yarılanma süresi", *[f"{round(speed[m]['half_life'])} yıl" for m in (OLS, FE, RE)]])
    return [
        section(4, "Bulgular"),
        p("Havuzlanmış ilişki yakınsamayı gizliyor", "h2"),
        *figure("03_pooled_vs_within.png", f"Şekil 2. Büyüme ile başlangıç geliri. Solda tüm gözlemler "
                f"(eğim {num(b['pooled'])}), sağda ülke ortalamalarından sapmalar (eğim {num(b['within'])})."),
        callout(f"Bir ülke kendi ortalamasına göre zenginleştikçe yavaşlıyor. Ülke içi eğim, havuzlanmış eğimin "
                f"yaklaşık <b>{round(b['within'] / b['pooled'])} katı</b>."),
        p("Tahmin sonuçları", "h2"),
        table(rows, [0.34, 0.22, 0.22, 0.22]),
        p("Parantez içi: kümelenmiş standart hata. *** p &lt; 0,01; ** p &lt; 0,05; * p &lt; 0,10. Dönem "
          "etkileri tüm modellerde var. Kıyısızlık zamanla sabit olduğundan FE'de tahmin edilemez.", "caption"),
        p("Model seçimi ve varsayımlar", "h2"),
        table([
            ["Test", "İstatistik", "p", "Sonuç"],
            ["F", f"F({F_['df'][0]}; {thousands(F_['df'][1])}) = {num(F_['statistic'])}", p_value(F_["p"]),
             "Ülke etkileri var"],
            ["Breusch–Pagan", f"χ²({BP['df']}) = {num(BP['statistic'], 1)}", p_value(BP["p"]), "RE &gt; EKK"],
            ["Hausman", f"χ²({HA['df']}) = {num(HA['statistic'], 1)}", p_value(HA["p"]), "FE &gt; RE"],
            ["Mundlak (küm.)", f"χ²({MU['df']}) = {num(MU['statistic'], 1)}", p_value(MU["p"]), "FE &gt; RE"],
            ["Wooldridge", f"F({WO['df'][0]}; {WO['df'][1]}) = {num(WO['statistic'], 1)}", p_value(WO["p"]),
             "Seri korelasyon"],
            ["Değ. Wald", f"χ²({MW['df']}) = {thousands(MW['statistic'])}", p_value(MW["p"]), "Değişen varyans"],
            ["Pesaran CD", f"CD = {num(CD['statistic'])}", p_value(CD["p"]), "H₀ reddedilemedi"],
        ], [0.27, 0.33, 0.14, 0.26], center_from=1),
        Spacer(1, 10),
        p("Eski veri, yeni veri: koşulsuz yakınsama", "h2"),
        *figure("04_convergence.png", f"Şekil 3. Her beş yıllık dönem için ayrı yatay kesit eğimi. PWT 5'te "
                f"{sum(v > 0 for v in cs5)}/{len(cs5)} dönem pozitif (ıraksama), PWT 11.0'da "
                f"{sum(v < 0 for v in cs11)}/{len(cs11)} dönem negatif."),
        p(f"Koşulsuz eğimler küçük ve oynak. Buna karşılık FE yakınsama katsayısı iki veride de belirgin: PWT 5'te "
          f"{num(coef(FE, 'ln_gdp0', K)['estimate'])}, PWT 11.0'da {num(coef(FE, 'ln_gdp0')['estimate'])} "
          "(Kremer, Willis ve You, 2022; Acemoglu ve Molina, 2022)."),
    ]


def column_three() -> list:
    names = {"random_forest": "Random Forest", "xgboost": "XGBoost", "lightgbm": "LightGBM"}
    perf = lambda task, m: ML[task]["performance"][m]
    best = max(names, key=lambda m: perf("within", m)["r2"])
    pd_slope = {m: ML["within"]["partial_dependence"][m]["ln_gdp0"]["slope"] for m in names}
    speed = S["convergence_speed"]
    tur = S["turkey"]
    p18 = next(x for x in tur["periods"] if x["period"] == 2018)
    folds = S["ml"]["outer_folds"]
    return [
        section(5, "Makine öğrenmesi"),
        p("Doğrusal modeller başlangıç geliri için tek bir eğim varsayar. <b>Random Forest</b> (Breiman, 2001), "
          "<b>XGBoost</b> (Chen ve Guestrin, 2016) ve <b>LightGBM</b> (Ke vd., 2017) eşikleri ve etkileşimleri "
          "veriden öğrenir. İki görev kuruldu: <b>düzey</b> (karşılığı havuzlanmış EKK) ve <b>ülke içi</b> "
          "(ülke ortalamasından sapmalar; karşılığı FE)."),
        validation_diagram(),
        p(f"Şekil 4. Ülkeye göre gruplanmış {folds} katlı çapraz doğrulama: bir ülkenin bütün dönemleri ya eğitimde "
          f"ya testte. Hiperparametreler eğitim ülkelerinde {S['ml']['inner_folds']} katlı iç doğrulamayla seçildi "
          "(Varma ve Simon, 2006).", "caption"),
        *figure("09_ml_performance.png", "Şekil 5. Test ülkelerinde birleşik R²; hata çubukları beş test grubu "
                "arasındaki standart sapma."),
        callout(f"{names[best]} ülke içi R²'yi <b>{num(perf('within', 'fe_ols')['r2'], 3)} → "
                f"{num(perf('within', best)['r2'], 3)}</b> taşıyor ve doğrusal modeli "
                f"<b>{wins('within', best)}/{folds}</b> test grubunda geçiyor (düzeyde {wins('level', best)}/{folds})."),
        *figure("11_ml_partial_dependence.png", "Şekil 6. Başlangıç gelirinin kısmi bağımlılık eğrileri ve doğrusal "
                f"modelin eğimi. Ülke içi eğimler: {', '.join(f'{names[m]} {num(v)}' for m, v in pd_slope.items())}; "
                f"FE {num(ML['within']['linear_slopes']['ln_gdp0'])}."),

        section(6, "Türkiye"),
        p(f"1973–2023 ortalama büyüme: Türkiye <b>%{num(tur['mean_growth'])}</b>, {S['data']['N']} ülke "
          f"%{num(tur['sample_mean_growth'])}. Ülke sabit etkisinde {tur['fixed_effect_rank']}. sıra. "
          f"2018–23'te gerçekleşen büyüme, FE modelinin uyum değerinin {num(p18['residual'], 1)} puan üzerinde."),

        section(7, "Sonuç"),
        *bullets([
            "<b>Ülke içindeki negatif gelir eğimi koşullu yakınsamayla uyumlu.</b>",
            f"Ülke etkileri kontrol edilince yarılanma süresi {round(speed['pooled']['half_life'])} yıldan "
            f"<b>{round(speed['fe']['half_life'])} yıla</b> iniyor (Nickell yanlılığına duyarlı).",
            f"Ülke içinde yatırım oranı 10 puan yüksekken büyüme yaklaşık "
            f"<b>{num(10 * coef(FE, 'investment')['estimate'], 1)} puan</b> yüksek; ilişki nedensel değil, koşullu.",
            "Ağaç modellerinde mutlak test hatası büyüme sapmalarının iki uç diliminde daha yüksek.",
        ]),
        p("<b>Sınırlılıklar.</b> Dinamik panel (Nickell) yanlılığı, yatırımın içselliği ve makine öğrenmesinin "
          "geriye dönük değerlendirilmesi. Sonraki adım: GMM tahmini ve zamana göre ayrılmış test.", "caption"),
    ]


REFERENCES = [
    "Acemoglu, D. ve Molina, C. (2022). Converging to converge? A comment. <i>NBER Macroeconomics Annual</i>, 36.",
    "Breiman, L. (2001). Random forests. <i>Machine Learning</i>, 45(1).",
    "Chen, T. ve Guestrin, C. (2016). XGBoost: a scalable tree boosting system. <i>Proc. 22nd ACM SIGKDD</i>.",
    "Feenstra, R. C., Inklaar, R. ve Timmer, M. P. (2015). The next generation of the Penn World Table. "
    "<i>American Economic Review</i>, 105(10).",
    "Islam, N. (1995). Growth empirics: a panel data approach. <i>Quarterly Journal of Economics</i>, 110(4).",
    "Ke, G. vd. (2017). LightGBM: a highly efficient gradient boosting decision tree. <i>Advances in Neural "
    "Information Processing Systems</i>, 30.",
    "Kremer, M., Willis, J. ve You, Y. (2022). Converging to convergence. <i>NBER Macroeconomics Annual</i>, 36.",
    "Mankiw, N. G., Romer, D. ve Weil, D. N. (1992). A contribution to the empirics of economic growth. "
    "<i>Quarterly Journal of Economics</i>, 107(2).",
    "Mundlak, Y. (1978). On the pooling of time series and cross section data. <i>Econometrica</i>, 46(1).",
    "Nickell, S. (1981). Biases in dynamic models with fixed effects. <i>Econometrica</i>, 49(6).",
    "Varma, S. ve Simon, R. (2006). Bias in error estimation when using cross-validation for model selection. "
    "<i>BMC Bioinformatics</i>, 7.",
]


# ---------------------------------------------------------------- page furniture
def header(c: Canvas) -> float:
    """Title band. Returns the y coordinate of its lower edge."""
    top = H - MARGIN
    label = f"{COVER['course']} dersi · panel veri ekonometrisi" if COVER["course"] else "Panel veri ekonometrisi"
    c.saveState()  # character spacing is part of the graphics state; keep it local to the label
    caps = c.beginText(MARGIN, top - 26)
    caps.setFont("Body-B", 26)
    caps.setFillColor(MID)
    caps.setCharSpace(6)
    caps.textOut(label.replace("i", "İ").replace("ı", "I").upper())  # Turkish dotted capitals
    c.drawText(caps)
    c.restoreState()
    c.setFillColor(INK)
    c.setFont(HEADING, 104)
    c.drawString(MARGIN - 4, top - 160, "Yoksul ülkeler arayı kapatıyor mu?")
    c.setFont(BODY, 44)
    c.setFillColor(DARK)
    c.drawString(MARGIN, top - 232,
                 f"{S['data']['N']} ülkede büyüme ve yakınsama, 1973–2023: panel ekonometri ve makine öğrenmesi")
    names = "   ·   ".join(name for name, _ in COVER["authors"])
    if names:
        c.setFont("Body-B", 34)
        c.setFillColor(INK)
        c.drawString(MARGIN, top - 300, names)

    # QR code to the repository, right-aligned with the content
    size = 250
    qr = QrCodeWidget(REPO_URL, barLevel="M")
    x0, y0, x1, y1 = qr.getBounds()
    d = Drawing(size, size, transform=[size / (x1 - x0), 0, 0, size / (y1 - y0), 0, 0])
    qr.barFillColor = INK
    d.add(qr)
    qx, qy = W - MARGIN - size + 12, top - size + 12
    d.drawOn(c, qx, qy)
    c.setFont(BODY, 20)
    c.setFillColor(MID)
    c.drawCentredString(qx + size / 2, qy - 22, "Kod, veri ve sonuçlar")

    bottom = top - 340
    c.setStrokeColor(ACCENT)
    c.setLineWidth(6)
    c.line(MARGIN, bottom, W - MARGIN, bottom)
    return bottom


def key_results(c: Canvas, top: float) -> float:
    """Four headline numbers between the title band and the columns."""
    b = S["bivariate_slopes"]
    speed = S["convergence_speed"]
    perf = ML["within"]["performance"]
    folds = S["ml"]["outer_folds"]
    items = [
        (f"{round(speed['fe']['half_life'])} yıl", "Sabit etkilerle yarılanma süresi. Ülke etkisi yok sayılınca "
         f"{round(speed['pooled']['half_life'])} yıl."),
        (num(b["within"]), f"Ülke içi yakınsama eğimi. Havuzlanmış veride yalnızca {num(b['pooled'])}."),
        (f"+{num(10 * coef(FE, 'investment')['estimate'], 1)}", "puan yıllık büyüme: yatırım oranı 10 puan "
         "yüksekken, ülke içinde (FE)."),
        (f"{wins('within', 'random_forest')}/{folds}", "Random Forest'ın doğrusal modeli geçtiği test grubu. "
         f"Ülke içi R² {num(perf['fe_ols']['r2'], 3)} → {num(perf['random_forest']['r2'], 3)}."),
    ]
    height = 232
    y = top - 36 - height
    c.setFillColor(CARD)
    c.rect(MARGIN, y, W - 2 * MARGIN, height, stroke=0, fill=1)
    cell = (W - 2 * MARGIN) / len(items)
    for i, (big, small) in enumerate(items):
        x = MARGIN + i * cell + 50
        c.setFillColor(colors.HexColor(THEME["models"]["random_forest"]) if i == 3 else ACCENT)
        c.setFont(HEADING, 104)
        c.drawString(x, y + height - 124, big)
        para = Paragraph(small, ParagraphStyle("k", fontName=BODY, fontSize=24, leading=31, textColor=DARK))
        _, h = para.wrap(cell - 100, 200)
        para.drawOn(c, x, y + height - 150 - h)
        if i:
            c.setStrokeColor(RULE)
            c.setLineWidth(2)
            c.line(MARGIN + i * cell, y + 36, MARGIN + i * cell, y + height - 36)
    return y


def footer(c: Canvas) -> float:
    y = MARGIN + 300
    c.setStrokeColor(INK)
    c.setLineWidth(3)
    c.line(MARGIN, y, W - MARGIN, y)
    frame = Frame(MARGIN, MARGIN, W - 2 * MARGIN, y - MARGIN - 14, leftPadding=0, rightPadding=0, topPadding=8,
                  bottomPadding=0, showBoundary=0)
    half = (len(REFERENCES) + 1) // 2
    col = (W - 2 * MARGIN - GUTTER) / 2

    def refs(items):
        return [Paragraph(r, STYLE["reference"]) for r in items]

    t = Table([[[Paragraph("Kaynaklar", ParagraphStyle("rh", fontName="Body-B", fontSize=21, leading=26,
                                                       textColor=INK, spaceAfter=8))] + refs(REFERENCES[:half]),
                [Spacer(1, 34)] + refs(REFERENCES[half:])]],
              colWidths=[col + GUTTER / 2, col + GUTTER / 2])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
                           ("RIGHTPADDING", (0, 0), (-1, -1), GUTTER / 2), ("TOPPADDING", (0, 0), (-1, -1), 0)]))
    story = [t]
    frame.addFromList(story, c)
    if story:
        raise RuntimeError("Reference block does not fit on the poster")
    c.setFont(BODY, 17)
    c.setFillColor(MID)
    c.drawString(MARGIN, MARGIN - 40, "Veri: Penn World Table 11.0 (Ekim 2025) ve Penn World Table 5 (1991). "
                 "Tüm sayılar ve grafikler python src/run_all.py ile yeniden üretilir.")
    c.drawRightString(W - MARGIN, MARGIN - 40, REPO_LABEL)
    return y


def main() -> None:
    POSTER.parent.mkdir(parents=True, exist_ok=True)
    c = Canvas(str(POSTER), pagesize=A0)
    c.setTitle("Yoksul ülkeler arayı kapatıyor mu? Panel veriyle büyüme ve yakınsama, 1973–2023")
    c.setAuthor(", ".join(name for name, _ in COVER["authors"]))
    c.setSubject("Panel veri ekonometrisi ve makine öğrenmesi")
    c.setFillColor(WHITE)
    c.rect(0, 0, W, H, stroke=0, fill=1)

    top = key_results(c, header(c)) - 50
    bottom = footer(c) + 40
    for i, build in enumerate([column_one, column_two, column_three]):
        x = MARGIN + i * (COL_W + GUTTER)
        frame = Frame(x, bottom, COL_W, top - bottom, leftPadding=0, rightPadding=0, topPadding=0,
                      bottomPadding=0, showBoundary=0)
        story = build()
        frame.addFromList(story, c)
        if story:
            raise RuntimeError(f"Column {i + 1} overflows by {len(story)} element(s)")
        if i:
            c.setStrokeColor(RULE)
            c.setLineWidth(1.5)
            c.line(x - GUTTER / 2, bottom, x - GUTTER / 2, top)
    c.showPage()
    c.save()
    print("written:", POSTER.relative_to(ROOT))


if __name__ == "__main__":
    main()
