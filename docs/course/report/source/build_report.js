const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, AlignmentType,
  WidthType, ShadingType, BorderStyle, HeadingLevel, LevelFormat, Footer, PageNumber, PageBreak,
} = require("docx");

const REPO = require("path").resolve(__dirname, "../../../..");
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "data.json"), "utf8"));
const FONT = "Calibri";
const PAGE_W = 12240, MARGIN = 1296;            // US Letter, 0.9 inch margins
const TEXT_W = PAGE_W - 2 * MARGIN;             // 9648 DXA = 6.7 inch
const INK = "1B2631", MUTED = "4A5563", HEAD = "DCE3EA";

// ---------- helpers ----------
const runs = (spec) => (Array.isArray(spec) ? spec : [spec]).map((r) =>
  typeof r === "string" ? new TextRun({ text: r }) : new TextRun(r));
const P = (spec, opts = {}) => new Paragraph({ children: runs(spec), spacing: { after: 100 },
  alignment: AlignmentType.JUSTIFIED, ...opts });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const B = (spec) => new Paragraph({ children: runs(spec), numbering: { reference: "bullets", level: 0 },
  spacing: { after: 60 } });
const caption = (t) => new Paragraph({ children: [new TextRun({ text: t, italics: true, size: 18, color: MUTED })],
  spacing: { before: 40, after: 140 } });

function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
function figure(rel, widthIn, cap) {
  const file = path.join(REPO, rel);
  const { w, h } = pngSize(file);
  const wpx = Math.round(widthIn * 96), hpx = Math.round(wpx * h / w);
  return [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 0 }, keepNext: true,
    children: [new ImageRun({ type: "png", data: fs.readFileSync(file), transformation: { width: wpx, height: hpx },
      altText: { title: cap.split(".")[0], description: cap, name: path.basename(rel) } })] }), caption(cap)];
}
function table(header, rows, widths, opts = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const size = opts.size || 17;
  const border = { style: BorderStyle.SINGLE, size: 2, color: "B8C2CC" };
  const borders = { top: border, bottom: border, left: border, right: border };
  const cell = (text, i, isHead, shade) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, borders,
    shading: isHead ? { fill: HEAD, type: ShadingType.CLEAR, color: "auto" }
      : shade ? { fill: "F4F6F8", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 30, bottom: 30, left: 70, right: 70 },
    children: [new Paragraph({ alignment: i === 0 ? AlignmentType.LEFT : AlignmentType.CENTER,
      children: [new TextRun({ text: String(text), bold: isHead || (opts.boldRows || []).includes(String(text)), size })] })],
  });
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: header.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r, k) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false, k % 2 === 1)) }))] });
}
const tcap = (t) => new Paragraph({ keepNext: true, spacing: { before: 120, after: 60 },
  children: [new TextRun({ text: t, bold: true, size: 18, color: INK })] });
const f2 = (x) => Number(x).toFixed(2), f3 = (x) => Number(x).toFixed(3);
const pct = (x) => `${Math.round(Number(x) * 100)}%`;
const ratio = (r) => `${f2(r[1])} (${f2(r[2])}–${f2(r[3])})`;

// ---------- data shortcuts ----------
const sig = D.sig;                         // comparison, ratio, lo, hi, verdict, share
const dlr = (b, h) => D.dlr_comp.find((r) => r[1] === b && r[2] === h);
const olsc = (b, h) => D.ols_comp.find((r) => r[0] === "OLS" && r[1] === b && r[2] === h);
const R3 = (r) => `${f2(r[3])} (${f2(r[4])}–${f2(r[5])})`;

// ---------- content ----------
const body = [];
const add = (...xs) => xs.flat().forEach((x) => body.push(x));

add(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 60 },
  children: [new TextRun({ text: "When Can Montréal’s Monthly Crime Forecasts Be Trusted for Planning?", bold: true, size: 32, color: INK })] }));
add(new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: "MGSC 661 Multivariate Statistics · Group 6 · Final Report · December 2026", size: 20, color: MUTED })] }));
add(new Paragraph({ spacing: { after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "B8C2CC", space: 6 } },
  children: [new TextRun({ text: "Weiwei Xu · Dora Zhuang · Eric Sun · Renkai Zhu · Vincent Wang", size: 20, color: MUTED })] }));

