# Yoksul Ülkeler Arayı Kapatıyor mu? Panel Veriyle Büyüme ve Yakınsama, 1973–2023

![Python](https://img.shields.io/badge/python-3.10%2B-3A607B)
![Ekonometri](https://img.shields.io/badge/ekonometri-EKK%20%C2%B7%20FE%20%C2%B7%20RE-476D65)
![Makine öğrenmesi](https://img.shields.io/badge/makine%20%C3%B6%C4%9Frenmesi-RF%20%C2%B7%20XGBoost%20%C2%B7%20LightGBM-3A607B)
![Veri](https://img.shields.io/badge/veri-PWT%2011.0-6A655F)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-414A4B)](LICENSE)

129 ülkenin 1973–2023 verisiyle, başlangıç geliri ile sonraki beş yıllık büyüme arasındaki ilişkiyi inceleyen bir panel veri analizi.

**Random Forest, XGBoost ve LightGBM**, Penn World Table 11.0 panelinde doğrusal modellerle karşılaştırılır. Ülke bazında ayrılan test verisinde Random Forest, ülke içi büyüme sapmalarını tahmin ederken **0,214 R²** elde eder. Aynı değerlendirmede doğrusal modelin R² değeri **0,158**'dir. Skorlar gözlenmiş dönemlere ait geriye dönük performansı ölçer.

Ekonometrik analiz havuzlanmış en küçük kareler (EKK), sabit etkiler (FE) ve rassal etkiler (RE) modellerini kapsar. Penn World Table 5 (1960–1985) tarihsel karşılaştırma sağlar.

[Makine öğrenmesi sonuçları](#5-makine-öğrenmesi-ile-karşılaştırma) · [Makine öğrenmesi kodu](#makine-öğrenmesi-kodu) · [Kurulum ve çalıştırma](#8-kurulum-ve-çalıştırma)

```bash
git clone https://github.com/devbarans/panel-data-convergence.git && cd panel-data-convergence
python3 -m venv .venv && ./.venv/bin/python -m pip install -r requirements.txt
./.venv/bin/python src/run_all.py
```

Windows komutları ve isteğe bağlı adımlar [8. bölümde](#8-kurulum-ve-çalıştırma).

![Türkiye, Güney Kore ve Arjantin'de kişi başı gelir](docs/figures/01_turkey_korea.png)

*1973'te Türkiye'de kişi başı reel GSYH 8,2 bin dolar, Güney Kore'de 3,7 bin dolardı. 2023'te Güney Kore 52,4 bin dolara, Türkiye 34,5 bin dolara ulaştı. Seri, PWT 11.0'daki zincirlenmiş satın alma gücü paritesine dayalı `rgdpe / pop` ölçüsüdür (2021 doları).*

---

## Özet

| | |
|---|---|
| **Soru** | Başlangıç geliri düşük ülkeler daha hızlı büyüyor mu? Yatırım, nüfus artışı ve beşeri sermaye bu süreçte nasıl bir rol oynuyor? |
| **Veri** | PWT 11.0, 129 ülke × 10 beş yıllık dönem = 1.290 gözlem (dengeli panel) |
| **Yöntem** | Havuzlanmış EKK, sabit etkiler (FE), rassal etkiler (RE); ülke düzeyinde kümelenmiş standart hatalar |
| **Seçilen model** | Sabit etkiler. Ülke düzeyinde kümelenmiş Mundlak testi bu seçimi destekliyor. |
| **Yakınsama** | FE tahmininin ima ettiği yıllık hız %3,8, yarılanma süresi yaklaşık 18 yıl. Bu değerler dinamik panel yanlılığına duyarlı. |
| **Makine öğrenmesi** | Random Forest, XGBoost ve LightGBM. Ülke bazında beş dış ve dört iç doğrulama katı. |
| **Değişken önemi** | Üç ağaç modelinde de ülke içi görevde başlangıç geliri en yüksek permütasyon önemine sahip. |

Sabit etkiler modelinde, aynı ülke daha düşük başlangıç geliriyle girdiği dönemlerde diğer değişkenler sabitken daha hızlı büyüme eğilimi gösteriyor. Üç ağaç modelinin ülke içi kısmi bağımlılık eğimleri de negatif. Bu örüntü koşullu yakınsamayla uyumlu.

---

## İçindekiler

1. [Araştırma sorusu ve yaklaşım](#1-araştırma-sorusu-ve-yaklaşım)
2. [Veri](#2-veri)
3. [Model](#3-model)
4. [Bulgular](#4-bulgular)
5. [Makine öğrenmesi ile karşılaştırma](#5-makine-öğrenmesi-ile-karşılaştırma)
6. [Sınırlılıklar](#6-sınırlılıklar)
7. [Kod mimarisi](#7-kod-mimarisi)
8. [Kurulum ve çalıştırma](#8-kurulum-ve-çalıştırma)
9. [Kaynaklar](#9-kaynaklar)
10. [Lisans](#10-lisans)

---

## 1. Araştırma sorusu ve yaklaşım

Solow modeli, bir ülkenin kendi kararlı durum gelirinden ne kadar uzaktaysa o kadar hızlı büyüyeceğini öngörür. Buradan iki farklı hipotez çıkar:

- **Koşulsuz yakınsama:** Yoksul ülkeler, başka hiçbir şey kontrol edilmeden, zenginlerden daha hızlı büyür.
- **Koşullu yakınsama:** Yatırım oranı, nüfus artışı ve beşeri sermaye gibi kararlı durumu belirleyen değişkenler sabit tutulduğunda yoksul ülkeler daha hızlı büyür.

Klasik yatay kesit çalışmaları (Mankiw, Romer ve Weil, 1992) koşullu yakınsamayı destekler. Kurumlar, coğrafya ve kültür gibi gözlenmesi güç ülke özellikleri hem başlangıç geliriyle hem de denge geliriyle ilişkili olabilir. Islam (1995), zamanla değişmeyen ülke özelliklerini sabit etkilerle kontrol etmeyi önermiştir. Bu çalışma aynı yaklaşımı güncel veriye uygular.

---

## 2. Veri

| | Ana analiz | Karşılaştırma |
|---|---|---|
| Kaynak | Penn World Table 11.0 (Feenstra, Inklaar ve Timmer; Ekim 2025) | Penn World Table 5 (Summers ve Heston, 1991), R `plm` paketindeki `SumHes` |
| Ham dosya | `data/raw/pwt110.csv` | `data/raw/SumHes.csv` |
| Dönem | 1973–2023, 10 adet beş yıllık dönem | 1960–1985, 5 adet beş yıllık dönem |
| Yapı | N = 129, T = 10, 1.290 gözlem, dengeli | N = 125, T = 5, 625 gözlem, dengeli |

`pwt110.csv`, PWT 11.0'ın resmi Excel dosyasının "Data" sayfasından seçilen sütunlardan oluşur: `countrycode, country, year, rgdpna, rgdpe, pop, csh_i, hc`. Panele yalnızca 1973–2023 arasındaki **her yılda** bu değişkenleri eksiksiz olan ülkeler alınmıştır.

Bazı tasarım kararları:

- **Beş yıllık dönemler.** Yıllık büyüme oranları konjonktür dalgalanmalarını taşır. Beş yıllık ortalamalar bu gürültüyü azaltır ve modeli uzun dönem büyüme sorusuna odaklar. Dönemler çakışmaz.
- **GSYH serileri.** Büyüme analizinde ulusal hesap büyüme oranlarına dayalı `rgdpna` kullanılır. Açılış grafiğinde ülkelerin göreli gelir düzeylerini karşılaştırmak için zincirlenmiş satın alma gücü paritesine dayalı `rgdpe` kullanılır. [PWT 11.0 seri rehberi](https://www.rug.nl/ggdc/productivity/pwt/?lang=en)
- **Tarihsel karşılaştırma.** İki panelde büyüme ve nüfus artışı aynı beş yıllık dönüşümlerle hesaplanır. PWT 5 tasarruf oranını, PWT 11.0 yatırım payını kullanır. Örneklemler, dönemler ve bazı kontrol değişkenleri farklıdır.

| Değişken | Tanım | Ortalama | Std. sapma |
|---|---|---:|---:|
| `growth` | Kişi başı reel GSYH'nin (rgdpna / pop) dönem içi yıllık ortalama log büyümesi (%) | 1,64 | 3,37 |
| `ln_gdp0` | Dönem başında kişi başı reel GSYH'nin logu | 9,10 | 1,32 |
| `investment` | Yatırımın GSYH payı (csh_i), dönemin beş yılının ortalaması (%); PWT 5'te tasarruf oranı | 21,54 | 9,69 |
| `pop_growth` | Nüfusun yıllık ortalama log artışı (%) | 1,81 | 1,40 |
| `ln_hc0` | Dönem başında beşeri sermaye endeksinin (hc) logu | 0,71 | 0,34 |
| `landlocked` | Denize kıyısı olmayan ülke (0/1, zamanla sabit) | | |

*Tanımlayıcı istatistikler PWT 11.0 paneline aittir.*

---

## 3. Model

```math
g_{it} = \alpha + \beta_1 \ln y_{i,t-1} + \beta_2\, s_{it} + \beta_3\, n_{it} + \beta_4 \ln h_{i,t-1} + \gamma\, L_i + \delta_t + \mu_i + \varepsilon_{it}
```

Burada `g` büyüme (`growth`), `ln y` başlangıç geliri (`ln_gdp0`), `s` yatırım oranı (`investment`), `n` nüfus artışı (`pop_growth`), `ln h` başlangıçtaki beşeri sermaye (`ln_hc0`), `L` denize kıyısızlık göstergesidir (`landlocked`). `δ_t` tüm ülkeleri aynı anda etkileyen dönem şoklarını (petrol krizleri, 2008 krizi, pandemi), `μ_i` ise zamanla değişmeyen ülke etkisini temsil eder. Üç tahmin edicinin farkı `μ_i`'ye nasıl davrandıklarındadır:

| Tahmin edici | `μ_i` varsayımı | Kullandığı varyasyon |
|---|---|---|
| Havuzlanmış EKK | Yok sayılır | Ülkeler arası ve ülke içi, birlikte |
| Sabit etkiler (FE) | Açıklayıcı değişkenlerle ilişkili olabilir | Yalnızca ülke içi (zaman içindeki değişim) |
| Rassal etkiler (RE) | Açıklayıcı değişkenlerle ilişkisiz | İkisinin ağırlıklı bileşimi (θ = 0,38) |

`landlocked` zamanla sabit olduğu için FE altında ülke etkisinin içinde kaybolur. Değişken, FE ile RE arasındaki bu yapısal farkı göstermek için modelde tutulmuştur.

**Yakınsama hızı.** Büyüme beş yıllık log fark olarak tanımlandığı için `β₁` doğrudan bir hız değildir. Yıllık yakınsama hızı `λ` ve yarılanma süresi şu ilişkiden elde edilir:

```math
\beta_1 = -\frac{100}{5}\left(1 - e^{-5\lambda}\right) \quad\Rightarrow\quad \lambda = -\frac{1}{5}\ln\!\left(1 + \frac{5\beta_1}{100}\right), \qquad t_{1/2} = \frac{\ln 2}{\lambda}
```

**Testler.**

- Model seçimi: F (havuzlanabilirlik), Breusch–Pagan LM, Hausman, Mundlak
- Varsayımlar: Wooldridge (seri korelasyon), değiştirilmiş Wald (değişen varyans), Pesaran CD (yatay kesit bağımlılığı)
- Ek analizler: dönem bazında yatay kesit yakınsama eğimleri, panel uzunluğunun FE katsayısına etkisi, Türkiye için gerçekleşen büyüme ile model uyumu
- Makine öğrenmesi: Random Forest, XGBoost ve LightGBM; ülkeye göre gruplanmış iç içe çapraz doğrulama, permütasyon önemi ve kısmi bağımlılık (5. bölüm)

---

## 4. Bulgular

### 4.1. Havuzlanmış ilişki yakınsamayı gizliyor

![Havuzlanmış veri ve ülke içi sapmalar](docs/figures/03_pooled_vs_within.png)

Analizin tamamını özetleyen grafik budur. Tüm gözlemler bir arada kullanıldığında büyümenin başlangıç gelirine eğimi yalnızca **−0,15**'tir. Her ülkenin kendi ortalamasından sapmalar alındığında, yani ülkeye özgü sabit farklar ayıklandığında, eğim **−1,50**'ye çıkar. İlişki on kat güçlenir. Yalnızca ülke ortalamaları kullanıldığında (ülkeler arası eğim) ise eğim −0,04 ile neredeyse sıfırdır.

Bir ülke zenginleştikçe yavaşlar. Ancak zengin ülkeler, yoksul ülkelerden sistematik olarak daha yavaş büyümez. Bu iki ifadeyi birbirinden ayırabilmek için panel veriye ihtiyaç vardır.

### 4.2. Tahmin sonuçları

| | Havuzlanmış EKK | Sabit Etkiler | Rassal Etkiler |
|---|---:|---:|---:|
| ln(Başlangıç GSYH) | −0,875*** | **−3,480**\*\*\* | −1,239*** |
| | (0,303) | (0,534) | (0,312) |
| Yatırım oranı | 0,065*** | **0,082**\*\*\* | 0,073*** |
| | (0,018) | (0,023) | (0,018) |
| Nüfus artışı | −0,350** | 0,005 | −0,187 |
| | (0,164) | (0,297) | (0,222) |
| ln(Beşeri sermaye) | 2,167* | −0,289 | 3,280** |
| | (1,160) | (1,739) | (1,328) |
| Denize kıyısız | −0,110 | | −0,319 |
| | (0,368) | | (0,385) |
| Dönem etkileri | Var | Var | Var |
| R² (ülke içi) | 0,138 | 0,207 | 0,155 |
| Gözlem / ülke | 1.290 / 129 | 1.290 / 129 | 1.290 / 129 |

*Parantez içindekiler ülke düzeyinde kümelenmiş standart hatalardır. \*\*\* p < 0,01; \*\* p < 0,05; \* p < 0,1.*

![Katsayılar ve güven aralıkları](docs/figures/05_coefficients.png)

Tabloda öne çıkanlar:

- **Başlangıç geliri.** FE katsayısının mutlak değeri havuzlanmış EKK katsayısının yaklaşık dört katıdır. Karşılaştırma, tahminin zamanla sabit ülke farklarının nasıl ele alındığına duyarlı olduğunu gösterir.
- **Yatırım.** Katsayı üç modelde de pozitif ve anlamlı. FE tahmininde bir ülkenin yatırım oranı 10 yüzde puan yüksekken yıllık büyümesi, diğer değişkenler sabitken yaklaşık **0,8 yüzde puan** daha yüksek.
- **Nüfus artışı ve beşeri sermaye.** FE modelinde her iki katsayı da istatistiksel olarak sıfırdan ayırt edilemiyor. Ülke içi tahminlerde belirsizlik havuzlanmış modele göre daha yüksek.

### 4.3. Model seçimi

| Test | H₀ | İstatistik | p | Karar |
|---|---|---:|---:|---|
| F (havuzlanabilirlik) | Denize kıyısızlık koşulunda ek ülke etkisi yok | F(127, 1148) = 3,45 | < 0,001 | Klasik test H₀'ı reddeder |
| Breusch–Pagan LM | Ülke etkisinin varyansı sıfır | χ²(1) = 91,5 | < 0,001 | RE, havuzlanmış EKK'ya tercih edilir |
| Hausman | Ülke etkisi açıklayıcılarla ilişkisiz | χ²(4) = 104,8 | < 0,001 | FE |
| Mundlak (kümelenmiş) | Ülke ortalamalarının katsayıları sıfır | χ²(4) = 34,1 | < 0,001 | FE |

F, Breusch–Pagan ve Hausman testleri klasik varsayımlara dayanır. Seri korelasyon ve değişen varyans bulguları nedeniyle yorumda ülke düzeyinde kümelenmiş Mundlak testine ağırlık verilir. Bu test, ülke etkileri ile açıklayıcı değişkenler arasındaki ilişkiye işaret eder.

### 4.4. Varsayım testleri

| Test | H₀ | İstatistik | p | Sonuç |
|---|---|---:|---:|---|
| Wooldridge | Seri korelasyon yok | F(1, 128) = 36,8 | < 0,001 | Seri korelasyon var |
| Değiştirilmiş Wald | Varyans tüm ülkelerde eşit | χ²(129) = 9.877,9 | < 0,001 | Değişen varyans var |
| Pesaran CD | Yatay kesit bağımlılığı yok | CD = 1,35 | 0,176 | Reddedilemez (ortalama korelasyon 0,005) |

Katsayı tabloları ülke düzeyinde kümelenmiş standart hatalar kullanır. FE modelinde başlangıç gelirinin standart hatası 0,285'ten 0,534'e, nüfus artışınınki 0,101'den 0,297'ye çıkar. Uygulanan Pesaran CD testinde sıfır hipotezi reddedilemedi (p = 0,176).

### 4.5. Yakınsama hızı

| Model | β₁ | Yıllık hız (λ) | Yarılanma süresi |
|---|---:|---:|---:|
| Havuzlanmış EKK | −0,875 | %0,89 | 78 yıl |
| Rassal Etkiler | −1,239 | %1,28 | 54 yıl |
| **Sabit Etkiler** | **−3,480** | **%3,82** | **18 yıl** |

Yarılanma süreleri, her modelin tahmin ettiği başlangıç geliri katsayısı ve doğrusal yakınsama denklemi üzerinden hesaplanır.

### 4.6. Eski veri, yeni veri: koşulsuz yakınsama tartışması

![Dönem bazında koşulsuz yakınsama eğimi](docs/figures/04_convergence.png)

Her beş yıllık dönem için ayrı bir yatay kesit regresyonu kurulmuş ve büyümenin başlangıç gelirine eğimi çizilmiştir. Pozitif eğim zenginlerin daha hızlı büyüdüğünü (ıraksama), negatif eğim yoksulların arayı kapattığını gösterir.

- **PWT 5 (1960–85):** Eğim her dönemde pozitiftir. 1990'ların literatürünün "koşulsuz yakınsama yok" sonucu bu veriden gelir.
- **PWT 11 (1973–2023).** Eğim 10 dönemin 8'inde negatiftir ve 2008–13'te −0,99 ile en düşük değerini alır. 2018–23'te yeniden pozitiftir (+0,19).

Bu tablo Kremer, Willis ve You'nun (2022) 2000'lerden itibaren koşulsuz yakınsamaya doğru bir eğilim bulunduğu tespitiyle uyumludur. Bununla birlikte yatay kesit eğimleri küçük ve oynaktır. Acemoglu ve Molina'nın (2022) vurguladığı gibi, ülke etkileri modele alındığında ortaya çıkan koşullu yakınsama çok daha güçlü ve kararlıdır.

İki veri setindeki ortak değişkenlerin karşılaştırması.

| | Havuzlanmış EKK, PWT 5 | Havuzlanmış EKK, PWT 11 | Sabit Etkiler, PWT 5 | Sabit Etkiler, PWT 11 |
|---|---:|---:|---:|---:|
| ln(Başlangıç GSYH) | −0,658*** | −0,875*** | −6,827*** | −3,480*** |
| Yatırım / tasarruf | 0,140*** | 0,065*** | 0,155*** | 0,082*** |
| Nüfus artışı | −0,483*** | −0,350** | −0,677*** | 0,005 |
| N × T | 125 × 5 | 129 × 10 | 125 × 5 | 129 × 10 |
| Hausman | | | χ²(3) = 91,6 | χ²(4) = 104,8 |

Başlangıç geliri katsayısı her iki panelde de negatiftir. FE katsayısının büyüklüğü değişir. Dönem kapsamı, ülke grubu, değişken tanımları ve panel uzunluğu birlikte farklılaştığı için bu karşılaştırma tek bir etkenin katkısını ölçmez.

### 4.7. Panel uzunluğu ve Nickell yanlılığı

![Panel uzunluğuna göre FE katsayısı](docs/figures/06_panel_length.png)

Başlangıç geliri, gelir düzeyi cinsinden yazıldığında gecikmeli bağımlı değişkendir. Nickell (1981), bu yapıdaki FE tahminlerinin yaklaşık 1/T mertebesinde yanlı olduğunu ve yakınsamayı olduğundan hızlı gösterdiğini kanıtlamıştır. Etkiyi görmek için aynı 129 ülkeyle panel 1973'ten başlatılıp her adımda bir dönem uzatılmıştır. T = 4'te −5,99 olan katsayı, T = 10'da −3,48'e iner.

Bu örüntü Nickell yanlılığıyla uyumludur. Panel uzadıkça kapsanan yıllar da değişir. Sabit etkiler modelinin ima ettiği 18 yıllık yarılanma süresi, dinamik panel yanlılığına duyarlı bir tahmindir.

### 4.8. Türkiye

![Türkiye: gerçekleşen büyüme ve model uyumu](docs/figures/07_turkey.png)

Türkiye'nin 1973–2023 ortalama yıllık kişi başı büyümesi **%2,85**, örneklem ortalaması **%1,64**'tür. Tahmin edilen ülke sabit etkisine göre Türkiye 129 ülke arasında 49. sıradadır.

Gerçekleşen büyüme, FE modelinin örneklem içi uyum değerinin 1978–83'te 2,0 ve 1998–2003'te 1,7 yüzde puan altında kalır. 2018–23'te gerçekleşen %4,1'lik büyüme, modelin %1,3'lük uyum değerinin **2,8 yüzde puan** üzerindedir.

---

## 5. Makine öğrenmesi ile karşılaştırma

### 5.1. Random Forest, XGBoost ve LightGBM

Doğrusal büyüme modeli başlangıç geliri için sabit bir eğim varsayar. Ağaç modelleri, eşikleri ve değişken etkileşimlerini modelleyebilir. Karşılaştırma iki soruyu ele alır.

1. Doğrusallık varsayımı kaldırıldığında büyüme daha iyi tahmin edilebiliyor mu?
2. Ağaç modellerinde başlangıç geliri ile ülke içi büyüme tahmini arasındaki ilişki aşağı yönlü mü?

| Algoritma | Bu çalışmadaki uygulama | Kaynak |
|---|---|---|
| **Random Forest** | Rastgele örneklemler üzerinde büyütülen 500 ağacın tahminleri ortalanır. Bölünmelerde rastgele değişken alt kümeleri denenir. | Breiman (2001) |
| **XGBoost** | Gradyan artırma. Ağaçlar sırayla eklenir ve her yeni ağaç kaybı azaltmaya çalışır. Ağaç derinliği ve yaprak ağırlığı aramada sınırlandırılır. | Chen ve Guestrin (2016), Friedman (2001) |
| **LightGBM** | Histogram tabanlı gradyan artırma. Ağaç, kaybı en çok azaltacak yapraktan büyür. Aramada yaprak sayısı ve yaprak başına en az gözlem ayarlanır. | Ke vd. (2017) |

### 5.2. Doğrulama ve karşılaştırma modelleri

- **Dış doğrulama.** 129 ülke beş gruba ayrılır. Her turda 25–26 ülke test için ayrılır ve bütün dönemleri aynı katta tutulur.
- **İç doğrulama.** Hiperparametreler, yalnızca eğitim ülkelerinin yer aldığı dört gruplu iç doğrulamada RMSE'ye göre seçilir (Varma ve Simon, 2006). Modeller aynı dış test katlarında karşılaştırılır.
- Bölmeler, ağaç modellerinin rastgeleliği ve permütasyonlar için `SEED = 42` kullanılır.

| Görev | Hedef ve girdiler | Doğrusal karşılaştırma |
|---|---|---|
| Düzey | Büyüme; başlangıç geliri, yatırım, nüfus artışı, beşeri sermaye, denize kıyısızlık, dönem | Havuzlanmış EKK (dönem kuklalarıyla) |
| Ülke içi | Büyüme ve zamanla değişen girdiler, ülkenin tüm dönemlerinden hesaplanan ortalamaya göre merkezlenir. Dönem ayrıca girdi olarak kullanılır. | Ortalamadan arındırılmış verilere uygulanan EKK (dönem kuklalarıyla). Dengeli panelde FE eğimlerini verir. |

**Değerlendirme kapsamı.** Test ülkeleri model eğitimine ve hiperparametre seçimine girmez. Ülke içi görevin hedefi ve girdileri oluşturulurken test ülkelerinin de bütün gözlenmiş dönemleri kullanılır. Yatırım ve nüfus artışı, büyümenin ölçüldüğü döneme aittir. Bu nedenle sonuçlar **eğitimde kullanılmayan ülkelerin gözlenmiş dönemlerine ait geriye dönük tahminleri** ölçer.

#### Hiperparametre araması

| Algoritma | Izgara |
|---|---|
| Random Forest | 500 ağaç; `max_features` ∈ {0,33; 0,66; 1}; `min_samples_leaf` ∈ {1; 5; 10} |
| XGBoost | `n_estimators` ∈ {200; 500}; `learning_rate` ∈ {0,03; 0,1}; `max_depth` ∈ {2; 4}; `min_child_weight` ∈ {1; 5} |
| LightGBM | `n_estimators` ∈ {200; 500}; `learning_rate` ∈ {0,03; 0,1}; `num_leaves` ∈ {7; 15}; `min_child_samples` ∈ {10; 30} |

XGBoost ve LightGBM'de satır ve değişken alt örnekleme oranı 0,8'dir. Kat bazında seçilen değerler `outputs/results.json`, tam örneklemde seçilenler `outputs/tables/ml_hyperparameters.csv` dosyasına yazılır.

### 5.3. Test ülkelerinde tahmin başarısı

| Model | Düzey: RMSE | Düzey: R² | Ülke içi: RMSE | Ülke içi: R² |
|---|---:|---:|---:|---:|
| Doğrusal (havuzlanmış EKK / ülke içi EKK) | 3,167 | 0,116 (0,045) | 2,715 | 0,158 (0,097) |
| **Random Forest** | **3,113** | **0,146** (0,049) | **2,625** | **0,214** (0,071) |
| XGBoost | 3,202 | 0,097 (0,049) | 2,672 | 0,185 (0,077) |
| LightGBM | 3,134 | 0,135 (0,043) | 2,645 | 0,202 (0,093) |

*RMSE ve R² birleştirilen test tahminlerinden hesaplanır. RMSE yüzde puan cinsindendir. Parantezler ve grafikteki çubuklar, beş test katının R² standart sapmasını gösterir.*

- **Ülke içi görev.** Üç ağaç modeli de doğrusal karşılaştırmadan daha düşük RMSE elde eder. Random Forest, RMSE'yi yaklaşık %3,3 azaltır.
- **Düzey görevi.** Random Forest ve LightGBM, havuzlanmış EKK'den düşük RMSE elde eder. XGBoost bu görevde EKK'nin gerisinde kalır.
- **Kat bazında karşılaştırma.** Random Forest, beş test grubunun beşinde de iki görevde doğrusal modelden yüksek R² elde eder. LightGBM bunu düzeyde 3/5, ülke içinde 5/5 grupta; XGBoost düzeyde 2/5, ülke içinde 4/5 grupta başarır.
- Katlar arası standart sapma, performansın ülke gruplarına göre değişimini betimler. Model farkları 5.4. bölümde ayrıca incelenir.

![Düzey ve ülke içi görevlerinde birleşik R² ve katlar arası standart sapma](docs/figures/09_ml_performance.png)

![Test ülkelerinde RMSE (%95 küme bootstrap aralığı) ve MAE karşılaştırması](docs/figures/19_ml_rmse_mae.png)

Ortalama mutlak hata (MAE) açısından da ülke içi görevde Random Forest (`1,737`), XGBoost (`1,763`) ve LightGBM (`1,769`), doğrusal FE modelinin (`1,816`) altında kalır; ancak RMSE'deki %95 küme bootstrap aralıkları modeller arasında geniş ölçüde örtüşür.

#### Eğitim ve test başarısı

Her dış katta iç doğrulamayla seçilen model, kendi eğitim ülkelerinde (103–104 ülke) de tahmin edilir. Eğitim kümeleri katlar arasında çakıştığı için eğitim skorları birleştirilmez, beş katın ortalaması alınır.

| Model | Düzey R² (eğitim / test) | Düzey RMSE (eğitim / test) | Ülke içi R² (eğitim / test) | Ülke içi RMSE (eğitim / test) |
|---|---:|---:|---:|---:|
| Doğrusal (havuzlanmış EKK / ülke içi EKK) | 0,159 / 0,116 | 3,088 / 3,167 | 0,212 / 0,158 | 2,625 / 2,715 |
| **Random Forest** | 0,523 / **0,146** | 2,264 / **3,113** | 0,657 / **0,214** | 1,625 / **2,625** |
| XGBoost | 0,430 / 0,097 | 2,531 / 3,202 | 0,555 / 0,185 | 1,971 / 2,672 |
| LightGBM | 0,404 / 0,135 | 2,598 / 3,134 | 0,449 / 0,202 | 2,185 / 2,645 |

*Eğitim: beş dış katın eğitim ülkelerindeki skorların ortalaması. Test: yukarıdaki tablodaki birleştirilmiş test tahminleri. RMSE yüzde puan cinsindendir.*

- **Doğrusal model.** Eğitim ile test arasındaki fark küçüktür (ülke içi R² 0,212 → 0,158).
- **Ağaç modelleri.** Eğitim ülkelerine çok daha sıkı uyar. Ülke içi görevde eğitim R²'si 0,45–0,66, test R²'si 0,18–0,21'dir. Aradaki fark, eğitim verisindeki başarının bir kısmının yeni ülkelere taşınmadığını gösterir.
- **Testte sonuç.** Bu farka rağmen üç ağaç modeli de ülke içi görevde testte doğrusal modelin önündedir. Model karşılaştırmaları bu nedenle yalnızca test ülkelerinde yapılır.
- **Katlara göre değişim.** Random Forest'ın ülke içi eğitim R²'si katlara göre 0,39 ile 0,90 arasında değişir. Yaprak başına en az bir gözlemin (`min_samples_leaf = 1`) seçildiği iki katta ağaçlar eğitim verisine neredeyse tam uyar. Kat bazında değerler `outputs/results.json` içindeki `train_r2_folds` alanında yer alır.

### 5.4. İstatistiksel karşılaştırma

Model farklarının, test ülkelerinin seçiminden doğan şansla açıklanıp açıklanamayacağı `src/ml_inference.py` ile sınanır. Girdi, ülkeler dışarıda bırakılarak üretilen test tahminleridir (`outputs/tables/ml_predictions.csv`).

- **Güven aralıkları.** Ülke düzeyinde küme bootstrap: 129 ülke bütün dönemleriyle yeniden örneklenir (B = 2000). Aynı çekilişler bütün modellerde kullanıldığı için ΔR² aralıkları eşleştirilmiştir (Cameron, Gelbach ve Miller, 2008).
- **Eşleştirilmiş test.** Kümelenmiş Diebold–Mariano testi. Her ülke için doğrusal model ile ağaç modelinin hata kareleri farkının ortalaması alınır; H₀: ortalama fark sıfır, 129 ülke üzerinden iki yönlü t testi (Diebold ve Mariano, 1995).
- **Çoklu test.** Altı model–karşılaştırma çifti için Holm düzeltmesi (Holm, 1979).

![Ağaç modellerinin R² kazancı: bootstrap dağılımı, %95 aralık ve p değerleri](docs/figures/12_ml_inference.png)

| Görev | Model | ΔR² | %95 GA | p | Holm p | Kat |
|---|---|---:|---:|---:|---:|---:|
| Ülke içi | **Random Forest** | **+0,055** | [0,017; 0,092] | 0,010 | 0,057 | 5/5 |
| Ülke içi | XGBoost | +0,026 | [−0,033; 0,075] | 0,351 | 1,000 | 4/5 |
| Ülke içi | LightGBM | +0,043 | [0,001; 0,082] | 0,051 | 0,255 | 5/5 |
| Düzey | Random Forest | +0,030 | [−0,014; 0,079] | 0,205 | 0,820 | 5/5 |
| Düzey | XGBoost | −0,020 | [−0,086; 0,040] | 0,535 | 1,000 | 2/5 |
| Düzey | LightGBM | +0,018 | [−0,026; 0,066] | 0,435 | 1,000 | 3/5 |

*ΔR²: ağaç modeli − doğrusal model, test ülkelerinde. Kat: doğrusal modeli geçtiği test grubu sayısı.*

![Beş test grubunda doğrusal model ile ağaç modellerinin R² değerleri](docs/figures/13_ml_folds.png)

Random Forest için ülke içi R² farkı +0,055 ve %95 küme bootstrap aralığı [0,017, 0,092]. Kare hata farkı testinde ham p değeri 0,010, Holm düzeltilmiş p değeri 0,057. Random Forest beş test grubunun tamamında daha yüksek R² elde eder. Düzeltilmiş p değeri %5 anlamlılık eşiğinin üzerindedir.

### 5.5. Değişken önemi

![Permütasyon önemi](docs/figures/10_ml_importance.png)

Permütasyon önemi, bir değişkenin test katındaki değerleri karıştırıldığında RMSE'nin ne kadar değiştiğini ölçer. Raporlanan değer, her test katında 20 permütasyondan elde edilen sonuçların kat ortalamasıdır. Üç ağaç modelinde de ülke içi görevde en büyük artış, **başlangıç geliri** karıştırıldığında görülür (0,67–0,90 yüzde puan).

### 5.6. Başlangıç geliri ve kısmi bağımlılık

![Başlangıç gelirinin kısmi bağımlılık eğrileri](docs/figures/11_ml_partial_dependence.png)

Her görevde üç ağaç modeli tam örneklemde yeniden ayarlanır ve eğitilir. Başlangıç geliri 5. ve 95. yüzdelikler arasındaki ortak bir ızgarada değiştirilir. Diğer girdiler gözlenen değerlerinde tutulur. Her ızgara noktasında tüm gözlemlerin tahminleri ortalanır (`method="brute"`). Eğimin özeti, elde edilen kısmi bağımlılık eğrisine uydurulan doğrudan gelir.

| Model | Düzey eğimi | Ülke içi eğim |
|---|---:|---:|
| Doğrusal model (β₁) | −0,87 | −3,48 |
| **Random Forest** | −0,33 | −3,64 |
| **XGBoost** | −0,56 | −5,05 |
| **LightGBM** | −0,55 | −4,81 |

Üç ağaç eğrisi de ülke içi görevde daha belirgin biçimde aşağı yönlü. Bu örüntü koşullu yakınsamayla uyumlu. Eğimler, ağaç modellerinin örneklemdeki ortalama tahmin tepkisini betimler. Yakınsama hızı ve yarılanma süresi 4.5. bölümde doğrusal ekonometrik modeller için raporlanır.

### 5.7. Büyüme dilimlerine göre tahmin hatası

![Üç modelin büyüme dilimlerine göre ortalama ve mutlak hatası](docs/figures/17_ml_errors_by_growth.png)

Ülke içi görevdeki 1.290 test gözlemi, gerçekleşen büyüme sapmasına göre beş eşit gruba ayrılır. Ortalama hata, tahmin eksi gerçekleşendir. Üç model de en düşük dilimde gerçekleşenin yaklaşık 3 yüzde puan üstünde, en yüksek dilimde yaklaşık 2,7 yüzde puan altında tahmin verir. Ortalama mutlak hata uç dilimlerde daha yüksektir.

![Türkiye üzerinde doğrusal ve ağaç modellerinin dönem bazlı tahmin karşılaştırması](docs/figures/20_ml_turkey_comparison.png)

Türkiye örneğinde üç ağaç modeli de 2003–08 sıçramasını yakalarken 1978–83, 1998–03 ve 2018–23 gibi şok dönemlerinde doğrusal EKK ile benzer biçimde ortalamaya yakın tahminler üretir.

### 5.8. Yatırım oranı ve iki değişkenli ortak etki

![Yatırım oranının kısmi bağımlılık eğrileri](docs/figures/18_ml_investment_pdp.png)

Yatırım oranının kısmi bağımlılık eğrileri de doğrusal modelle aynı yönde pozitif bir eğim gösterir (düzey görevinde ağaç modelleri 0,04–0,06, havuzlanmış EKK 0,07; ülke içi görevde ağaç modelleri 0,07–0,10, FE 0,08).

![Başlangıç geliri ve yatırım oranının ülke içi görevde iki boyutlu kısmi bağımlılık yüzeyi](docs/figures/21_ml_interaction_2d.png)

İki boyutlu kısmi bağımlılık yüzeyi, ülke içi görevde başlangıç geliri ile yatırım oranının ortak etkisini özetler. Üç ağaç modeli de düşük başlangıç geliri ile yüksek yatırımın birleştiği bölgede daha güçlü pozitif büyüme sapması, yüksek başlangıç geliri ile düşük yatırımın birleştiği bölgede ise daha belirgin yavaşlama öngörür.

---

## 6. Sınırlılıklar

- **Dinamik panel yanlılığı.** FE tahmini, on dönemli dinamik panelde Nickell yanlılığına duyarlıdır. Fark GMM veya sistem GMM, geçerli araç varsayımları altında ek bir sağlamlık analizi sağlayabilir.
- **İçsellik.** Yatırım büyümeyi etkilediği gibi büyümeden de etkilenir. Katsayılar nedensel etki değil, koşullu ilişki olarak yorumlanmalıdır.
- **Örneklem seçimi.** Dengeli panel için yalnızca 1973'ten bu yana kesintisiz verisi olan ülkeler alınmıştır. Bu ülkeler ortalamada daha istikrarlı olabilir. Dengesiz bir panel sonuçları değiştirebilir.
- **Ölçüm hatası ve veri revizyonları.** Başlangıç gelirindeki ölçüm hatası hem açıklayıcı değişkene hem de büyüme hesabına girer ve yakınsamayı olduğundan güçlü gösterebilir. PWT sürümleri arasındaki revizyonlar da tahminleri etkiler.
- **Makine öğrenmesi değerlendirmesi.** Katlar gözlenmiş takvim dönemlerini paylaşır. Gelecek dönem performansını ölçmek için zaman bazında ayrılmış bir test ve tahmin anında bilinen girdiler gerekir. İlişkili girdiler, kısmi bağımlılık ızgarasında veride seyrek görülen bileşimler oluşturabilir.

---

## 7. Kod mimarisi

`src/` veri hazırlama, model eğitimi, istatistiksel testler ve grafik üretimi için Python kodunu içerir. Ana akış yazılı raporu da üretir. Poster ve düzenlenebilir PowerPoint sunumu, analiz çıktılarını kullanan ayrı komutlarla hazırlanır.

### Depo yapısı

```
panel-data-convergence/
├── config/
│   ├── authors.example.json   kapak bilgileri için örnek
│   └── visual_theme.json      rapor, sunum ve grafiklerin ortak renk paleti
├── data/raw/                  PWT 11.0 ve PWT 5 ham verisi
├── docs/figures/              README grafikleri
├── slides/build_slides.js     PowerPoint üretimi (PptxGenJS)
└── src/
    ├── paths.py               ortak dosya yolları
    ├── prepare_data.py        beş yıllık dengeli paneller
    ├── models.py              ekonometri: EKK, FE, RE ve testler
    ├── ml_models.py           makine öğrenmesi: Random Forest, XGBoost, LightGBM
    ├── ml_inference.py        makine öğrenmesi: bootstrap, Diebold–Mariano, Holm
    ├── figures.py             tüm grafikler (makine öğrenmesi: ml_* fonksiyonları)
    ├── build_report.py        PDF rapor
    ├── build_poster.py        A0 poster
    ├── authors.py             kapak bilgilerini okur
    └── run_all.py             uçtan uca akış
```

### Makine öğrenmesi kodu

Makine öğrenmesi kodu iki dosyada toplanır. Model tanımları ve hiperparametre ızgaraları `ml_models.py` içindeki `MODELS` sözlüğünde tanımlanır; `figures.py` de modelleri buradan alır.

| Adım | Konum | Ne yapar |
|---|---|---|
| Model ve ızgara tanımları | [`src/ml_models.py`](src/ml_models.py#L50-L78) `SEED`, `TASKS`, `MODELS`, `LINEAR` | Tohum ve kat sayıları, iki görevin girdileri, üç algoritmanın sabit ayarları ve arama ızgaraları |
| Görev verisi | [`task_data`](src/ml_models.py#L88) | Düzey görevi için dönüştürülmemiş girdiler, ülke içi görev için ülke ortalamasından arındırma |
| Ülke bazlı katlar | [`country_folds`](src/ml_models.py#L98) | 129 ülkeyi `SEED = 42` ile beş dış kata dağıtır |
| Doğrusal karşılaştırma | [`LinearBenchmark`](src/ml_models.py#L109) | Dönem kuklalı EKK; dengeli panelde, ortalamadan arındırılmış veride FE eğimlerini verir |
| Hiperparametre araması | [`tuned`](src/ml_models.py#L128) | `GridSearchCV` + `GroupKFold(4)`, RMSE'ye göre seçim |
| İç içe çapraz doğrulama | [`cross_validate`](src/ml_models.py#L145) | Dış katlarda test tahminleri, kat R² değerleri, eğitim skorları ve permütasyon önemi |
| Kısmi bağımlılık | [`curves`](src/ml_models.py#L197), [`full_sample`](src/ml_models.py#L206) | Tam örneklemde yeniden ayarlama, kısmi bağımlılık eğrisi ve eğim özeti |
| İstatistiksel karşılaştırma | [`compare`](src/ml_inference.py#L55), [`holm`](src/ml_inference.py#L71) (`src/ml_inference.py`) | Küme bootstrap ΔR², kümelenmiş Diebold–Mariano, Holm düzeltmesi |
| Makine öğrenmesi grafikleri | [`src/figures.py`](src/figures.py#L292) `ml_*` fonksiyonları | 9–21 numaralı grafikler; iki boyutlu kısmi bağımlılık yüzeyi [`ml_interaction_2d`](src/figures.py#L657) içinde |

Tam akış bir kez çalıştıktan sonra makine öğrenmesi adımları ve rapor tek başına yeniden üretilebilir:

```bash
./.venv/bin/python src/ml_models.py
./.venv/bin/python src/ml_inference.py
./.venv/bin/python src/figures.py
./.venv/bin/python src/build_report.py
```

### Akış

```
data/raw/*.csv
      │
      ▼
prepare_data.py ──► data/processed/panel_pwt11.csv, panel_pwt5.csv
      │
      ▼
models.py ───────► outputs/tables/*.csv
      │            outputs/results.json
      ▼
ml_models.py ────► outputs/tables/ml_*.csv (test tahminleri dahil)
      │            results.json'a "ml" bölümü eklenir
      ▼
ml_inference.py ─► outputs/tables/ml_inference.csv, ml_bootstrap.csv
      │            results.json'a "ml_inference" bölümü eklenir
      │
      ├──► figures.py ──────────────► outputs/figures/*.png
      ├──► build_report.py ─────────► report/panel_data_report.pdf
      ├──► build_poster.py ─────────► poster/panel_data_poster.pdf (isteğe bağlı)
      └──► slides/build_slides.js ──► slides/panel_data_slides.pptx (isteğe bağlı)
```

`models.py` ekonometrik tahmin ve test sonuçlarını `outputs/results.json` dosyasına yazar. `ml_models.py` makine öğrenmesi sonuçlarını aynı dosyaya ekler. Grafikler sonuç dosyasıyla birlikte gerektiğinde ham veriyi, hazırlanmış panelleri veya CSV tablolarını okur. Rapor ve PowerPoint bu sonuçları ve grafikleri kullanır. README'deki özet tablolar ve `docs/figures/` kopyaları, sonuçlar değiştiğinde yeni çıktılarla eşleştirilir.

### Dosyalar

| Dosya | Görevi |
|---|---|
| `src/paths.py` | Tüm adımların ortak kullandığı dosya yolları. Proje kökü buradan çözülür, betikler hangi dizinden çalıştırılırsa çalıştırılsın doğru dosyayı bulur. |
| `src/prepare_data.py` | Ham yıllık veriyi beş yıllık dengeli panellere dönüştürür. Büyüme ve nüfus artışını yıllıklandırılmış log farkla, yatırım ve tasarruf oranlarını dönem ortalamasıyla hesaplar. PWT 11.0'a denize kıyısızlık göstergesini ekler. |
| `src/models.py` | Analizin çekirdeği. Üç modeli `linearmodels` ile tahmin eder. F, Breusch–Pagan LM, Hausman, Mundlak, Wooldridge, değiştirilmiş Wald ve Pesaran CD testlerini açık formülleriyle uygular. Yakınsama hızını, dönem bazında yatay kesit eğimlerini, panel uzunluğu analizini ve Türkiye ayrıştırmasını hesaplar. |
| `src/ml_models.py` | Random Forest, XGBoost ve LightGBM modellerini eğitir. İç içe doğrulama, doğrusal karşılaştırmalar, permütasyon önemi ve kısmi bağımlılık hesapları burada yapılır. |
| `src/ml_inference.py` | Test tahminleri üzerinde ülke düzeyinde küme bootstrap güven aralıklarını, kümelenmiş Diebold–Mariano testini ve Holm düzeltmesini hesaplar. Bootstrap dağılımını `outputs/tables/ml_bootstrap.csv` dosyasına yazar; `figures.py` bu dosyadan 12 ve 13 numaralı grafikleri çizer. |
| `src/figures.py` | Rapor, sunum ve poster grafiklerini çizer. Random Forest, XGBoost ve LightGBM için ayrı test tahmini grafikleri, Türkiye karşılaştırması ve 2B kısmi bağımlılık yüzeyi burada üretilir. |
| `src/build_report.py` | Analiz sonuçlarını ve grafikleri kullanarak yazılı raporu `reportlab` ile PDF olarak üretir. |
| `src/build_poster.py` | A0 boyutunda (84,1 × 118,9 cm) akademik posteri `reportlab` ile PDF olarak üretir. Sayılar sonuç dosyasından, grafikler `outputs/figures/` klasöründen gelir; bir sütun taşarsa üretim hata verir. |
| `src/authors.py` | Kapaktaki ad, öğrenci numarası ve ders bilgisini depoya girmeyen yerel bir ayar dosyasından okur. |
| `src/run_all.py` | Analiz adımlarını ve rapor üretimini sırayla çalıştırır, bir adım hata verirse durur. |
| `slides/build_slides.js` | Sonuç dosyasından, panelden ve grafiklerden PptxGenJS ile düzenlenebilir PowerPoint sunumu üretir. |
| `package.json`, `package-lock.json` | PowerPoint üretim komutunu ve bu adıma ait Node.js bağımlılıklarını tanımlar. |
| `config/authors.example.json` | Kapak bilgileri için örnek dosya. |
| `docs/figures/` | Bu README'de gösterilen grafiklerin kopyaları. Asıl grafikler her çalıştırmada `outputs/figures/` altında yeniden üretilir. |

Testlerin bir kısmı (F, Breusch–Pagan, Wooldridge, değiştirilmiş Wald, Pesaran CD) hazır bir kütüphane çağrısı yerine doğrudan formülleriyle yazılmıştır. Böylece her testin hangi hipotezi, hangi artıklar üzerinden sınadığı kodda açıkça okunabilir.

### Üretilen dosyalar

Aşağıdakiler kod çalıştırıldığında oluşur ve depoya eklenmez:

- `data/processed/`: beş yıllık paneller
- `outputs/tables/`: katsayı, model uyumu, tanımlayıcı istatistik, ülke sabit etkileri ve Türkiye tabloları; makine öğrenmesi için eğitim ve test performansı (`ml_performance.csv`), değişken önemi (`ml_importance.csv`), kısmi bağımlılık (`ml_partial_dependence.csv`), seçilen hiperparametreler (`ml_hyperparameters.csv`), test tahminleri (`ml_predictions.csv`), istatistiksel karşılaştırma (`ml_inference.csv`) ve bootstrap dağılımı (`ml_bootstrap.csv`) (CSV)
- `outputs/figures/`: grafikler (PNG)
- `outputs/results.json`: ekonometrik sonuçlar, test skorları, kat bazında seçilen hiperparametreler ve kısmi bağımlılık eğimleri
- `report/panel_data_report.pdf`: yazılı rapor
- `poster/panel_data_poster.pdf`: isteğe bağlı A0 poster
- `slides/panel_data_slides.pptx`: isteğe bağlı sunum

---

## 8. Kurulum ve çalıştırma

Git ve Python 3.10 veya üstü gerekir. Sonuçlar Python 3.13, scikit-learn 1.9.1, XGBoost 3.4.1 ve LightGBM 4.7.0 ile doğrulandı. Ham CSV dosyaları `data/raw/` içinde hazır gelir.

### 1. Depoyu indirin

Terminal veya PowerShell'de şu komutları çalıştırın. Depo zaten bilgisayarınızdaysa mevcut proje klasörünü açıp kuruluma geçin.

```bash
git clone https://github.com/devbarans/panel-data-convergence.git
cd panel-data-convergence
```

Sonraki komutları `requirements.txt` dosyasının bulunduğu bu klasörde çalıştırın.

### 2. Python ortamını kurun

**macOS ve Linux**

```bash
python3 -m venv .venv
./.venv/bin/python -m pip install -r requirements.txt
```

**Windows PowerShell**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

macOS'ta XGBoost veya LightGBM yüklenirken OpenMP hatası alınırsa Homebrew ile `brew install libomp` çalıştırın.

### 3. Analizi çalıştırın

**macOS ve Linux**

```bash
./.venv/bin/python src/run_all.py
```

**Windows PowerShell**

```powershell
.\.venv\Scripts\python.exe src/run_all.py
```

İşlem bittiğinde terminalde `Done. Outputs:` satırı görünür. Beş yıllık paneller `data/processed/`, sonuç tabloları `outputs/tables/`, grafikler `outputs/figures/` altında oluşur. Birleşik sayısal sonuçlar `outputs/results.json`, yazılı rapor `report/panel_data_report.pdf` dosyasındadır. Çalışma süresi donanıma ve hiperparametre aramasına bağlıdır.

### Yeniden üretilebilirlik

Katlar, ağaç modelleri, permütasyonlar ve bootstrap çekilişleri sabit tohumla (`SEED = 42`) çalışır. Üç ağaç modeli de tek iş parçacığıyla (`n_jobs=1`), LightGBM ayrıca `deterministic=True` ile eğitilir; paralellik yalnızca hiperparametre araması ve permütasyon önemi düzeyindedir. README'deki sonuçlar macOS (Apple Silicon, arm64) üzerinde üretilmiştir. Aynı platformda, depodan yeni klonlanan bir kopya yukarıdaki paket sürümleriyle bütün tabloları, `results.json` dosyasını ve grafikleri bayt düzeyinde aynı üretir.

Google Colab gibi x86-64 Linux ortamlarında çalıştırma da denenmiştir:

- Ekonometrik katsayılar, testler ve bu sonuçlara ait grafikler aynıdır; dosyalar yalnızca kayan nokta hesabının son basamaklarında ayrışır.
- Random Forest ve LightGBM skorları aynıdır.
- XGBoost'un histogram tabanlı ağaç kurulumu işlemci mimarisine duyarlıdır. Sürüm ve tohum aynı olsa da skorları üçüncü basamakta değişebilir (Colab'de ülke içi R² 0,192, düzey R² 0,104). Holm düzeltmesi altı karşılaştırmayı birlikte ele aldığı için diğer modellerin düzeltilmiş p değerleri de buna bağlı olarak değişebilir.

Farklı scikit-learn, XGBoost veya LightGBM sürümlerinde de seçilen hiperparametreler ve makine öğrenmesi skorları küçük ölçüde değişebilir. Colab'in ücretsiz çalışma ortamında tam akış yaklaşık 10 dakika sürer.

### PowerPoint üretimi

Bu adım isteğe bağlıdır ve Node.js ile npm gerektirir. PowerPoint üretimi Node.js 22 ile denendi. Python akışı tamamlandıktan sonra şu komutları çalıştırın.

```bash
npm ci
npm run slides
```

PowerPoint dosyası `slides/panel_data_slides.pptx` altında oluşur. Sunumu PowerPoint veya LibreOffice'ten PDF olarak dışa aktarabilirsiniz.

### Poster üretimi

Analiz tamamlandıktan sonra macOS ve Linux'ta `./.venv/bin/python src/build_poster.py`, Windows PowerShell'de `.\.venv\Scripts\python.exe src/build_poster.py` komutuyla posteri oluşturabilirsiniz. Çıktı `poster/panel_data_poster.pdf` dosyasındadır.

### Kapak bilgileri

Hazırlayanların adı, öğrenci numarası ve ders bilgisi yerel yapılandırma dosyasından okunur. Bu bilgileri eklemek için raporu, posteri veya sunumu üretmeden önce örnek dosyayı kopyalayıp doldurun.

**macOS ve Linux**

```bash
cp config/authors.example.json config/authors.json
```

**Windows PowerShell**

```powershell
Copy-Item config/authors.example.json config/authors.json
```

Bu adım isteğe bağlıdır. `config/authors.json` yerelde saklanır.

### Görsel tasarım

Rapor, sunum ve poster kırık beyaz zemin tonları ve koyu başlıklarla aynı görsel dili kullanır. Random Forest için füme mavi, XGBoost için kiremit ve LightGBM için zeytin yeşili kullanılır. Çizgi tipleri, işaretçiler ve tarama desenleri de modelleri ayırt etmeyi sağlar. [Ortak renk paleti](config/visual_theme.json)

---

## 9. Kaynaklar

- Acemoglu, D. ve Molina, C. (2022). Converging to converge? A comment. *NBER Macroeconomics Annual*, 36.
- Arellano, M. ve Bond, S. (1991). Some tests of specification for panel data. *Review of Economic Studies*, 58(2).
- Athey, S. ve Imbens, G. W. (2019). Machine learning methods that economists should know about. *Annual Review of Economics*, 11.
- Baltagi, B. H. (2021). *Econometric Analysis of Panel Data* (6. baskı). Springer.
- Blundell, R. ve Bond, S. (1998). Initial conditions and moment restrictions in dynamic panel data models. *Journal of Econometrics*, 87(1).
- Breiman, L. (2001). Random forests. *Machine Learning*, 45(1).
- Breusch, T. S. ve Pagan, A. R. (1980). The Lagrange multiplier test and its applications to model specification in econometrics. *Review of Economic Studies*, 47(1).
- Cameron, A. C., Gelbach, J. B. ve Miller, D. L. (2008). Bootstrap-based improvements for inference with clustered errors. *Review of Economics and Statistics*, 90(3).
- Chen, T. ve Guestrin, C. (2016). XGBoost: a scalable tree boosting system. *Proceedings of the 22nd ACM SIGKDD International Conference on Knowledge Discovery and Data Mining*.
- Diebold, F. X. ve Mariano, R. S. (1995). Comparing predictive accuracy. *Journal of Business & Economic Statistics*, 13(3).
- Feenstra, R. C., Inklaar, R. ve Timmer, M. P. (2015). The next generation of the Penn World Table. *American Economic Review*, 105(10). Veri: PWT 11.0, www.ggdc.net/pwt
- Friedman, J. H. (2001). Greedy function approximation: a gradient boosting machine. *Annals of Statistics*, 29(5).
- Greene, W. H. (2018). *Econometric Analysis* (8. baskı). Pearson.
- Hausman, J. A. (1978). Specification tests in econometrics. *Econometrica*, 46(6).
- Holm, S. (1979). A simple sequentially rejective multiple test procedure. *Scandinavian Journal of Statistics*, 6(2).
- Islam, N. (1995). Growth empirics: a panel data approach. *Quarterly Journal of Economics*, 110(4).
- Ke, G., Meng, Q., Finley, T., Wang, T., Chen, W., Ma, W., Ye, Q. ve Liu, T.-Y. (2017). LightGBM: a highly efficient gradient boosting decision tree. *Advances in Neural Information Processing Systems*, 30.
- Kremer, M., Willis, J. ve You, Y. (2022). Converging to convergence. *NBER Macroeconomics Annual*, 36.
- Mankiw, N. G., Romer, D. ve Weil, D. N. (1992). A contribution to the empirics of economic growth. *Quarterly Journal of Economics*, 107(2).
- Mullainathan, S. ve Spiess, J. (2017). Machine learning: an applied econometric approach. *Journal of Economic Perspectives*, 31(2).
- Mundlak, Y. (1978). On the pooling of time series and cross section data. *Econometrica*, 46(1).
- Nickell, S. (1981). Biases in dynamic models with fixed effects. *Econometrica*, 49(6).
- Pesaran, M. H. (2021). General diagnostic tests for cross-sectional dependence in panels. *Empirical Economics*, 60.
- Summers, R. ve Heston, A. (1991). The Penn World Table (Mark 5). *Quarterly Journal of Economics*, 106(2).
- Varma, S. ve Simon, R. (2006). Bias in error estimation when using cross-validation for model selection. *BMC Bioinformatics*, 7.
- Wooldridge, J. M. (2010). *Econometric Analysis of Cross Section and Panel Data* (2. baskı). MIT Press.

---

## 10. Lisans

Kod [MIT lisansı](LICENSE) ile dağıtılır. `data/raw/` altındaki veriler kendi kaynaklarının koşullarına tabidir: PWT 11.0 için Groningen Growth and Development Centre, PWT 5 için Summers ve Heston (1991) ile R `plm` paketi. Veriyi kullanırken bu kaynaklara atıf yapın.