add(P([{ text: "Answer in brief. ", bold: true },
  "Monthly forecasts of police-recorded incidents can be trusted one month ahead, with a safety margin: they cut the error of “same month last year” by 40%. Beyond that, the gain shrinks to 8% by six months, so longer forecasts should be checked against last year’s count. When the series changes, as vehicle theft did in 2021–2023, every method fails and residual checks give no warning, but a monitor on forecast errors raised alarms in 2021, two years before the peak."]));

// 1
add(H1("1. Introduction and PoC recap"));
add(P("Public safety planners prepare workload and capacity months in advance, so they need to know how many incidents to expect. A forecast is useful only if they also know when to rely on it. Our proof of concept (October) used the SPVM’s official monthly statistics (Bilan mensuel, January 2023 to August 2026, 44 months, all offences in five broad groups) and asked whether an OLS regression with a linear trend and 11 month dummies forecasts better than the count from the same month last year. We expected the largest gains where seasonality is strong and stable, such as property crime. On one six-month holdout (March to August 2026), the regression had a citywide MAPE of 3.99% against 5.09%, but its residuals were autocorrelated (Durbin–Watson 1.02) and one holdout could not show a stable advantage."));
add(P([{ text: "Final question. ", bold: true }, "When can monthly crime forecasts be trusted for planning? We ask (1) whether models beat the seasonal benchmark, and at which horizons; (2) how forecasts and their uncertainty fail when a series changes; and (3) what this means for plans built on them."]));

// 2
add(H1("2. How the project evolved"));
add(P("Exploring the data turned the question from “which model is best” into “when can forecasts be trusted”. Two PoC limits drove the main changes (Table 1). First, 44 months gave one test window and too little history to fit seasonal models or test across different periods. Second, the autocorrelated residuals meant the regression ignored information and understated uncertainty. Changing the data was a trade-off between coverage and history: the Bilan covers all offences but starts in 2023, so it includes the 2023 vehicle theft peak and decline but not the rise from 2020 or a baseline before it."));
add(tcap("Table 1. From the PoC to the final analysis."));
add(table(["", "PoC (October)", "Final", "Why"], [
  ["Data", "Official statistics, all offences, 44 months from 2023", "Incident records, five categories, 142 months from 2015", "Enough history for many forecast dates and the years around the surge"],
  ["Models", "OLS: trend + month dummies", "OLS kept; regression with ARIMA errors, ETS, ARIMA", "Autocorrelated OLS residuals (DW 1.02)"],
  ["Testing", "One six-month holdout", "77 rolling forecast dates, 1–6 months ahead", "One window cannot separate skill from luck"],
  ["Uncertainty", "None", "80%/95% intervals, coverage by year, error monitor", "Planning needs ranges; asked for in peer feedback"],
  ["Metrics", "MAE, MAPE, RMSE", "MASE, interval score", "MAPE is unstable for small counts"],
], [1150, 2600, 2900, 2998], { size: 16 }));
add(P("The initial hypothesis was refined rather than confirmed: stability, not crime type, decided how well a series was forecast, since vehicle theft is property crime yet was the hardest series. After Lecture 11 we added a regression with ARIMA errors, and after the presentation a test of time-invariant district characteristics, including whether they improve forecasts (Section 5.5). The main challenges were data that the city revises daily without keeping old versions (we froze one download), definitions that differ between the two files, and a structural break that no method anticipated. We also tried and dropped four ideas (Appendix E): recalibrating intervals with conformal methods, training on only the last two or three years, a pooled machine-learning model across districts, and PDQ clustering from the PoC.", { spacing: { before: 120, after: 100 } }));

// 3
add(H1("3. Data"));
add(P("We use the SPVM incident file Actes criminels (Ville de Montréal open data, CC BY 4.0): 365,404 incidents from January 2015 to 13 November 2026, downloaded on 15 November 2026 and frozen as committed monthly snapshots. We model monthly counts from January 2015 to October 2026 (142 months) for five categories: break and enter, theft from vehicle, vehicle theft, mischief and robbery. Offences causing death (two or three a month) are too sparse to model. Each event is recorded once, under its most serious offence, and dated by when it was reported."));
add(P("The portal states that this file is not the SPVM’s official statistics, so we checked it against the Bilan for January 2023 to October 2026 (Appendix A). Three shared categories agree within 2% in total, with monthly correlations of 0.993 to 0.999. Robbery does not (0.64 of the official count); the Bilan counts crimes against the person by victim, which may explain part of the gap, so robbery results deserve more caution. Recorded incidents reflect reporting and enforcement as well as crime, and recent months can be revised."));

// 4
add(H1("4. Methods"));
add(P([{ text: "Validation design. ", bold: true }, "We use rolling-origin validation: at each of 77 forecast dates (December 2019 to April 2026), every model is refitted on all months up to that date and forecasts the next 1 to 6 months, which are then compared with what happened. Every model faces the same forecasts, and nothing from the future enters a fit. Random K-fold splits would train on later months and were not used. Model specifications were fixed before seeing the results."]));
add(figure("figures/course/rolling_origins.png", 5.2, "Figure 1. Rolling-origin validation: the training window grows and the six-month forecast window moves forward, 77 times."));
add(P([{ text: "Models. ", bold: true }, "(i) Same month last year (seasonal naive), the benchmark. (ii) The PoC OLS: linear trend and 11 month dummies. (iii) The same regression with ARIMA errors (dynamic regression, Lecture 11): the regressors are kept and the error is modelled as ARIMA, estimated jointly, as auto.arima(y, xreg = X) in Lab 11; we use non-seasonal errors as a controlled extension, with the month dummies as fixed seasonal effects. (iv) ETS, which updates level, trend and seasonality as each month arrives; the error, trend and season forms are selected by AICc. (v) ARIMA, which removes trend and seasonality by differencing (d and D chosen by KPSS and seasonal-strength tests) and models the remaining dependence. We used Python (statsforecast, statsmodels)."]));
add(P([{ text: "Evaluation. ", bold: true }, "Accuracy is the mean absolute scaled error (MASE): each error is divided by the in-sample error of the seasonal naive, so values below 1 beat the benchmark’s historical error and categories of different size are comparable (MAPE is unstable for small counts). Uncertainty is judged by the coverage of 80% and 95% prediction intervals and by the interval score. Methods are compared through error ratios with 95% intervals from a moving-block bootstrap: blocks of 12 consecutive forecast dates are resampled 5,000 times, because errors at neighbouring dates are correlated and resampling them one by one would overstate certainty. An interval containing 1 means no clear difference."]));
add(P([{ text: "Diagnostics, monitoring and planning. ", bold: true }, "For the regression we report the residual ACF, Durbin–Watson and Ljung–Box tests, and Newey–West (HAC) standard errors; for ETS and ARIMA we record the structure selected at every forecast date and check residuals at the first date. A CUSUM chart on standardized one-month-ahead ETS errors (allowance 0.5, threshold 4 standard deviations) flags errors that build up in one direction. For planning, a shortfall is assumed to cost nine times as much as spare capacity, which makes the 90th percentile of the forecast the best plan; we compare it with simple rules such as last year’s count plus 20%."]));

// 5
add(H1("5. Results"));
add(H2("5.1 Forecasts help most in the short run"));
add(figure("figures/course/mase_by_horizon_with_ols.png", 5.6, "Figure 2. Average error by months ahead (MASE, lower is better), 77 forecast dates, five categories."));
add(P(`One month ahead, ETS cut the benchmark’s error by 40% (ratio ${ratio(sig[1])}), and every category improved. The gain falls to 17% at three months and 8% at six (ratio ${ratio(sig[2])}), and for forecast dates since 2023 the six-month gain is no longer clear. ETS and ARIMA showed no clear difference (${ratio(sig[8])}); how far ahead the forecast is, and whether the series is stable, matter more than the choice between them (Table 2).`));
add(tcap("Table 2. Error ratios with 95% block-bootstrap intervals (below 1 favours the first method)."));
add(table(["Comparison", "1 month ahead", "6 months ahead", "All horizons"], [
  ["ETS vs same month last year", ratio(sig[1]), ratio(sig[2]), ratio(sig[0])],
  ["ARIMA vs ETS", "–", "–", ratio(sig[8])],
  ["OLS (PoC) vs same month last year", R3(olsc("SeasonalNaive", "1 month ahead")), R3(olsc("SeasonalNaive", "6 months ahead")), R3(olsc("SeasonalNaive", "all horizons"))],
  ["Regression with ARIMA errors vs OLS", R3(dlr("OLS", "1 month ahead")), R3(dlr("OLS", "6 months ahead")), R3(dlr("OLS", "all horizons"))],
  ["Regression with ARIMA errors vs ETS", R3(dlr("AutoETS", "1 month ahead")), R3(dlr("AutoETS", "6 months ahead")), R3(dlr("AutoETS", "all horizons"))],
], [3528, 2040, 2040, 2040]));

add(H2("5.2 From regression to time-series models"));
add(P("In the rolling test, the PoC regression was not clearly different from the benchmark overall and was clearly worse six months ahead (Table 2). Its residuals were autocorrelated in all five categories at the first forecast date (Durbin–Watson 1.07 to 1.63; Ljung–Box p < 0.025; Appendix C), and its 80% intervals covered only 56% of outcomes. With HAC standard errors, the 2015–2019 downward trend remained significant for four categories (p < 0.002) but not for vehicle theft (p = 0.26)."));
add(figure("figures/course/ols_residual_acf.png", 6.4, "Figure 3. Residual ACF of the PoC regression fitted on 2015–2019; bars outside the shaded band show autocorrelation left in the errors."));
add(P("Keeping the same regressors but modelling the error as ARIMA cut the one-month error by 45% (Table 2), with no clear difference from ETS, but the regression still performed less well at longer horizons: six months ahead it was not clearly different from the benchmark (1.06, 0.92–1.25), and its intervals covered 62%. The lag-1 autocorrelation fell from 0.18–0.45 in the regression errors to −0.07–0.03 in the innovations, but Ljung–Box still flags three categories at lag 24, so dependence was substantially reduced, not removed. Two of 385 fits had a non-invertible MA term; removing them changes no error ratio by more than 0.005."));
add(P("The selected ETS and ARIMA structures explain part of this (Appendix B). ETS included a trend in one fit in five and a seasonal term in two in three; only 20% of fits were Holt-Winters, and the most common was seasonal smoothing without a trend. ARIMA was seasonal in 87% of fits. Vehicle theft had no trend or seasonal term at 76 of 77 dates. Structures changed between refits (3 to 13 per category), so each model is a selection rule refitted monthly, judged on later months rather than on training fit."));

add(H2("5.3 When the series changes, forecasts and intervals fail"));
add(figure("figures/course/vehicle_theft_alarms.png", 5.6, "Figure 4. Vehicle thefts per month with the ETS forecast made three months earlier, its 80% interval, and the upward CUSUM alarms from one-month-ahead errors."));
add(P("Vehicle theft was flat from 2015 to 2019 (4,170 to 4,732 a year), more than doubled to 11,528 in 2023 (peak 1,205 in August), and fell 43% by 2025. Before the surge, the models fitted the past adequately: the OLS showed no trend or month effect, and no residual autocorrelation was detected for ARIMA (Ljung–Box p = 0.78). That did not mean they could forecast a rise with no precedent in the data. Across 2021 forecasts, one to six months ahead, the MASE was 2.63 (the benchmark’s was 3.26) and the 80% interval contained 40% of outcomes. Citywide, ETS 80% intervals covered 50% of outcomes in 2020 and 61% in 2021, but 78–81% from 2023 on. Training on only recent years did not help vehicle theft and raised errors elsewhere by 25–45%."));
add(P("Forecast errors did flag the change. The CUSUM raised upward alarms in April 2021 (402 thefts) and July 2021 (652, against a 2020 average of 392), two years before the peak. These are alarm dates, not detection delays or false-alarm rates, since there is no independent record of when the change began; the monitor raised 13 alarms across the five categories, and no downward alarm followed the vehicle theft peak."));
add(figure("figures/fig3_coverage_by_year.png", 3.8, "Figure 5. Share of outcomes inside the 80% interval by year of the forecast month, all five categories."));

add(H2("5.4 What it means for planning"));
add(P("A plan set at the 90th percentile of next month’s forecast should fall short in 10% of months. Averaged over the five categories it fell short in 14.5% (vehicle theft 21%, theft from vehicle 18%, break and enter 13%, robbery and mischief 10%), and in 20% and 25% of months in 2020 and 2021. Even so, under the 9:1 weighting its simulated loss was half that of last year’s count plus 20% (0.181 against 0.361). A flat 20% margin on the forecast did about as well (0.185), so most of the value lies in the point forecast; the loss is simulated, not a budget saving."));
add(P(`We also tested, with rules fixed in advance, whether the plan should change after an alarm (Appendix G). The best rule on the 2020–2021 alarms, planning to the 97.5th percentile for three months after an upward alarm, raised the loss after all four later alarms (${D.alarm.test_chosen} against ${D.alarm.test_none} with no change), because by the time an alarm fired the forecast had mostly caught up.`));


add(H2("5.5 Time-invariant district characteristics"));
add(P(`Following the panel’s suggestion, we built five 2021 census characteristics for the 28 police districts (density, share below the poverty line, share without a high-school diploma, share of recent immigrants, share of female lone-parent households), fixed in advance; crime-derived and ethnicity variables were excluded (Appendix F). They account for much of the difference in incidents per resident between districts (adjusted R² 0.58–0.71, except 0.08 for vehicle theft), with the poverty share the strongest correlate; leaving out PDQ 3, whose areas were mostly placed by incident location, changes little. To test whether they improve forecasts, we added them to a pooled gradient-boosting model of the 140 district series, the one model in our set that learns across districts (Appendix E). On forecast dates from 2023, once the census was published, error rose by ${D.cf.add_pct} (ratio ${D.cf.add}); replacing the district identifier with them raised it by ${D.cf.replace_pct} (${D.cf.replace}). For districts with established histories they did not improve accuracy: 85% of the month-adjusted variation lies between districts, and each district’s own history already captures it. Whether they help districts with little history remains open. The vehicle theft surge grew in all 28 districts, but more where the poverty share was higher (adjusted R² 0.68); with 28 districts, this describes areas, not people.`));

// 6
add(H1("6. Conclusions and recommendations"));
add(P("Forecasts are worth using one month ahead, need a cross-check beyond that, and cannot anticipate a structural change. What protects a plan is a margin and a monitor on the forecast errors, with a person reviewing the series when the monitor rises. Appendix H shows these rules on one page for November 2026."));
add(B([{ text: "Use ", bold: true }, "one-month-ahead forecasts as a planning reference, with a safety margin."]));
add(B([{ text: "Cross-check ", bold: true }, "three- to six-month forecasts against the same month last year."]));
add(B([{ text: "Monitor ", bold: true }, "forecast errors; an alarm should trigger a review of the series, not an automatic change to the plan."]));
add(B([{ text: "Do not use ", bold: true }, "the forecasts for total crime, for causes, or to rate the risk of places or people."]));
add(P([{ text: "Limitations. ", bold: true }, "Police records reflect reporting and enforcement, which can include bias, and miss unreported crime; the five categories are not total crime and the file is not the official statistics. The CUSUM is untested for false-alarm rates, the alarm-response test rests on four later alarms, the planning loss on an assumed 9:1 weighting, and the district analysis is ecological: it describes districts, not people."], { spacing: { before: 80, after: 100 } }));
add(P([{ text: "Next steps. ", bold: true }, "Pilot the monthly brief (Appendix H) with a planning unit and test its rules on new monthly releases, which our snapshots now record. At district level, test whether census characteristics help districts with little history."]));

// ---------- appendix ----------
add(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun("Appendix")] }));

add(H2("A. Data consistency with the official statistics (January 2023 – October 2026)"));
// bilan_consistency.csv: category, months, first, last, bilan_total, actes_total, ratio, correlation, largest gap %
add(table(["Category", "Incident file ÷ official", "Monthly correlation", "Largest monthly gap"], D.cons.map((r) =>
  [r[0], f3(r[6]), f3(r[7]), `${Number(r[8]).toFixed(1)}%`]), [3000, 2216, 2216, 2216]));
add(P("Both files keep the most serious offence per event; the official file counts crimes against the person, robbery included, by victim. Monthly counts are frozen from the 15 November 2026 download (data/snapshots/2026-11-15.csv.gz); districts merged over the period are mapped to today’s boundaries.", { spacing: { before: 80, after: 100 } }));

add(H2("B. Model structures selected over 77 refits"));
add(table(["Category", "Most common ETS", "ETS trend", "ETS season", "Most common ARIMA", "Seasonal ARIMA"],
  D.freq.map((r) => [r[0], r[5], pct(r[1]), pct(r[3]), r[10], pct(r[7])]), [1900, 1450, 1050, 1100, 2600, 1548]));
add(P("ETS(error, trend, season): N none, A additive, Ad damped, M multiplicative. ARIMA(p,d,q)(P,D,Q)[12]. Holt-Winters (trend and season) in 20% of ETS fits.", { spacing: { before: 60, after: 60 } }));
add(P("An independent refit at the first forecast date with the course’s R workflow (fpp2: ets(), auto.arima(), checkresiduals(); course/r/check_first_origin.R) selected the same structure in 9 of 10 fits. For break and enter, R’s ARIMA used a seasonal AR term, ARIMA(0,1,1)(1,1,0)[12], where Python used a seasonal MA term.", { spacing: { before: 40, after: 60 } }));
add(figure("figures/course/differencing_acf.png", 6.3, "Figure A1. Break and enter, 2015–2019: ACF of the counts, after seasonal differencing, and after seasonal and first differencing. The spikes left at lags 1 and 12 match the MA terms of ARIMA(0,1,1)(0,1,1)[12]; the differencing itself was chosen by AutoARIMA’s tests."));

add(H2("C. Diagnostics at the first forecast date (data to December 2019)"));
add(table(["Category", "OLS R²", "OLS DW", "OLS Ljung–Box p (12)", "Trend (HAC p)", "ETS LB p (12)", "ARIMA LB p (12)", "Dyn. reg. LB p (12 / 24)"],
  D.ols_diag.map((r) => {
    // coefficients: unique_id, term, estimate, ols_se, ols_p, hac_lag, hac_se, hac_p, ...
    const t = D.trend.find((x) => x[0] === r[0]), e = D.res_checks.find((x) => x[0] === r[0] && x[1] === "AutoETS"),
      a = D.res_checks.find((x) => x[0] === r[0] && x[1] === "AutoARIMA"), g = D.dlr_checks.find((x) => x[0] === r[0]);
    return [r[0], f2(r[3]), f2(r[4]), f3(r[6]), `${f2(t[2])} (${Number(t[7]).toFixed(3)})`, f3(e[5]), f3(a[5]), `${f3(g[6])} / ${f3(g[7])}`];
  }), [1700, 900, 900, 1250, 1400, 1100, 1150, 1248], { size: 16 }));
add(P("Ljung–Box degrees of freedom are reduced by p + q for ARIMA and for the dynamic regression; ETS values are unadjusted and indicative. ARIMA start-up residuals from differencing (d + 12D) are dropped. HAC: Newey–West, lag 3 (rule floor(4(n/100)^(2/9))), lag 12 as a check.", { spacing: { before: 60, after: 100 } }));

add(H2("D. All error ratios (95% block-bootstrap intervals)"));
const sigRows = []; let parent = "";
sig.forEach((r) => { if (/^\s/.test(r[0])) sigRows.push([`${parent}: ${r[0].trim()}`, f3(r[1]), `${f3(r[2])}–${f3(r[3])}`, r[4]]);
  else { parent = r[0]; sigRows.push([r[0], f3(r[1]), `${f3(r[2])}–${f3(r[3])}`, r[4]]); } });
D.dlr_comp.forEach((r) => sigRows.push([`Regression with ARIMA errors vs ${r[1] === "SeasonalNaive" ? "same month last year" : r[1] === "AutoETS" ? "ETS" : "OLS"}, ${r[2]}`,
  f3(r[3]), `${f3(r[4])}–${f3(r[5])}`, Number(r[5]) < 1 ? "A better" : Number(r[4]) > 1 ? "B better" : "no clear difference"]));
add(table(["Comparison (A vs B)", "Ratio", "95% interval", "Verdict"], sigRows, [5400, 1000, 1648, 1600], { size: 15 }));
add(P("Blocks of 12 forecast dates; results were rerun with blocks of 6 and 18 and on each half of the period. Three readings are sensitive to these choices: the six-month ETS gain, the forecast average against ETS, and the pooled model against the top-down split. Without the two non-invertible fits, the one-month ratio of the dynamic regression to OLS is 0.55 (0.45–0.63).", { spacing: { before: 60, after: 100 } }));

add(H2("E. Approaches tried and dropped"));
add(table(["Approach", "Result", "Decision"], [
  ["Conformal recalibration of intervals (from Dec 2021)", "Coverage 91.2% (all history), 87.2% (last 36), 81.3% (adaptive); interval score 4.33–4.46 against 3.77 for the ETS interval (coverage 78.7%)", "Dropped"],
  ["ETS trained on the last 24 months only", "Vehicle theft 2021–2023: 0.98 (0.95–1.05) vs full history; other categories 25–45% worse", "Dropped"],
  ["Pooled LightGBM across 145 district series", "No clear difference from splitting the citywide forecast by district share (0.99, 0.98–1.00)", "Used only for the census test (5.5)"],
  ["PDQ clustering (PoC)", "Described offence mix, did not inform forecasting", "Dropped"],
], [2900, 5148, 1600], { size: 16 }));

add(H2("F. Time-invariant district characteristics: data and results"));
add(P("Sources: police district boundaries and 2021 census variables by dissemination area (DA) from the Ville de Montréal portal (Indice d’équité des milieux de vie 2026; only its census variables are used), and Statistics Canada DA boundaries (2016, the 2021 file could not be downloaded). Each DA was assigned to the district containing it; the boundary of PDQ 3 was truncated in the portal’s data service, so DAs outside the 27 complete boundaries were assigned by the district of most incidents located inside them. 191 DAs (136 of them in PDQ 3) were assigned this way; where both methods apply (2,862 DAs) they agree for 99.2%, a check that cannot cover the fallback DAs themselves, so results are also shown without PDQ 3. 97.1% of residents are assigned. District values are weighted by total population, each variable over the DAs that report it, so the education, immigration and household shares approximate their true bases (adults 25–64, residents, households). Excluded: crime counts and the urban-safety dimension of the index (circular), and the share of visible minorities or Indigenous identity (ethical choice). Sensitivity, fixed in advance: without downtown districts 20 and 21, where many incidents involve non-residents."));
const gb = (cat, sample) => D.geo_between.find((r) => r[1] === cat && r[0] === sample);
const gcols = D.geo_between_cols, ix = (n) => gcols.indexOf(n);
add(table(["Category", "Adj. R², 28 districts", "Without downtown (26)", "Without PDQ 3 (27)", "Poverty share: coef. (p)"],
  ["All five", "Break and enter", "Mischief", "Robbery", "Theft from vehicle", "Vehicle theft"].map((c) => {
    const a = gb(c, "all 28"), b = gb(c, "without downtown"), q = gb(c, "without PDQ 3");
    return [c, f2(a[ix("adj_r_squared")]), f2(b[ix("adj_r_squared")]), f2(q[ix("adj_r_squared")]), `${f2(a[ix("pct_low_income_coef")])} (${f3(a[ix("pct_low_income_p")])})`];
  }), [2300, 1800, 1900, 1800, 1848], { size: 16 }));
add(P("Outcome: log incidents per 1,000 residents, 2015–2025 average; covariates standardized; HC3 standard errors. Panel of log monthly counts (28 districts × 142 months): month effects R² 0.09; adding district fixed effects 0.86; replacing them with the five census variables 0.42, so the census variables reproduce 43% of the district effect (30% of the between-district variance in a random-intercept model). Vehicle theft growth 2019–2023 (log ratio): adjusted R² 0.68 (0.57 without downtown, 0.68 without PDQ 3); poverty share 0.41 per standard deviation (p < 0.001).", { spacing: { before: 60, after: 60 } }));
add(figure("figures/course/geo_feasibility.png", 6.3, "Figure A2. Left: share of between-district differences in rates explained by the census variables. Right: decomposition of month-adjusted variance in log monthly counts."));

add(tcap("Table A1. Census characteristics in the pooled district model: error ratio against the model without them (95% block-bootstrap interval)."));
add(table(["Model", "Forecast dates", "All horizons", "1 month ahead", "6 months ahead"], D.cf.rows, [3300, 1600, 1600, 1574, 1574], { size: 16 }));
add(P("Pooled LightGBM with a Poisson loss, one model per horizon and forecast date, fitted on all 140 category × district series of the 28 districts with residents; settings as in the original study. Baseline inputs: district and category identifiers, recent counts, 3-, 6- and 12-month means, the seasonal lag and citywide category momentum. The design was committed before the first run (src/course_census_forecast.py). Forecast dates from 2023 are the main result, since the census tables appeared during 2022; the district table itself was built in 2026.", { spacing: { before: 60, after: 60 } }));

add(H2("G. Responding to alarms (rules fixed in advance)"));
add(table(["Loss, one month ahead (9:1 pinball, scaled)", "2020–2021 alarms (choose)", "2022–2026 alarms (test)"], D.alarm.rows, [4848, 2400, 2400], { size: 16 }));
add(P("After each CUSUM alarm, plans made in the next three months could respond. The three alarm rules and the selection step were committed before scoring: choose on forecast dates to December 2021 (9 alarms, 4 upward), test on dates from January 2022 (4 alarms, all upward). The chosen rule raised the loss after each of the four test alarms; in the three months after them, the usual plan fell short in 2 of 12 months. Always planning higher was best in the 2020–2021 shocks and worst afterwards (src/course_alarm_response.py).", { spacing: { before: 60, after: 60 } }));

add(H2("H. Decision tool: a one-page monthly brief"));
add(table(["Category", "Forecast", "Plan (90th pct)", "Same month last year", "Error monitor (share of threshold)", "Last alarm", "Action"], D.brief, [1650, 900, 1050, 1100, 1450, 1450, 2048], { size: 15 }));
add(P("Brief for November 2026, using data to October 2026 (src/course_brief.py). Forecast and plan: ETS and its 90th percentile, as in Section 5.4. Error monitor: the CUSUM of Section 5.3 run on one-month-ahead errors to October 2026, as a share of the alarm threshold and in the direction it is building. Action: plan to the 90th percentile; at 75% of the threshold or more, review the series before setting the plan. All five categories are below that level this month.", { spacing: { before: 60, after: 60 } }));

add(H2("I. Code, data and workflow"));
add(P("Code: submitted with this report as MGSC661_Group6_Code.zip; its README.md maps each table and figure to the script that produces it (also at github.com/Doraaadorable/montreal-crime-forecast-mgsc661). The course steps read the frozen monthly snapshot (data/snapshots/2026-11-15.csv.gz) and the committed backtest results, so no download is needed. python src/course_run_all.py runs, in order: the OLS backtest and diagnostics, the regression with ARIMA errors, the model-structure records, the consistency check against the official statistics, the district characteristics and their forecasting test, the alarm-response test, the monthly brief and the figures (about 15 minutes on 4 cores); pytest runs the method checks. course/r/check_first_origin.R repeats the first-date fits in R with fpp2. The underlying backtest is the original study by one group member (github.com/Doraaadorable/montreal-crime-forecast), which rebuilds every committed output from the same snapshot and checks the rebuild on a clean machine."));

add(H2("J. AI use disclosure and contributions"));
add(P([{ text: "[To be inserted: the group’s final AI use disclosure, signed by all members, and the statement of contributions.]", italics: true, color: "B03A2E" }]));

add(H2("References"));
[
  "Gneiting, T., & Raftery, A. E. (2007). Strictly proper scoring rules, prediction, and estimation. Journal of the American Statistical Association, 102(477), 359–378.",
  "Gorr, W., Olligschlaeger, A., & Thompson, Y. (2003). Short-term forecasting of crime. International Journal of Forecasting, 19(4), 579–594.",
  "Hyndman, R. J., & Athanasopoulos, G. (2021). Forecasting: Principles and Practice (3rd ed.). OTexts.",
  "Hyndman, R. J., & Koehler, A. B. (2006). Another look at measures of forecast accuracy. International Journal of Forecasting, 22(4), 679–688.",
  "James, G., Witten, D., Hastie, T., Tibshirani, R., & Taylor, J. (2023). An Introduction to Statistical Learning: with Applications in Python. Springer.",
  "Künsch, H. R. (1989). The jackknife and the bootstrap for general stationary observations. Annals of Statistics, 17(3), 1217–1241.",
  "Newey, W. K., & West, K. D. (1987). A simple, positive semi-definite, heteroskedasticity and autocorrelation consistent covariance matrix. Econometrica, 55(3), 703–708.",
  "Page, E. S. (1954). Continuous inspection schemes. Biometrika, 41(1–2), 100–115.",
  "Ville de Montréal. Actes criminels; Bilan mensuel sur la criminalité; Limite des secteurs de poste de quartier; Indice d’équité des milieux de vie (2026). Open data portal, CC BY 4.0.",
  "Statistics Canada. Dissemination area boundary file (2016), via ftp.maps.canada.ca, Open Government Licence – Canada.",
].forEach((t) => add(new Paragraph({ children: [new TextRun({ text: t, size: 18 })], spacing: { after: 40 }, indent: { left: 360, hanging: 360 } })));

// ---------- document ----------
const doc = new Document({
  creator: "MGSC 661 Group 6", title: "When Can Montréal’s Monthly Crime Forecasts Be Trusted for Planning?",
  styles: {
    default: { document: { run: { font: FONT, size: 21, color: INK } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 25, bold: true, color: INK }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 22, bold: true, color: "2E4A62" }, paragraph: { spacing: { before: 140, after: 60 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [{ reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: PAGE_W, height: 15840 }, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: "MGSC 661 · Group 6 · ", size: 16, color: MUTED }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: MUTED })] })] }) },
    children: body,
  }],
});
Packer.toBuffer(doc).then((buf) => {
  const out = path.join(__dirname, "MGSC661_Group6_Final_Report_DRAFT.docx");
  fs.writeFileSync(out, buf);
  console.log("written", out);
});
